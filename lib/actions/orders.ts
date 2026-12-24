"use server";
import { denyUnlessStaff, isBrowserActionCall } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { safeRevalidate } from "@/lib/formatters";
import { requireAdminAction } from "@/lib/admin-guard";
import { validateDeliverySchedule } from "@/lib/delivery-slots";
import { haversineDistanceKm } from "@/lib/delivery/geo";
import { isWithinOperatingHours } from "@/lib/delivery/operating-hours";
import { calcCommission, orderUnitPrice, shownUnitPrice } from "@/lib/pricing";
import {
  couponFitsMargin,
  getCategoryMarginPct,
  resolveLineVendorRate,
} from "@/lib/pricing-server";
import Razorpay from "razorpay";
import crypto from "crypto";

export type OrderItemInput = {
  productId: string;
  productName: string;
  variantId: string;
  variantDetails: string;
  boxQuantity: number;
  pricePerBox: number;
  totalPrice: number;
  image?: string;
};

export type CreateOrderInput = {
  id?: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    landmark?: string;
  };
  items: OrderItemInput[];
  subtotal?: number;
  deliveryFee?: number;
  discount?: number;
  couponCode?: string;
  total?: number;
  paymentMethod: string;
  paymentStatus?: string;
  paymentId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  codConfirmed?: boolean;
  // Optional Scheduled Delivery
  isScheduled?: boolean;
  scheduledFor?: string | Date;
  deliverySlot?: string;
  slotId?: string;
};

/**
 * The signed-in customer placing this order: web session cookie, or the mobile app's Bearer token
 * (when called from a mobile API route). Never the userId the client sends.
 */
async function resolveOrderingUserId(): Promise<string | null> {
  try {
    const { getCustomerSession } = await import("@/lib/server-auth");
    const session = await getCustomerSession();
    if (session?.userId) return session.userId;
  } catch {}
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    if (h.get("authorization")) {
      const { getAuthenticatedMobileUser } = await import("@/lib/mobile-auth");
      const mobileUser = await getAuthenticatedMobileUser({ headers: h } as unknown as Request);
      if (mobileUser?.id) return mobileUser.id;
    }
  } catch {}
  return null;
}

export async function createOrder(input: CreateOrderInput) {
  try {
    // Guests can browse, fill the cart and wishlist, but buying needs a signed-in account.
    const verifiedUserId = await resolveOrderingUserId();
    if (!verifiedUserId) {
      return { success: false, requiresLogin: true, error: "Please log in to place your order." };
    }
    input = { ...input, userId: verifiedUserId };

    const orderId = input.id || `ORD-${Date.now().toString().slice(-6)}`;

    const cleanPhone = input.customerPhone.replace(/\D/g, "");
    const cleanEmail = input.customerEmail?.trim().toLowerCase() || "";

    // ── Server-Side Scheduled Delivery Slot Validation ──
    let finalIsScheduled = Boolean(input.isScheduled);
    let finalScheduledFor: Date | null = null;
    let finalDeliverySlot: string | null = null;

    if (input.isScheduled || input.scheduledFor || input.slotId) {
      const scheduleValidation = validateDeliverySchedule(
        typeof input.scheduledFor === "string"
          ? input.scheduledFor
          : input.scheduledFor instanceof Date
          ? input.scheduledFor.toISOString()
          : undefined,
        input.slotId
      );

      if (!scheduleValidation.valid) {
        return {
          success: false,
          error: scheduleValidation.error || "Invalid delivery slot selected.",
        };
      }

      finalIsScheduled = scheduleValidation.isScheduled;
      finalScheduledFor = scheduleValidation.scheduledForDate || null;
      finalDeliverySlot = scheduleValidation.deliverySlot || input.deliverySlot || null;
    }

    // ── Execute everything in an ACID Transaction for Atomic Stock Management & Data Integrity ──
    const order = await prisma.$transaction(async (tx) => {
      // 1. Recalculate Prices Server-Side & Perform Atomic Stock Verification / Decrement
      let calculatedSubtotal = 0;
      let totalVendorRateForOrder = 0;
      const verifiedItems: Array<{
        productId: string;
        productName: string;
        variantId: string;
        variantDetails: string;
        boxQuantity: number;
        pricePerBox: number;
        totalPrice: number;
        image: string;
        vendorId?: string | null;
        vendorRate?: number | null;
        sellingPrice?: number | null;
        mrp?: number | null;
        commissionAmount?: number | null;
        marginPctApplied?: number | null;
        pricingVersion?: number;
      }> = [];

      // Step A: Pre-check inventory across all items for Automatic Acceptance vs Manual Fallback
      let allItemsInStock = true;
      let stockReviewNotes = "";

      for (const item of input.items) {
        const boxQty = Math.max(1, parseInt(String(item.boxQuantity || (item as any).quantity || (item as any).boxes || 1), 10));
        if (item.variantId && item.variantId !== "default") {
          const variantCheck = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: { product: { select: { name: true, inStock: true } } },
          });
          if (variantCheck) {
            if (variantCheck.stockBoxes < boxQty) {
              allItemsInStock = false;
              stockReviewNotes = `Item "${variantCheck.product?.name || item.productName}" has only ${variantCheck.stockBoxes} in stock (requested ${boxQty})`;
            }
          }
        } else if (item.productId) {
          const productCheck = await tx.product.findUnique({
            where: { id: item.productId },
            select: { name: true, inStock: true },
          });
          if (productCheck && productCheck.inStock === false) {
            allItemsInStock = false;
            stockReviewNotes = `Item "${productCheck.name}" is marked out of stock`;
          }
        }
      }

      for (const item of input.items) {
        const boxQty = Math.max(1, parseInt(String(item.boxQuantity || (item as any).quantity || (item as any).boxes || 1), 10));
        let pricePerBox = item.pricePerBox || (item as any).unitPrice || 0;
        let productName = item.productName || "Product";
        let variantDetails = item.variantDetails || "Standard";
        let itemImage = item.image || "";

        let itemVendorId: string | null = null;
        let itemVendorRate: number | null = null;
        let itemMrp: number | null = null;
        let itemMarginPct = 10;
        let itemPricingVersion = 1;
        let itemCommissionAmount: number | null = null;

        if (item.variantId && item.variantId !== "default") {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: {
              product: {
                select: {
                  name: true,
                  id: true,
                  images: true,
                  vendorId: true,
                  pricePerSqft: true,
                  vendorRate: true,
                  sellingPrice: true,
                  mrp: true,
                  categoryId: true,
                  categorySlug: true,
                  commissionPct: true,
                },
              },
            },
          });

          // Never price a line from what the browser sent.
          if (!variant) throw new Error(`"${productName}" is no longer available. Please remove it from your cart.`);
          {
            // Taken from the catalogue only; a vendorId sent by the browser is never trusted.
            itemVendorId = variant.product?.vendorId || null;
            if (!item.productId && variant.product?.id) {
              item.productId = variant.product.id;
            }

            itemMarginPct = await getCategoryMarginPct(
              tx,
              variant.product?.categoryId,
              variant.product?.categorySlug,
              variant.product?.vendorId,
              variant.product?.commissionPct
            );

            const baseVRate = variant.vendorRate
              ? Number(variant.vendorRate)
              : variant.product?.vendorRate
                ? Number(variant.product.vendorRate)
                : 0;
            // Quantity tier lowers the vendor rate; selling price, commission and payout all follow it.
            const vRateNum =
              baseVRate > 0
                ? (
                    await resolveLineVendorRate(tx, {
                      productId: variant.productId,
                      variantId: variant.id,
                      baseVendorRate: baseVRate,
                      productRefRate: variant.product?.vendorRate ? Number(variant.product.vendorRate) : null,
                      qty: boxQty,
                    })
                  ).vendorRate
                : 0;

            if (vRateNum > 0) {
              itemVendorRate = vRateNum;
              itemMrp = variant.mrp ?? variant.product?.mrp ?? null;
              pricePerBox = orderUnitPrice({
                shown: shownUnitPrice(variant, variant.product),
                baseVendorRate: baseVRate,
                vendorRate: vRateNum,
                marginPct: itemMarginPct,
              });
              itemCommissionAmount = Math.round(calcCommission(pricePerBox, vRateNum) * boxQty * 100) / 100;
              itemMarginPct = Math.round((1 - vRateNum / pricePerBox) * 10000) / 100;
              itemPricingVersion = 2;
              totalVendorRateForOrder += vRateNum * boxQty;
            } else {
              // Legacy v1 fallback
              pricePerBox = shownUnitPrice(variant, variant.product) || pricePerBox;
            }
            if (variant.product?.name) productName = variant.product.name;
            variantDetails =
              (variant as any).variantName ||
              (variant as any).attributeValue ||
              item.variantDetails ||
              variant.size ||
              "Standard";
            if (!itemImage && variant.image) itemImage = variant.image;

            // AUTOMATIC ACCEPTANCE: Deduct stock atomically in DB if all items in stock
            if (allItemsInStock && variant.stockBoxes >= boxQty) {
              const updatedVariant = await tx.productVariant.update({
                where: { id: item.variantId },
                data: {
                  stockBoxes: { decrement: boxQty },
                  inStock: variant.stockBoxes - boxQty > 0,
                },
              });

              // If this variant reached 0, check if all variants are out of stock
              if (updatedVariant.stockBoxes <= 0 && variant.productId) {
                const remainingStock = await tx.productVariant.findFirst({
                  where: { productId: variant.productId, stockBoxes: { gt: 0 } },
                });
                if (!remainingStock) {
                  await tx.product.update({
                    where: { id: variant.productId },
                    data: { inStock: false },
                  });
                }
              }
            }
          }
        } else if (item.productId) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
            select: {
              name: true,
              pricePerSqft: true,
              vendorId: true,
              vendorRate: true,
              sellingPrice: true,
              mrp: true,
              categoryId: true,
              categorySlug: true,
              commissionPct: true,
            },
          });
          if (product) {
            itemVendorId = product.vendorId || null;
            itemMarginPct = await getCategoryMarginPct(tx, product.categoryId, product.categorySlug, product.vendorId, product.commissionPct);
            const baseRate = product.vendorRate ? Number(product.vendorRate) : 0;
            const pRateNum =
              baseRate > 0
                ? (
                    await resolveLineVendorRate(tx, {
                      productId: item.productId,
                      baseVendorRate: baseRate,
                      productRefRate: baseRate,
                      qty: boxQty,
                    })
                  ).vendorRate
                : 0;
            if (pRateNum > 0) {
              itemVendorRate = pRateNum;
              itemMrp = product.mrp ?? null;
              pricePerBox = orderUnitPrice({
                shown: shownUnitPrice(null, product),
                baseVendorRate: baseRate,
                vendorRate: pRateNum,
                marginPct: itemMarginPct,
              });
              itemCommissionAmount = Math.round(calcCommission(pricePerBox, pRateNum) * boxQty * 100) / 100;
              itemMarginPct = Math.round((1 - pRateNum / pricePerBox) * 10000) / 100;
              itemPricingVersion = 2;
              totalVendorRateForOrder += pRateNum * boxQty;
            } else {
              pricePerBox = product.pricePerSqft || pricePerBox;
            }
            productName = product.name;
          }
        }

        const itemTotal = pricePerBox * boxQty;
        calculatedSubtotal += itemTotal;

        verifiedItems.push({
          productId: item.productId,
          productName,
          variantId: item.variantId || "default",
          variantDetails,
          boxQuantity: boxQty,
          pricePerBox,
          totalPrice: itemTotal,
          image: itemImage,
          vendorId: itemVendorId,
          vendorRate: itemVendorRate,
          sellingPrice: pricePerBox,
          mrp: itemMrp,
          commissionAmount: itemCommissionAmount,
          marginPctApplied: itemPricingVersion === 2 ? itemMarginPct : null,
          pricingVersion: itemPricingVersion,
        });
      }

      // 1.1 Server-Side Coupon Verification and Atomic Usage Increment
      let calculatedDiscount = 0;
      if (input.couponCode) {
        const coupon = await tx.coupon.findUnique({
          where: { code: input.couponCode.toUpperCase().trim() },
        });

        if (coupon && coupon.isActive) {
          const isExpired = coupon.validTill && new Date() > new Date(coupon.validTill);
          const limitReached = coupon.usageLimit && coupon.usedCount >= coupon.usageLimit;
          const minOrderSatisfied = !coupon.minOrderValue || calculatedSubtotal >= coupon.minOrderValue;

          if (!isExpired && !limitReached && minOrderSatisfied) {
            if (coupon.discountType === "percentage") {
              calculatedDiscount = Math.round((calculatedSubtotal * coupon.value) / 100);
              if (coupon.maxDiscountCap && calculatedDiscount > coupon.maxDiscountCap) {
                calculatedDiscount = coupon.maxDiscountCap;
              }
            } else {
              calculatedDiscount = coupon.value;
            }

            // Same answer as before payment (checkout-v2, createRazorpayOrder): a coupon that cuts too deep is
            // left out. It must not stop the order, which may already be paid.
            if (!(await couponFitsMargin(tx, { subtotal: calculatedSubtotal, vendorTotal: totalVendorRateForOrder, discount: calculatedDiscount }))) {
              calculatedDiscount = 0;
            }

            // Atomically increment coupon usage count
            if (calculatedDiscount > 0) {
              await tx.coupon.update({
                where: { id: coupon.id },
                data: { usedCount: { increment: 1 } },
              });
            }
          }
        }
      } else if (input.discount && input.discount > 0 && !(await isBrowserActionCall())) {
        // From a browser only a coupon code counts: a bare amount could be anything the page was made to send.
        calculatedDiscount = Math.min(input.discount, calculatedSubtotal);
      }

      // 1.2 Server-Side Delivery Fee & Final Order Total Calculation
      const calculatedDeliveryFee = calculatedSubtotal >= 50000 ? 0 : (input.deliveryFee !== undefined ? input.deliveryFee : 0);
      const calculatedTotal = Math.max(0, calculatedSubtotal + calculatedDeliveryFee - calculatedDiscount);

      // 1.3 Strict Payment Bypass Prevention: Verify Razorpay Signature for Online Orders
      let finalPaymentStatus = "Pending";
      let finalPaymentCollected = false;

      if (String(input.paymentMethod || "").toUpperCase() === "COD") {
        // COD orders must ALWAYS be pending until manually collected
        finalPaymentStatus = "Pending";
        finalPaymentCollected = false;
      } else {
        // Online payment: Require valid HMAC-SHA256 signature
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (input.razorpayOrderId && input.razorpayPaymentId && input.razorpaySignature && keySecret) {
          const text = `${input.razorpayOrderId}|${input.razorpayPaymentId}`;
          const expectedSignature = crypto
            .createHmac("sha256", keySecret)
            .update(text)
            .digest("hex");

          const expectedBuffer = Buffer.from(expectedSignature);
          const signatureBuffer = Buffer.from(input.razorpaySignature);

          const isMatch =
            expectedBuffer.length === signatureBuffer.length &&
            crypto.timingSafeEqual(expectedBuffer, signatureBuffer);

          if (isMatch) {
            finalPaymentStatus = "Paid";
            finalPaymentCollected = true;
          } else {
            console.warn(`[Security Warning] Payment signature mismatch for order ${orderId}. Defaulting to Pending.`);
            finalPaymentStatus = "Pending";
            finalPaymentCollected = false;
          }
        } else {
          // No signature provided: cannot mark as Paid
          finalPaymentStatus = "Pending";
          finalPaymentCollected = false;
        }
      }

      // 2. Resolve or create User in PostgreSQL inside transaction
      let validUserId: string | null = null;
      if (input.userId) {
        const existingUser = await tx.user.findUnique({ where: { id: input.userId } });
        if (existingUser) validUserId = existingUser.id;
      }
      if (!validUserId && cleanEmail) {
        const userByEmail = await tx.user.findUnique({ where: { email: cleanEmail } });
        if (userByEmail) validUserId = userByEmail.id;
      }
      if (!validUserId && cleanPhone.length === 10) {
        const userByPhone = await tx.user.findUnique({ where: { phone: cleanPhone } });
        if (userByPhone) validUserId = userByPhone.id;
      }
      if (!validUserId) {
        try {
          const newUser = await tx.user.create({
            data: {
              phone: cleanPhone.length === 10 ? cleanPhone : `guest_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              email: cleanEmail || null,
              name: input.customerName || (cleanPhone.length === 10 ? `Customer ${cleanPhone.slice(-4)}` : "Customer"),
              role: "customer",
            },
          });
          validUserId = newUser.id;
        } catch {
          if (cleanEmail) {
            const fallbackUser = await tx.user.findUnique({ where: { email: cleanEmail } });
            if (fallbackUser) validUserId = fallbackUser.id;
          }
          if (!validUserId && cleanPhone.length === 10) {
            const fallbackUser = await tx.user.findUnique({ where: { phone: cleanPhone } });
            if (fallbackUser) validUserId = fallbackUser.id;
          }
        }
      }

      // 3. Normalize Address Snapshot
      const rawAddr = (input.shippingAddress || {}) as any;
      const addrHouseNumber = rawAddr.houseNumber || rawAddr.flatNumber || (input as any).deliveryHouseNumber || null;
      const addrBuildingName = rawAddr.buildingName || rawAddr.building || (input as any).deliveryBuildingName || null;
      const addrFloor = rawAddr.floor || (input as any).deliveryFloor || null;
      const addrStreet = rawAddr.street || rawAddr.line1 || (input as any).deliveryStreet || "";
      const addrArea = rawAddr.area || rawAddr.line2 || (input as any).deliveryArea || null;
      const addrLandmark = rawAddr.landmark || (input as any).deliveryLandmark || null;
      const addrCity = rawAddr.city || (input as any).deliveryCity || "Bengaluru";
      const addrDistrict = rawAddr.district || (input as any).deliveryDistrict || null;
      const addrState = rawAddr.state || (input as any).deliveryState || "Karnataka";
      const addrCountry = rawAddr.country || (input as any).deliveryCountry || "India";
      const addrPostalCode = rawAddr.postalCode || rawAddr.pincode || (input as any).deliveryPincode || "";
      const addrFullName = rawAddr.fullName || rawAddr.name || input.customerName;
      const addrPhone = rawAddr.phone || input.customerPhone;

      const compiledCleanAddress = [
        [addrHouseNumber, addrBuildingName].filter(Boolean).join(", "),
        [addrStreet, addrArea].filter(Boolean).join(", "),
        addrLandmark ? `Landmark: ${String(addrLandmark).replace(/^landmark:?\s*/i, "").replace(/^near\s+/i, "")}` : null,
        addrCity,
        [addrState, addrPostalCode].filter(Boolean).join(" - "),
      ].filter(Boolean).map((s: string) => s.trim()).filter((s: string) => s.length > 0).join(", ");

      const normalizedShippingAddress = {
        fullName: addrFullName,
        phone: addrPhone,
        houseNumber: addrHouseNumber,
        buildingName: addrBuildingName,
        floor: addrFloor,
        street: addrStreet,
        area: addrArea,
        landmark: addrLandmark,
        city: addrCity,
        district: addrDistrict,
        state: addrState,
        country: addrCountry,
        postalCode: addrPostalCode,
        formattedAddress: compiledCleanAddress,
      };

      // 3. Upsert Customer CRM inside transaction
      await tx.customer.upsert({
        where: { phone: input.customerPhone },
        update: {
          name: input.customerName,
          email: input.customerEmail || undefined,
          city: addrCity,
          totalOrders: { increment: 1 },
          totalSpent: { increment: calculatedTotal },
        },
        create: {
          name: input.customerName,
          phone: input.customerPhone,
          email: input.customerEmail || null,
          city: addrCity,
          totalOrders: 1,
          totalSpent: calculatedTotal,
          status: "Active",
        },
      });

      // 4. Multi-Vendor Marketplace: Route, Split & Auto-Accept Checks (PRD v2 Feature 2)
      let storeSettings: any = null;
      try {
        storeSettings = await tx.storeSettings.findFirst();
      } catch {}

      const storeAutoAccept = storeSettings?.autoAcceptOrders ?? true;
      const readyMinutes = storeSettings?.readyMinutes ?? 10;
      const cancelWindowMinutes = storeSettings?.cancelWindowMinutes ?? 2;
      const codAutoAcceptCap = storeSettings?.codAutoAcceptCap ?? 5000;
      const currentEstDelivery = storeSettings?.estimatedDelivery || "Within 60 Minutes";

      const customerLat = rawAddr?.latitude ? Number(rawAddr.latitude) : null;
      const customerLng = rawAddr?.longitude ? Number(rawAddr.longitude) : null;

      // Check customer completed order count for Check 7 (COD cap)
      let customerCompletedOrdersCount = 0;
      try {
        customerCompletedOrdersCount = await tx.order.count({
          where: {
            OR: [
              { customerPhone: input.customerPhone },
              ...(validUserId ? [{ userId: validUserId }] : []),
            ],
            orderStatus: { in: ["Delivered", "delivered"] },
          },
        });
      } catch {}

      const productIds = verifiedItems.map((i) => i.productId).filter(Boolean);
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          weightKg: true,
          dimensions: true,
          isBulky: true,
          vendorId: true,
          vendor: {
            select: {
              id: true,
              commissionRate: true,
              businessName: true,
              deliveryMethod: true,
              autoAcceptOrders: true,
              latitude: true,
              longitude: true,
              serviceAreaRadiusKm: true,
              isOnline: true,
              operatingHours: true,
              lastHeartbeatAt: true,
              status: true,
            },
          },
        },
      });

      const productVendorMap = new Map<
        string,
        {
          vendorId: string;
          vendor: any;
          commissionRate: number;
          deliveryMethod: string;
          autoAcceptOrders: boolean;
          weightKg: number;
          isBulky: boolean;
        }
      >();

      for (const p of dbProducts) {
        if (p.vendorId && p.vendor) {
          productVendorMap.set(p.id, {
            vendorId: p.vendorId,
            vendor: p.vendor,
            commissionRate: p.vendor.commissionRate ?? 15,
            deliveryMethod: p.vendor.deliveryMethod || "self",
            autoAcceptOrders: p.vendor.autoAcceptOrders ?? true,
            weightKg: p.weightKg || Number((p.dimensions as any)?.packedWeightKg) || 2.5,
            isBulky: Boolean(p.isBulky),
          });
        }
      }

      // Group items by vendor
      const vendorSubtotals = new Map<
        string,
        {
          vendor: any;
          subtotal: number;
          commissionRate: number;
          deliveryMethod: string;
          autoAccept: boolean;
          totalWeightKg: number;
          hasBulkyItem: boolean;
          v2VendorPayoutSubtotal: number;
          v2CommissionAmount: number;
          v2MarginPctSum: number;
          v2ItemCount: number;
          hasV2Items: boolean;
        }
      >();

      for (const item of verifiedItems) {
        const vInfo = productVendorMap.get(item.productId);
        if (vInfo) {
          // Block order placement if vendor is currently offline
          if (vInfo.vendor && vInfo.vendor.isOnline === false) {
            throw new Error(`The seller "${vInfo.vendor.businessName || "Vendor"}" is currently offline and not accepting orders. Please remove "${item.productName}" from your cart to proceed.`);
          }

          const current = vendorSubtotals.get(vInfo.vendorId) || {
            vendor: vInfo.vendor,
            subtotal: 0,
            commissionRate: vInfo.commissionRate,
            deliveryMethod: vInfo.deliveryMethod,
            autoAccept: vInfo.autoAcceptOrders,
            totalWeightKg: 0,
            hasBulkyItem: false,
            v2VendorPayoutSubtotal: 0,
            v2CommissionAmount: 0,
            v2MarginPctSum: 0,
            v2ItemCount: 0,
            hasV2Items: false,
          };
          const itemWeight = (vInfo.weightKg || 2.5) * (item.boxQuantity || 1);
          current.subtotal += item.totalPrice;
          current.totalWeightKg += itemWeight;
          if (vInfo.isBulky) current.hasBulkyItem = true;
          if (item.pricingVersion === 2 && item.vendorRate) {
            current.hasV2Items = true;
            current.v2VendorPayoutSubtotal += item.vendorRate * item.boxQuantity;
            current.v2CommissionAmount += item.commissionAmount || 0;
            current.v2MarginPctSum += item.marginPctApplied ?? 10;
            current.v2ItemCount += 1;
          }
          vendorSubtotals.set(vInfo.vendorId, current);
        }
      }

      // ── Evaluate 7 Eligibility Checks per Vendor Split (PRD v2 Section 5) ──
      const now = new Date();
      type SplitEvaluation = {
        isEligible: boolean;
        reason: string;
        status: string;
        readyBy: Date | null;
        cancelWindowExpiresAt: Date | null;
        acceptedAt: Date | null;
      };

      const splitEvaluations = new Map<string, SplitEvaluation>();

      for (const [vId, vData] of vendorSubtotals.entries()) {
        const v = vData.vendor;
        let failReason = "";

        // Check 1: Payment
        let check1 = false;
        if (String(input.paymentMethod || "").toUpperCase() === "COD") {
          check1 = true;
        } else if (finalPaymentStatus === "Paid" && finalPaymentCollected) {
          check1 = true;
        } else {
          failReason = "Unverified online payment";
        }

        // Check 2: Vendor flag
        let check2 = false;
        if (check1) {
          if (!storeAutoAccept) {
            failReason = "Platform auto-accept disabled in StoreSettings";
          } else if (!v.autoAcceptOrders) {
            failReason = "Vendor auto-accept disabled";
          } else {
            check2 = true;
          }
        }

        // Check 3: Online check (isOnline === true and heartbeat fresh <= 90s)
        let check3 = false;
        if (check2) {
          const isOnline = Boolean(v.isOnline);
          const heartbeatFresh =
            v.lastHeartbeatAt &&
            now.getTime() - new Date(v.lastHeartbeatAt).getTime() <= 90 * 1000;
          if (!isOnline) {
            failReason = "Vendor is currently offline";
          } else if (!heartbeatFresh) {
            failReason = "Vendor heartbeat stale or unavailable (>90s)";
          } else {
            check3 = true;
          }
        }

        // Check 4: Hours check (operatingHours)
        let check4 = false;
        if (check3) {
          if (isWithinOperatingHours(v.operatingHours, now)) {
            check4 = true;
          } else {
            failReason = "Outside vendor operating hours";
          }
        }

        // Check 5: Stock check (atomic stock check performed for verifiedItems)
        let check5 = false;
        if (check4) {
          check5 = true;
        }

        // Check 6: Radius check
        let check6 = false;
        if (check5) {
          if (customerLat == null || customerLng == null || v.latitude == null || v.longitude == null) {
            failReason = "Delivery address or vendor missing GPS coordinates";
          } else {
            const distKm = haversineDistanceKm(customerLat, customerLng, v.latitude, v.longitude);
            const radiusKm = v.serviceAreaRadiusKm || 10;
            if (distKm <= radiusKm) {
              check6 = true;
            } else {
              failReason = `Delivery distance (${distKm.toFixed(1)}km) exceeds service radius (${radiusKm}km)`;
            }
          }
        }

        // Check 7: COD cap check
        let check7 = false;
        if (check6) {
          if (String(input.paymentMethod || "").toUpperCase() === "COD") {
            if (customerCompletedOrdersCount === 0 && calculatedTotal > codAutoAcceptCap) {
              failReason = `COD order total (₹${calculatedTotal}) exceeds first-time customer cap (₹${codAutoAcceptCap})`;
            } else {
              check7 = true;
            }
          } else {
            check7 = true;
          }
        }

        // Stock availability is the primary decider for automatic acceptance, and only for vendors who
        // turned "Auto-accept orders" ON. With it OFF, every order waits for the vendor to accept it.
        const vendorAutoAccept = Boolean(v.autoAcceptOrders);
        if (!vendorAutoAccept) failReason = "MANUAL_ACCEPT: Vendor auto-accept is OFF, vendor must accept this order";
        const isEligible =
          vendorAutoAccept && allItemsInStock && (check1 || String(input.paymentMethod || "").toUpperCase() === "COD");
        const readyBy = isEligible ? new Date(now.getTime() + readyMinutes * 60 * 1000) : null;
        const cancelExpires = isEligible ? new Date(now.getTime() + cancelWindowMinutes * 60 * 1000) : null;

        splitEvaluations.set(vId, {
          isEligible,
          reason: isEligible
            ? "AUTOMATIC_ACCEPTANCE: Inventory stock verified & deducted"
            : !vendorAutoAccept
              ? failReason
              : (stockReviewNotes || failReason || "MANUAL_FALLBACK: Low or out of stock items requiring vendor confirmation"),
          status: isEligible ? "confirmed" : "pending_vendor_approval",
          readyBy,
          cancelWindowExpiresAt: cancelExpires,
          acceptedAt: isEligible ? now : null,
        });
      }

      // Determine parent order status and auto-accept fields
      let parentAutoAccepted = false;
      let parentOrderStatus = "PENDING_VENDOR_APPROVAL";
      let parentAutoAcceptReason = "";
      let parentConfirmedAt: Date | null = null;
      let parentReadyBy: Date | null = null;
      let parentCancelWindowExpiresAt: Date | null = null;

      // The parent is confirmed only when every vendor's share was auto-accepted; otherwise the
      // customer would be told "Confirmed" while a vendor still has to approve (or may reject).
      const everySplitAutoAccepted =
        splitEvaluations.size > 0 && Array.from(splitEvaluations.values()).every((e) => e.isEligible);

      if (allItemsInStock && everySplitAutoAccepted) {
        // AUTOMATIC ACCEPTANCE: Stock quantity >= ordered quantity
        parentAutoAccepted = true;
        parentOrderStatus = "Confirmed";
        parentAutoAcceptReason = "AUTOMATIC_ACCEPTANCE: Inventory stock verified & deducted";
        parentConfirmedAt = now;
        parentReadyBy = new Date(now.getTime() + readyMinutes * 60 * 1000);
        parentCancelWindowExpiresAt = new Date(now.getTime() + cancelWindowMinutes * 60 * 1000);
      } else {
        // MANUAL FALLBACK: Low stock or out-of-stock
        parentAutoAccepted = false;
        parentOrderStatus = "PENDING_VENDOR_APPROVAL";
        parentAutoAcceptReason = stockReviewNotes || "MANUAL_FALLBACK: Low or out of stock items requiring vendor confirmation";
        parentConfirmedAt = null;
      }

      // ── Create Parent Order & Items inside transaction ──
      const createdOrder = await tx.order.create({
        data: {
          id: orderId,
          userId: validUserId,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerEmail: input.customerEmail || "customer@intrihub.com",
          shippingAddress: normalizedShippingAddress as any,
          subtotal: calculatedSubtotal,
          deliveryFee: calculatedDeliveryFee,
          discount: calculatedDiscount,
          total: calculatedTotal,
          paymentStatus: finalPaymentStatus,
          paymentMethod: String(input.paymentMethod || "").toUpperCase() === "COD" ? "COD" : input.paymentMethod,
          codConfirmed: String(input.paymentMethod || "").toUpperCase() === "COD" || Boolean(input.codConfirmed),
          paymentCollected: finalPaymentCollected,
          paymentId: input.paymentId || (finalPaymentCollected ? input.razorpayPaymentId : null),
          razorpayOrderId: input.razorpayOrderId || null,
          razorpayPaymentId: input.razorpayPaymentId || null,
          razorpaySignature: input.razorpaySignature || null,
          orderStatus: parentOrderStatus,
          autoAccepted: parentAutoAccepted,
          autoAcceptReason: parentAutoAcceptReason,
          confirmedAt: parentConfirmedAt,
          readyBy: parentReadyBy,
          cancelWindowExpiresAt: parentCancelWindowExpiresAt,
          pricingExpiresAt: String(input.paymentMethod || "").toUpperCase() !== "COD" ? new Date(Date.now() + 15 * 60 * 1000) : null,
          pricingVersion: verifiedItems.some((i) => i.pricingVersion === 2) ? 2 : 1,
          estimatedDelivery:
            finalIsScheduled && finalDeliverySlot ? `Scheduled: ${finalDeliverySlot}` : currentEstDelivery,

          // Scheduled Delivery
          isScheduled: finalIsScheduled,
          scheduledFor: finalScheduledFor,
          deliverySlot: finalDeliverySlot,

          // Immutable Delivery Snapshot
          deliveryName: addrFullName,
          deliveryPhone: addrPhone,
          deliveryAddress: compiledCleanAddress,
          deliveryHouseNumber: addrHouseNumber,
          deliveryBuildingName: addrBuildingName,
          deliveryFloor: addrFloor,
          deliveryStreet: addrStreet,
          deliveryArea: addrArea,
          deliveryLandmark: addrLandmark,
          deliveryCity: addrCity,
          deliveryDistrict: addrDistrict,
          deliveryState: addrState,
          deliveryCountry: addrCountry,
          deliveryPostalCode: addrPostalCode,
          deliveryLatitude: rawAddr?.latitude ? Number(rawAddr.latitude) : null,
          deliveryLongitude: rawAddr?.longitude ? Number(rawAddr.longitude) : null,
          deliveryAccuracy: (input.shippingAddress as any)?.accuracy
            ? Number((input.shippingAddress as any).accuracy)
            : null,
          deliveryLocationSource: (input.shippingAddress as any)?.source || "GPS",
          deliveryInstructions:
            (input.shippingAddress as any)?.deliveryInstructions ||
            (input.shippingAddress as any)?.instructions ||
            null,

          items: {
            create: verifiedItems.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              variantId: item.variantId || "default",
              variantDetails: item.variantDetails || "Standard",
              boxQuantity: item.boxQuantity,
              pricePerBox: item.pricePerBox,
              totalPrice: item.totalPrice,
              image: item.image || "",
              vendorId: item.vendorId || null,
              vendorRate: item.vendorRate ?? null,
              sellingPrice: item.sellingPrice ?? item.pricePerBox,
              mrp: item.mrp ?? null,
              commissionAmount: item.commissionAmount ?? null,
              marginPctApplied: item.marginPctApplied ?? null,
              pricingVersion: item.pricingVersion ?? 1,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      // Auto-save delivery address to User Saved Addresses if valid user
      if (validUserId && (addrStreet || addrArea)) {
        try {
          const effectiveStreet = addrStreet || addrArea || "Main Road";
          const effectivePincode = addrPostalCode || "560001";
          // The website sends the address as one line, the app in parts: compare the whole line, or the same place is saved twice.
          const line = (a: { houseNumber?: string | null; buildingName?: string | null; street?: string | null; area?: string | null }) =>
            [a.houseNumber, a.buildingName, a.street, a.area].filter(Boolean).join(", ").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const mine = await tx.address.findMany({ where: { userId: validUserId } });
          const thisLine = line({ houseNumber: addrHouseNumber, buildingName: addrBuildingName, street: effectiveStreet, area: addrArea });
          const existingAddr = mine.some((a) => a.pincode === effectivePincode && (a.street === effectiveStreet || line(a) === thisLine));
          if (!existingAddr) {
            await tx.address.create({
              data: {
                userId: validUserId,
                label: (rawAddr?.label as string) || "Home",
                fullName: addrFullName,
                phone: addrPhone,
                houseNumber: addrHouseNumber,
                buildingName: addrBuildingName,
                floor: addrFloor,
                street: effectiveStreet,
                area: addrArea,
                landmark: addrLandmark,
                city: addrCity || "Bengaluru",
                district: addrDistrict,
                state: addrState || "Karnataka",
                country: addrCountry || "India",
                pincode: effectivePincode,
                postalCode: effectivePincode,
                latitude: rawAddr?.latitude ? Number(rawAddr.latitude) : null,
                longitude: rawAddr?.longitude ? Number(rawAddr.longitude) : null,
                accuracy: (input.shippingAddress as any)?.accuracy
                  ? Number((input.shippingAddress as any).accuracy)
                  : null,
                source: (input.shippingAddress as any)?.source || "ORDER",
                deliveryInstructions: (input.shippingAddress as any)?.deliveryInstructions || null,
                isDefault: mine.length === 0,
              },
            });
          }
        } catch (addrErr) {
          console.warn("[createOrder] Non-fatal error auto-saving user address:", addrErr);
        }
      }

      // Create VendorOrderSplit records
      for (const [vId, vData] of vendorSubtotals.entries()) {
        const evalResult = splitEvaluations.get(vId)!;

        let initialVehicle = "bike";
        if (vData.hasBulkyItem || vData.totalWeightKg > 300) {
          initialVehicle = "tata-ace";
        } else if (vData.totalWeightKg > 20) {
          initialVehicle = "3-wheeler";
        }

        const isV2Split = vData.hasV2Items;
        const avgMarginPct = isV2Split && vData.v2ItemCount > 0 ? Number((vData.v2MarginPctSum / vData.v2ItemCount).toFixed(2)) : null;
        const effectiveCommissionRate = avgMarginPct !== null ? avgMarginPct : (vData.commissionRate || 15);
        const commissionAmount = isV2Split
          ? Number(vData.v2CommissionAmount.toFixed(2))
          : Number(((vData.subtotal * effectiveCommissionRate) / 100).toFixed(2));
        const vendorPayoutAmount = isV2Split
          ? Number(vData.v2VendorPayoutSubtotal.toFixed(2))
          : Number((vData.subtotal - commissionAmount).toFixed(2));

        await tx.vendorOrderSplit.create({
          data: {
            orderId: createdOrder.id,
            vendorId: vId,
            subtotal: vData.subtotal,
            commissionRate: effectiveCommissionRate,
            commissionAmount: commissionAmount,
            vendorPayoutAmount: vendorPayoutAmount,
            vendorPayoutSubtotal: isV2Split ? vendorPayoutAmount : null,
            marginPctApplied: avgMarginPct,
            pricingVersion: isV2Split ? 2 : 1,
            deliveryMethod: vData.deliveryMethod || "self",
            fulfillmentStatus: evalResult.status,
            paymentCollected: finalPaymentCollected,
            autoAccepted: evalResult.isEligible,
            autoAcceptReason: evalResult.reason,
            acceptedAt: evalResult.acceptedAt,
            readyBy: evalResult.readyBy,
            cancelWindowExpiresAt: evalResult.cancelWindowExpiresAt,
            packingDeadline: evalResult.readyBy,
            totalWeightKg: Number(vData.totalWeightKg.toFixed(2)),
            isBulky: vData.hasBulkyItem,
            vehicleType: initialVehicle,
          },
        });

        // Create OrderAlert record for vendor notification tracking. Every new vendor share rings
        // until the vendor acts on it: auto-accepted ones (10-min SLA) and stock-check ones
        // (repeat ring only, never auto-cancelled; see app/api/cron/order-alerts).
        {
          try {
            await tx.orderAlert.create({
              data: {
                orderId: createdOrder.id,
                vendorId: vId,
                step: 1,
                channel: "push",
                platform: "android",
                sentAt: now,
              },
            });
          } catch (alertErr) {
            console.warn("[createOrder] OrderAlert creation warning:", alertErr);
          }
        }
      }

      return createdOrder;
    }, {
      maxWait: 15000,
      timeout: 35000,
    });

    // ── Post-Transaction Notifications & Broadcasts ──
    try {
      await prisma.adminNotification.create({
        data: {
          title: order.isScheduled ? `New Scheduled Order #${order.id} ⏰` : `New Order #${order.id}`,
          message: order.isScheduled
            ? `${order.customerName} scheduled delivery for ${order.deliverySlot} (₹${order.total.toLocaleString("en-IN")})`
            : `${order.customerName} placed an order for ₹${order.total.toLocaleString("en-IN")}`,
          type: "order",
          link: `/admin/orders/${order.id}`,
        },
      });
    } catch (e) {
      console.error("Failed to create admin notification:", e);
    }

    // Customer In-App Notification (strictly per-user DB record)
    if (order.userId && !order.userId.startsWith("usr-")) {
      try {
        await prisma.notification.create({
          data: {
            userId: order.userId,
            title: !order.autoAccepted
              ? `Order #${order.id} Placed`
              : order.isScheduled
              ? `Order #${order.id} Confirmed (Scheduled) ⏰`
              : `Order #${order.id} Confirmed!`,
            message: !order.autoAccepted
              ? `We received your order. The store is checking stock and will confirm it shortly.`
              : order.isScheduled
              ? `Your order is confirmed and scheduled for delivery on ${order.deliverySlot}.`
              : `Thank you for your order! Your ${order.items?.length || 1} item(s) are being prepared for dispatch.`,
            type: "order_placed",
            link: "/account/orders",
          },
        });
      } catch (e) {
        console.error("Failed to create customer notification:", e);
      }

      // Stop cart reminder ladder at once when order is placed (Rule R-6)
      try {
        const { cancelCartReminder } = await import("@/lib/cart-reminder-runner");
        await cancelCartReminder(order.userId);
      } catch (e) {
        console.warn("[createOrder] Cart reminder cancel error:", e);
      }

      // Stock-check orders: tell the customer it is waiting for the store (the confirmed alert
      // follows from syncParentOrderFromSplits when the vendor accepts).
      try {
        const { sendPushToUser } = await import("@/lib/push-notifications");
        if (!order.autoAccepted) {
          await sendPushToUser(order.userId, {
            title: `Order #${order.id} Placed (Stock Verification)`,
            body: `Your order for ₹${order.total.toLocaleString("en-IN")} is pending vendor approval due to stock verification.`,
            data: { orderId: order.id, type: "PENDING_VENDOR_APPROVAL", status: "PENDING_VENDOR_APPROVAL" },
          });
        }
      } catch (e) {
        console.warn("Customer mobile push notification error:", e);
      }
    }

    // Order confirmed: push + email + WhatsApp to every customer, guests included.
    // (The in-app inbox row was written above.)
    if (order.autoAccepted) {
      try {
        const { sendCustomerOrderStatusPush } = await import("@/lib/push-notifications");
        await sendCustomerOrderStatusPush(order.userId, order.id, "CONFIRMED", { total: order.total, skipInApp: true });
      } catch (e) {
        console.warn("Customer order-confirmed alert error:", e);
      }
    }

    // Dispatch Mobile Push Notification to Vendors and Admin
    try {
      const { notifyVendorPush, notifyAdminPush } = await import("@/lib/push-notifications");

      // Notify Super Admins
      await notifyAdminPush({
        title: order.autoAccepted ? `⚡ Order #${order.id} Auto-Accepted 🚀` : `🔔 Order #${order.id} Awaiting Approval ⏰`,
        body: `Order #${order.id} for ₹${order.total.toLocaleString("en-IN")} placed by ${order.customerName} (${order.orderStatus}).`,
        data: { orderId: order.id, type: order.autoAccepted ? "ORDER_AUTO_ACCEPTED" : "PENDING_VENDOR_APPROVAL" },
      });

      // Notify Vendors for each assigned split
      const splits = await prisma.vendorOrderSplit.findMany({
        where: { orderId: order.id },
        select: {
          id: true,
          vendorId: true,
          subtotal: true,
          autoAccepted: true,
          vendor: { select: { ownerId: true } },
        },
      });

      for (const split of splits) {
        if (split.autoAccepted) {
          // Quick Success Chime: Auto-Accepted & Ready to Pack
          await notifyVendorPush({
            vendorId: split.vendorId,
            title: "New Order Auto-Accepted!",
            body: `Order #${order.id} (₹${split.subtotal.toLocaleString("en-IN")}) auto-confirmed from inventory. Ready to pack!`,
            data: { orderId: order.id, type: "ORDER_AUTO_ACCEPTED", requiresManualApproval: false },
            isAutoAccepted: true,
            requiresManualApproval: false,
            isNewOrder: true,
            totalAmount: split.subtotal,
          });
        } else {
          // Loud Ringing Chime: Manual Approval Required
          await notifyVendorPush({
            vendorId: split.vendorId,
            title: "🔔 Urgent | Manual Order Approval Required!",
            body: `Order #${order.id} (₹${split.subtotal.toLocaleString("en-IN")}) requires manual approval. Stock check needed.`,
            data: { orderId: order.id, type: "PENDING_VENDOR_APPROVAL", requiresManualApproval: true },
            isAutoAccepted: false,
            requiresManualApproval: true,
            isNewOrder: true,
            totalAmount: split.subtotal,
          });
        }
      }
    } catch (e) {
      console.warn("Vendor/Admin push notification error:", e);
    }

    // Real-Time Socket Broadcast to Admin Room & Vendor Rooms
    try {
      const { emitSocketEvent } = await import("@/lib/socket-server-emit");
      
      // 1. Admin room broadcast
      await emitSocketEvent({
        event: "new-order",
        room: "admin",
        data: {
          id: order.id,
          orderId: order.id,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          total: order.total,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          orderStatus: order.orderStatus,
          itemsCount: order.items.length,
          items: order.items,
          shippingAddress: order.shippingAddress,
          createdAt: order.createdAt,
        },
      });

      // 2. Vendor rooms broadcast for instant ringing chime & dashboard refresh
      const splitsForSocket = await prisma.vendorOrderSplit.findMany({
        where: { orderId: order.id },
        select: {
          id: true,
          vendorId: true,
          subtotal: true,
          autoAccepted: true,
          vendor: { select: { ownerId: true } },
        },
      });

      for (const split of splitsForSocket) {
        const vendorRooms = [
          `vendor:${split.vendorId}`,
          `vendor_${split.vendorId}`,
          split.vendorId,
        ];
        if (split.vendor?.ownerId) {
          vendorRooms.push(
            `user:${split.vendor.ownerId}`,
            `user_${split.vendor.ownerId}`,
            split.vendor.ownerId,
            `vendor:${split.vendor.ownerId}`
          );
        }

        // Strict vendor isolation: Only include items belonging to this vendor split
        const splitItems = order.items.filter((it: any) => it.vendorId === split.vendorId);
        // Unstamped (legacy) items are only shown when this vendor is the order's sole vendor.
        const effectiveVendorItems =
          splitItems.length > 0
            ? splitItems
            : splitsForSocket.length === 1
              ? order.items.filter((it: any) => !it.vendorId)
              : [];

        const vendorAlertData = {
          orderId: order.id,
          id: order.id,
          splitId: split.id,
          vendorId: split.vendorId,
          customerName: order.customerName,
          total: split.subtotal,
          totalAmount: split.subtotal,
          itemsCount: effectiveVendorItems.length,
          items: effectiveVendorItems,
          isAutoAccepted: split.autoAccepted,
          requiresManualApproval: !split.autoAccepted,
          createdAt: order.createdAt,
        };

        await emitSocketEvent({
          event: "new-order",
          rooms: vendorRooms,
          data: vendorAlertData,
        });
      }
    } catch (e) {
      console.error("Failed to emit socket new-order event:", e);
    }

    safeRevalidate("/admin/orders");
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    // The browser only needs the order itself, not what the vendor is paid.
    if (await isBrowserActionCall()) return { success: true, order: { id: order.id, total: order.total, orderStatus: order.orderStatus } as typeof order };
    return { success: true, order };
  } catch (error: any) {
    console.error("Error creating order:", error);
    return { success: false, error: error?.message || "Failed to create order" };
  }
}

export async function getOrders(options?: {
  status?: string;
  phone?: string;
  limit?: number;
}) {
  if (await denyUnlessStaff()) return [] as never;
  try {
    const where: any = {};
    if (options?.status && options.status !== "All") {
      where.orderStatus = options.status;
    }
    if (options?.phone) {
      where.customerPhone = { contains: options.phone };
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
      },
      orderBy: { createdAt: "desc" },
      take: options?.limit,
    });

    return orders;
  } catch (error) {
    console.error("Error fetching orders:", error);
    return [];
  }
}

export async function getOrderById(id: string) {
  if (await denyUnlessStaff()) return null as never;
  try {
    // The site turns addresses into small letters, order ids are in capitals.
    const order = await prisma.order.findFirst({
      where: { id: { equals: id, mode: "insensitive" } },
      include: {
        items: true,
      },
    });

    return order;
  } catch (error) {
    console.error(`Error fetching order ${id}:`, error);
    return null;
  }
}

export async function getCustomerOrders(params: { userId?: string; phone?: string; email?: string }) {
  try {
    let forCustomer = false;
    // From a browser, a customer only ever sees their own orders: the phone/email/id the page sends
    // is replaced by the signed-in account's own details (staff may look anyone up).
    const { sessionUserId } = await import("@/lib/action-guard");
    if (await isBrowserActionCall()) {
      const { isAdminCaller } = await import("@/lib/vendor-acting");
      if (!(await isAdminCaller())) {
        forCustomer = true;
        const me = await sessionUserId();
        if (!me) return [];
        const self = await prisma.user.findUnique({ where: { id: me }, select: { phone: true, email: true } });
        params = { userId: me, phone: self?.phone || undefined, email: self?.email || undefined };
      }
    }
    const orConditions: any[] = [];

    // Match exact userId if valid DB id (not synthetic)
    if (params.userId && params.userId.trim() && !params.userId.startsWith("usr-")) {
      orConditions.push({ userId: params.userId.trim() });
    }

    // Match real 10-digit phone number only (never synthetic placeholders)
    if (params.phone && params.phone.trim()) {
      const raw = params.phone.trim();
      if (!raw.startsWith("google_") && !raw.startsWith("email_")) {
        const digits = raw.replace(/\D/g, "");
        if (digits.length === 10) {
          orConditions.push({ customerPhone: digits });
          orConditions.push({ customerPhone: `+91 ${digits}` });
          orConditions.push({ customerPhone: `+91${digits}` });
        }
      }
    }

    // Match exact customerEmail if provided and valid
    if (params.email && params.email.trim() && !params.email.includes("example.com")) {
      orConditions.push({ customerEmail: params.email.trim().toLowerCase() });
    }

    if (orConditions.length === 0) return [];

    const orders = await prisma.order.findMany({
      where: { OR: orConditions },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    if (!forCustomer) return orders;
    // What the vendor is paid and what staff note stays with staff.
    return orders.map((o) => ({
      ...o,
      internalNotes: null,
      items: o.items.map((i) => ({ ...i, vendorRate: null, commissionAmount: null, marginPctApplied: null, sellingPrice: null, mrp: null })),
    }));
  } catch (error) {
    console.error("Error fetching customer orders:", error);
    return [];
  }
}

export async function getOrdersByPhone(phone: string) {
  if (await denyUnlessStaff()) return [] as never;
  return getCustomerOrders({ phone });
}

export async function updateOrderStatus(id: string, orderStatus: string) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };

    // One canonical status + a single alert per real stage change (push, inbox, email, WhatsApp,
    // live socket). Admin may correct a status backwards; that never re-sends an old alert.
    const { advanceOrderStatus } = await import("@/lib/order-status-notify");
    await advanceOrderStatus({ orderId: id, nextStatus: orderStatus, allowRegression: true, updatedBy: "admin" });

    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) return { success: false, error: "Order not found" };

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${id}`);
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    return { success: true, order };
  } catch (error: any) {
    console.error("Error updating order status:", error);
    return { success: false, error: error?.message || "Failed to update order status" };
  }
}

export async function updateOrderStatusBulk(ids: string[], newStatus: string) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    if (!ids || ids.length === 0) {
      return { success: false, error: "No order IDs provided for bulk status update" };
    }

    const { advanceOrderStatus } = await import("@/lib/order-status-notify");
    let changed = 0;
    for (const id of ids) {
      const res = await advanceOrderStatus({ orderId: id, nextStatus: newStatus, allowRegression: true, updatedBy: "admin" }).catch(
        (e) => {
          console.warn(`[updateOrderStatusBulk] ${id} failed:`, e);
          return null;
        }
      );
      if (res?.changed) changed++;
    }
    const result = { count: changed };

    safeRevalidate("/admin/orders");
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    return {
      success: true,
      count: result.count,
      message: `Successfully marked ${result.count} order(s) as "${newStatus}"`,
    };
  } catch (error: any) {
    console.error("Error bulk updating order status:", error);
    return { success: false, error: error?.message || "Failed to bulk update order status" };
  }
}

export async function updateOrderTracking(
  id: string,
  data: { courierName: string; trackingNumber: string }
) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    // Save courier details and move the order to Dispatched (never backwards from Out for
    // Delivery / Delivered); the customer gets the "on the way" alert with the tracking number.
    const { advanceOrderStatus } = await import("@/lib/order-status-notify");
    await advanceOrderStatus({
      orderId: id,
      nextStatus: "Dispatched",
      updatedBy: "admin",
      data: { courierName: data.courierName, trackingNumber: data.trackingNumber },
      extra: { courierName: data.courierName, trackingNumber: data.trackingNumber },
    });
    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) return { success: false, error: "Order not found" };

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${id}`);
    safeRevalidate("/account/orders");

    return { success: true, order };
  } catch (error: any) {
    console.error("Error updating order tracking:", error);
    return { success: false, error: error?.message || "Failed to update tracking info" };
  }
}

export async function updateOrderNotes(id: string, internalNotes: string) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    const order = await prisma.order.update({
      where: { id },
      data: { internalNotes },
    });

    safeRevalidate(`/admin/orders/${id}`);
    return { success: true, order };
  } catch (error: any) {
    console.error("Error updating order notes:", error);
    return { success: false, error: error?.message || "Failed to update notes" };
  }
}

export async function updatePaymentCollected(id: string, paymentCollected: boolean) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    const order = await prisma.order.update({
      where: { id },
      data: {
        paymentCollected,
        paymentStatus: paymentCollected ? "Paid" : "Pending",
      },
    });

    safeRevalidate("/admin/orders");
    safeRevalidate(`/admin/orders/${id}`);

    return { success: true, order };
  } catch (error: any) {
    console.error("Error updating payment collected:", error);
    return { success: false, error: error?.message || "Failed to update payment status" };
  }
}

export async function deleteOrder(id: string) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    // 1. Delete associated VendorOrderSplit records
    await prisma.vendorOrderSplit.deleteMany({
      where: { orderId: id },
    });

    // 2. Delete associated OrderItems
    await prisma.orderItem.deleteMany({
      where: { orderId: id },
    });

    // 3. Delete the Order
    await prisma.order.delete({
      where: { id },
    });

    safeRevalidate("/admin/orders");
    safeRevalidate("/admin");
    safeRevalidate(`/admin/orders/${id}`);
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    return { success: true, message: `Order #${id} deleted permanently from database` };
  } catch (error: any) {
    console.error("Error deleting order:", error);
    return { success: false, error: error?.message || "Failed to delete order" };
  }
}

export async function deleteOrdersBulk(ids: string[]) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    if (!ids || ids.length === 0) {
      return { success: false, error: "No order IDs provided for bulk deletion" };
    }

    // 1. Delete associated VendorOrderSplit records
    await prisma.vendorOrderSplit.deleteMany({
      where: { orderId: { in: ids } },
    });

    // 2. Delete associated OrderItems
    await prisma.orderItem.deleteMany({
      where: { orderId: { in: ids } },
    });

    // 3. Delete the Orders
    const result = await prisma.order.deleteMany({
      where: { id: { in: ids } },
    });

    safeRevalidate("/admin/orders");
    safeRevalidate("/admin");
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    return {
      success: true,
      count: result.count,
      message: `Successfully deleted ${result.count} order(s) permanently from database`,
    };
  } catch (error: any) {
    console.error("Error bulk deleting orders:", error);
    return { success: false, error: error?.message || "Failed to bulk delete orders" };
  }
}

export async function createRazorpayOrder({
  amount,
  currency = "INR",
  receipt,
  items,
  couponCode,
}: {
  amount?: number; // in paise
  currency?: string;
  receipt?: string;
  items?: Array<{ productId: string; variantId?: string; boxQuantity: number; pricePerBox?: number }>;
  couponCode?: string;
}) {
  try {
    const key_id = (process.env.RAZORPAY_KEY_ID || "").trim().replace(/^["']|["']$/g, "");
    const key_secret = (process.env.RAZORPAY_KEY_SECRET || "").trim().replace(/^["']|["']$/g, "");

    if (!key_id || !key_secret) {
      console.error("[Razorpay Order] Missing credentials in environment:", {
        hasKeyId: Boolean(key_id),
        hasKeySecret: Boolean(key_secret),
      });
      return { success: false, error: "Razorpay credentials not configured on server" };
    }

    let calculatedPaise = 0;

    if (items && items.length > 0) {
      // 1. Recalculate price server-side from database
      let subtotal = 0;
      let vendorTotal = 0;
      for (const item of items) {
        const boxQty = Math.max(1, parseInt(String(item.boxQuantity || (item as any).quantity || (item as any).boxes || 1), 10));
        let pricePerBox = item.pricePerBox || 0;
        // Same pricing as createOrder(): the shown price, with quantity tiers.
        if (item.variantId && item.variantId !== "default") {
          const v = await prisma.productVariant.findUnique({
            where: { id: item.variantId },
            include: { product: { select: { vendorRate: true, pricePerSqft: true, sellingPrice: true, categoryId: true, categorySlug: true, vendorId: true, commissionPct: true } } },
          });
          if (!v) return { success: false, error: "An item in your cart is no longer available. Please remove it and try again." };
          {
            const baseVRate = v.vendorRate
              ? Number(v.vendorRate)
              : v.product?.vendorRate
                ? Number(v.product.vendorRate)
                : 0;
            if (baseVRate > 0) {
              const marginPct = await getCategoryMarginPct(prisma, v.product?.categoryId, v.product?.categorySlug, v.product?.vendorId, v.product?.commissionPct);
              const { vendorRate } = await resolveLineVendorRate(prisma, {
                productId: v.productId,
                variantId: v.id,
                baseVendorRate: baseVRate,
                productRefRate: v.product?.vendorRate ? Number(v.product.vendorRate) : null,
                qty: boxQty,
              });
              pricePerBox = orderUnitPrice({ shown: shownUnitPrice(v, v.product), baseVendorRate: baseVRate, vendorRate, marginPct });
              vendorTotal += vendorRate * boxQty;
            } else {
              pricePerBox = shownUnitPrice(v, v.product) || pricePerBox;
            }
          }
        } else if (item.productId) {
          const p = await prisma.product.findUnique({ where: { id: item.productId } });
          if (p) {
            const baseRate = p.vendorRate ? Number(p.vendorRate) : 0;
            if (baseRate > 0) {
              const marginPct = await getCategoryMarginPct(prisma, p.categoryId, p.categorySlug, p.vendorId, p.commissionPct);
              const { vendorRate } = await resolveLineVendorRate(prisma, {
                productId: p.id,
                baseVendorRate: baseRate,
                productRefRate: baseRate,
                qty: boxQty,
              });
              pricePerBox = orderUnitPrice({ shown: shownUnitPrice(null, p), baseVendorRate: baseRate, vendorRate, marginPct });
              vendorTotal += vendorRate * boxQty;
            } else {
              pricePerBox = p.pricePerSqft || pricePerBox;
            }
          }
        }
        subtotal += pricePerBox * boxQty;
      }

      // 2. Validate coupon discount server-side
      let discount = 0;
      if (couponCode) {
        const coupon = await prisma.coupon.findUnique({ where: { code: couponCode.toUpperCase().trim() } });
        if (coupon && coupon.isActive) {
          const isExpired = coupon.validTill && new Date() > new Date(coupon.validTill);
          const limitReached = coupon.usageLimit && coupon.usedCount >= coupon.usageLimit;
          const minOrderSatisfied = !coupon.minOrderValue || subtotal >= coupon.minOrderValue;
          if (!isExpired && !limitReached && minOrderSatisfied) {
            discount =
              coupon.discountType === "percentage"
                ? Math.min(coupon.maxDiscountCap || Infinity, Math.round((subtotal * coupon.value) / 100))
                : coupon.value;
            if (!(await couponFitsMargin(prisma, { subtotal, vendorTotal, discount }))) discount = 0;
          }
        }
      }

      const deliveryFee = subtotal >= 50000 ? 0 : 0;
      const totalRupees = Math.max(1, subtotal + deliveryFee - discount);
      calculatedPaise = Math.round(totalRupees * 100);
    } else if (amount) {
      calculatedPaise = typeof amount === "number" ? Math.round(amount) : parseInt(amount, 10);
    }

    if (!calculatedPaise || isNaN(calculatedPaise) || calculatedPaise < 100) {
      return { success: false, error: "Amount must be at least ₹1 (100 paise)" };
    }

    const razorpay = new Razorpay({ key_id, key_secret });
    const order = await razorpay.orders.create({
      amount: calculatedPaise,
      currency: currency || "INR",
      receipt: receipt || `rcpt_${Date.now().toString().slice(-8)}`,
      payment_capture: true,
    });

    return {
      success: true,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      key_id,
    };
  } catch (error: any) {
    console.error("[Razorpay Order] ❌ FULL Razorpay Error Details:", {
      code: error?.error?.code || error?.code,
      description: error?.error?.description || error?.description || error?.message,
      source: error?.error?.source,
      step: error?.error?.step,
      reason: error?.error?.reason,
      field: error?.error?.field,
      statusCode: error?.statusCode,
    });
    return {
      success: false,
      error: error?.error?.description || error?.message || "Failed to create Razorpay order",
    };
  }
}

export async function verifyRazorpayPayment({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  try {
    const key_secret = process.env.RAZORPAY_KEY_SECRET;
    if (!key_secret) {
      return { success: false, error: "Razorpay secret key not configured on server" };
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return { success: false, error: "Missing payment verification parameters" };
    }

    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", key_secret)
      .update(text)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature);
    const signatureBuffer = Buffer.from(razorpay_signature);

    const isMatch =
      expectedBuffer.length === signatureBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, signatureBuffer);

    if (!isMatch) {
      return { success: false, error: "Invalid payment signature. Verification failed." };
    }

    return {
      success: true,
      message: "Payment signature verified successfully",
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
    };
  } catch (error: any) {
    console.error("Error verifying payment signature:", error);
    return { success: false, error: error?.message || "Verification failed" };
  }
}

// ── PRD v2 Feature 2: Cancel Order (Customer, Vendor, CPO, Admin) ─────────
export type CancelOrderInput = {
  orderId: string;
  reason: string;
  cancelledBy: "customer" | "vendor" | "cpo" | "system" | "admin";
  userId?: string;
  vendorId?: string;
};

/**
 * cancelOrder is callable from any browser, so the caller must prove who they are:
 * a customer only their own order, a vendor only an order it has a share of,
 * admin/CPO any order, and "system" only the cron job (CRON_SECRET) or an admin.
 */
async function authorizeOrderCancel(
  order: { id: string; userId: string | null },
  cancelledBy: CancelOrderInput["cancelledBy"],
  vendorId?: string
): Promise<string | null> {
  const { isAdminCaller, resolveActingVendorId } = await import("@/lib/vendor-acting");
  if (await isAdminCaller()) return null;

  if (cancelledBy === "cpo") {
    // The help desk cancels for the company too; its signed session is checked here.
    const { requireHelpdeskApi } = await import("@/lib/api-guard");
    return (await requireHelpdeskApi()) ? "Unauthorized to cancel this order." : null;
  }

  if (cancelledBy === "customer") {
    let callerId: string | null = null;
    try {
      const { getCustomerSession } = await import("@/lib/server-auth");
      callerId = (await getCustomerSession())?.userId || null;
    } catch {}
    if (!callerId) {
      try {
        const { headers } = await import("next/headers");
        const h = await headers();
        if (h.get("authorization")) {
          const { getAuthenticatedMobileUser } = await import("@/lib/mobile-auth");
          callerId = ((await getAuthenticatedMobileUser({ headers: h } as any)) as any)?.id || null;
        }
      } catch {}
    }
    if (!callerId || !order.userId || callerId !== order.userId) return "Unauthorized to cancel this order.";
    return null;
  }

  if (cancelledBy === "vendor") {
    const actingVendorId = await resolveActingVendorId(vendorId);
    if (!actingVendorId) return "Unauthorized to cancel this order.";
    const share = await prisma.vendorOrderSplit.findFirst({
      where: { orderId: order.id, vendorId: actingVendorId },
      select: { id: true },
    });
    return share ? null : "Unauthorized to cancel this order.";
  }

  if (cancelledBy === "system") {
    const secret = process.env.CRON_SECRET;
    try {
      const { headers } = await import("next/headers");
      const auth = (await headers()).get("authorization");
      if (secret && auth === `Bearer ${secret}`) return null;
    } catch {}
    if (!secret && process.env.NODE_ENV !== "production") return null;
  }

  return "Unauthorized to cancel this order.";
}

export async function cancelOrder(input: CancelOrderInput) {
  try {
    const { orderId, reason, cancelledBy, userId, vendorId } = input;
    if (!orderId) {
      return { success: false, error: "Order ID is required." };
    }
    if (!reason || reason.trim().length === 0) {
      return { success: false, error: "Cancellation reason is required." };
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return { success: false, error: "Order not found." };
    }

    const authError = await authorizeOrderCancel(order, cancelledBy, vendorId);
    if (authError) {
      return { success: false, error: authError };
    }

    const currentStatus = order.orderStatus.toLowerCase();
    const terminalStatuses = [
      "cancelled",
      "dispatched",
      "delivered",
      "out for delivery",
      "out_for_delivery",
    ];
    if (terminalStatuses.includes(currentStatus)) {
      return {
        success: false,
        error: `Order cannot be cancelled at this stage (current status: ${order.orderStatus}).`,
      };
    }

    const now = new Date();

    // Check cancellation window for customer
    if (cancelledBy === "customer") {
      if (order.cancelWindowExpiresAt && now > new Date(order.cancelWindowExpiresAt)) {
        return {
          success: false,
          error: "Cancellation window has expired (allowed within 2 minutes of confirmation).",
        };
      }
      if (userId && order.userId && order.userId !== userId) {
        return { success: false, error: "Unauthorized to cancel this order." };
      }
    }

    // Check cancellation window for vendor after auto-accept
    if (cancelledBy === "vendor") {
      if (order.autoAccepted && order.cancelWindowExpiresAt && now > new Date(order.cancelWindowExpiresAt)) {
        return {
          success: false,
          error: "Vendor cancellation window has expired.",
        };
      }
    }

    const isPrepaid = order.paymentStatus === "Paid" && String(order.paymentMethod || "").toUpperCase() !== "COD";

    // ACID Transaction for atomic status update & stock restoration
    const updatedOrder = await prisma.$transaction(async (tx) => {
      // Guard against race condition: check status again inside transaction
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current || terminalStatuses.includes(current.orderStatus.toLowerCase())) {
        throw new Error("Order was already cancelled or dispatched by another process.");
      }

      // Restore stock for each item in the order
      for (const item of order.items) {
        if (item.variantId && item.variantId !== "default") {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: {
              stockBoxes: { increment: item.boxQuantity },
              inStock: true,
            },
          });
        }
        if (item.productId) {
          await tx.product.update({
            where: { id: item.productId },
            data: { inStock: true },
          });
        }
      }

      // Update splits to cancelled
      await tx.vendorOrderSplit.updateMany({
        where: {
          orderId: order.id,
          fulfillmentStatus: { notIn: ["cancelled", "delivered"] },
          ...(vendorId ? { vendorId } : {}),
        },
        data: {
          fulfillmentStatus: "cancelled",
          cancelledBy,
          cancelReason: reason.trim(),
        },
      });

      // Update parent order
      return await tx.order.update({
        where: { id: orderId },
        data: {
          orderStatus: "Cancelled",
          cancelledBy,
          cancelReason: reason.trim(),
          refundStatus: isPrepaid ? (current.refundStatus || "pending") : "not_applicable",
        },
      });
    });

    // Cancelled order: stop every vendor's ringing alert for it.
    await prisma.orderAlert
      .updateMany({
        where: { orderId: order.id, acknowledgedAt: null, ...(vendorId ? { vendorId } : {}) },
        data: { acknowledgedAt: new Date() },
      })
      .catch(() => {});

    // Razorpay refund (idempotent, outside DB transaction)
    let refundResultId: string | null = null;
    let refundStatus = isPrepaid ? "pending" : "not_applicable";

    if (isPrepaid) {
      const { createRefund, onlinePaymentId, razorpayConfigured } = await import("@/lib/refunds");
      if (order.refundId && order.refundStatus === "processed") {
        refundResultId = order.refundId;
        refundStatus = "processed";
      } else if (razorpayConfigured() && onlinePaymentId(order)) {
        try {
          // Refunds whatever is left (the help desk may already have refunded a part).
          const refund = await createRefund({
            orderId: order.id,
            method: "original_payment",
            idempotencyKey: `cancel_${crypto.createHash("sha256").update(order.id).digest("hex").slice(0, 40)}`,
            createdBy: `Order cancelled by ${cancelledBy}`,
            notes: reason.trim(),
            notifyStarted: false,
          });
          refundResultId = refund.razorpayRefundId;
          refundStatus = refund.status === "processed" || refund.status === "failed" ? refund.status : "pending";
        } catch (refErr: any) {
          console.error("[cancelOrder] Refund failed:", refErr?.message || refErr);
          refundStatus = "failed";
          await prisma.order
            .update({ where: { id: order.id }, data: { refundStatus: "failed" } })
            .catch(() => {});
        }
      }
    }

    // Broadcast socket event
    try {
      const { emitSocketEvent } = await import("@/lib/socket-server-emit");
      const cancelSplits = await prisma.vendorOrderSplit.findMany({
        where: { orderId: order.id },
        select: { vendorId: true },
      });
      const phoneDigits = String(order.customerPhone || "").replace(/\D/g, "").slice(-10);
      await emitSocketEvent({
        event: "order-status-updated",
        rooms: [
          "admin",
          `order_${order.id}`,
          ...(order.userId ? [`user:${order.userId}`, `user_${order.userId}`] : []),
          ...(phoneDigits.length === 10 ? [`phone:${phoneDigits}`] : []),
          ...cancelSplits.flatMap((sp) => [`vendor:${sp.vendorId}`, `vendor_${sp.vendorId}`]),
        ],
        data: {
          id: order.id,
          status: "Cancelled",
          orderId: order.id,
          orderStatus: "Cancelled",
          cancelledBy,
          cancelReason: reason,
          refundStatus,
        },
      });
    } catch {}

    // Dispatch Push Notifications (V05 ORDER_CANCELLED_BY_CUSTOMER + U08/U10 to Customer)
    try {
      const { notify } = await import("@/lib/notifications/service");

      // 1. Notify vendor(s) if customer or system cancelled
      if (cancelledBy !== "vendor") {
        const splits = await prisma.vendorOrderSplit.findMany({
          where: { orderId: order.id },
          select: { vendorId: true },
        });
        for (const sp of splits) {
          await notify({
            type: "ORDER_CANCELLED_BY_CUSTOMER",
            vendorId: sp.vendorId,
            data: { orderId: order.id, reason },
          }).catch(() => {});
        }
      }

      // 2. Tell the customer on every channel (push + inbox + email + WhatsApp), guests included.
      const customerReason =
        cancelledBy === "customer"
          ? undefined
          : cancelledBy === "system"
          ? "The store could not confirm it in time"
          : reason.trim();
      const { sendCustomerOrderStatusPush } = await import("@/lib/push-notifications");
      await sendCustomerOrderStatusPush(order.userId, order.id, "CANCELLED", {
        total: order.total,
        reason: customerReason,
      }).catch((e) => console.warn("[cancelOrder] Customer cancel alert failed:", e));

      if (order.userId) {
        // 3. Notify customer with U10 REFUND_INITIATED if applicable
        if (refundStatus === "processed" || refundStatus === "pending") {
          const { getUserNotifyLang, refundInitiatedCopy } = await import("@/lib/notifications/customer-i18n");
          const copy = refundInitiatedCopy(await getUserNotifyLang(order.userId), order.total, order.id);
          await notify({
            type: "REFUND_INITIATED",
            userId: order.userId,
            title: copy.title,
            body: copy.body,
            dedupeKey: `order_${order.id}_REFUND_INITIATED`,
            data: { orderId: order.id, amount: order.total },
          }).catch(() => {});
        }
      }
    } catch (notifErr) {
      console.warn("[cancelOrder] Push dispatch error:", notifErr);
    }

    safeRevalidate("/admin/orders");
    safeRevalidate("/account/orders");
    safeRevalidate("/vendor/orders");

    return {
      success: true,
      message: "Order cancelled successfully.",
      order: updatedOrder,
      refundStatus,
      refundId: refundResultId,
    };
  } catch (err: any) {
    console.error("[cancelOrder] Error:", err);
    return { success: false, error: err.message || "Failed to cancel order." };
  }
}

// ── PRD v2 Feature 2: Reject Vendor Order Split ───────────────────────────
export type RejectVendorSplitInput = {
  splitId: string;
  vendorId: string;
  reason: string;
};

export async function rejectVendorOrderSplit(input: RejectVendorSplitInput) {
  try {
    const { splitId, reason } = input;
    let { vendorId } = input;
    if (!splitId || !vendorId) {
      return { success: false, error: "Split ID and Vendor ID are required." };
    }
    // From a browser, the vendor is whoever is signed in, never the id the caller sends.
    const { isBrowserActionCall } = await import("@/lib/action-guard");
    if (await isBrowserActionCall()) {
      const { resolveActingVendorId } = await import("@/lib/vendor-acting");
      const acting = await resolveActingVendorId(vendorId);
      if (!acting) return { success: false, error: "Unauthorized" };
      vendorId = acting;
    }
    if (!reason || reason.trim().length === 0) {
      return { success: false, error: "Rejection reason is required." };
    }

    const split = await prisma.vendorOrderSplit.findFirst({
      where: { id: splitId, vendorId },
      include: {
        vendor: true,
      },
    });

    if (!split) {
      return { success: false, error: "Split not found or unauthorized." };
    }

    if (split.fulfillmentStatus === "cancelled") {
      return { success: false, error: "Order split is already cancelled." };
    }

    if (["dispatched", "delivered"].includes(split.fulfillmentStatus.toLowerCase())) {
      return {
        success: false,
        error: "Cannot reject an order that has already been dispatched or delivered.",
      };
    }

    const parentOrder = await prisma.order.findUnique({
      where: { id: split.orderId },
      include: { items: true },
    });

    if (!parentOrder) {
      return { success: false, error: "Parent order not found." };
    }

    // Atomic transaction: mark split cancelled & restore stock for this vendor's items
    await prisma.$transaction(async (tx) => {
      await tx.vendorOrderSplit.update({
        where: { id: splitId },
        data: {
          fulfillmentStatus: "cancelled",
          cancelledBy: "vendor",
          cancelReason: reason.trim(),
        },
      });

      // Restore stock for items of this vendor
      const vendorItems = parentOrder.items.filter((i) => i.vendorId === vendorId);
      for (const item of vendorItems) {
        if (item.variantId && item.variantId !== "default") {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: {
              stockBoxes: { increment: item.boxQuantity },
              inStock: true,
            },
          });
        }
        if (item.productId) {
          await tx.product.update({
            where: { id: item.productId },
            data: { inStock: true },
          });
        }
      }

      // Check if all splits for the parent order are now cancelled
      const remainingActive = await tx.vendorOrderSplit.count({
        where: {
          orderId: split.orderId,
          fulfillmentStatus: { notIn: ["cancelled"] },
        },
      });

      if (remainingActive === 0) {
        await tx.order.update({
          where: { id: split.orderId },
          data: {
            orderStatus: "Cancelled",
            cancelledBy: "vendor",
            cancelReason: `All vendor splits rejected: ${reason.trim()}`,
          },
        });
      }
    });

    // Notify customer that vendor could not fulfill item
    try {
      const { notify } = await import("@/lib/notifications/service");
      if (parentOrder.userId) {
        await notify({
          type: "ORDER_CANCELLED",
          userId: parentOrder.userId,
          data: {
            orderId: parentOrder.id,
            reason: `Vendor could not fulfill: ${reason.trim()}`,
          },
        }).catch(() => {});
      }
    } catch {}

    safeRevalidate("/vendor/orders");
    safeRevalidate("/admin/orders");
    safeRevalidate("/account/orders");

    return {
      success: true,
      message: "Order split rejected and cancelled successfully.",
    };
  } catch (err: any) {
    console.error("[rejectVendorOrderSplit] Error:", err);
    return { success: false, error: err.message || "Failed to reject order split." };
  }
}

