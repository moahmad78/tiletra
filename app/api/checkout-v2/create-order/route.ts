import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import Razorpay from "razorpay";
import { checkRateLimit } from "@/lib/rate-limit";
import { orderUnitPrice, shownUnitPrice } from "@/lib/pricing";
import { couponFitsMargin, getCategoryMarginPct, resolveLineVendorRate } from "@/lib/pricing-server";

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log("[Checkout-V2 Create Order] Incoming request started at:", new Date().toISOString());

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anonymous";
    const rateCheck = checkRateLimit(`create-order-v2:${ip}`, 30, 60 * 1000);
    if (!rateCheck.allowed) {
      console.warn(`[Checkout-V2 Create Order] Rate limit exceeded for IP: ${ip}`);
      return NextResponse.json(
        { error: "Too many payment initialization requests. Please wait a moment." },
        { status: 429 }
      );
    }

    // Payment can only start for a signed-in customer: otherwise money could be taken
    // for an order that is then refused for having no account.
    const { getAuthenticatedUser } = await import("@/lib/auth-helpers");
    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json(
        { error: "Please log in to continue.", requiresLogin: true },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { items, couponCode, deliveryType, customAddress } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Cart is empty. Please add items to checkout." },
        { status: 400 }
      );
    }

    // 1. Fetch Store Settings for Delivery & Free Delivery Thresholds
    let settings = await prisma.storeSettings.findFirst();
    if (!settings) {
      settings = {
        freeDeliveryThreshold: 0,
        standardDeliveryFee: 0,
        deliveryFeeEnabled: false,
        bikeDeliveryRate: 0,
        fourWheelerDeliveryRate: 0,
        weightThresholdKg: 20,
      } as any;
    }

    // 2. Independently recalculate Cart Subtotal & Total Weight from Database
    let recalculatedSubtotal = 0;
    let totalWeightKg = 0;
    let vendorTotal = 0;
    const verifiedItems: any[] = [];

    for (const item of items) {
      const quantity = Math.max(1, Number(item.boxQuantity || item.quantity || 1));
      let unitPrice = 0;
      let unitWeight = 1.5; // safe default per box/unit (1.5 kg)
      let title = "Product Item";
      let sku = "SKU-DEFAULT";

      if (item.variantId && item.variantId !== "default") {
        const variant = await prisma.productVariant.findUnique({
          where: { id: item.variantId },
          include: { product: true },
        });

        if (!variant) {
          return NextResponse.json(
            { error: "An item in your cart is no longer available. Please remove it and try again.", unavailable: true },
            { status: 400 }
          );
        }
        {
          if (variant.active === false) {
            return NextResponse.json(
              { error: `The selected variant for "${variant.product?.name || "item"}" is no longer available.`, unavailable: true },
              { status: 400 }
            );
          }

          if (variant.stockBoxes < quantity && !variant.allowBackorders && !variant.product?.allowBackorders) {
            return NextResponse.json(
              {
                error: `Insufficient stock for "${variant.product?.name || "item"}". Only ${variant.stockBoxes} left in stock (requested ${quantity}).`,
                stockError: true,
                availableStock: variant.stockBoxes,
              },
              { status: 400 }
            );
          }

          const vRate = variant.vendorRate
            ? Number(variant.vendorRate)
            : variant.product?.vendorRate
              ? Number(variant.product.vendorRate)
              : 0;
          let tierUnitPrice: number | null = null;
          if (vRate > 0) {
            const marginPct = await getCategoryMarginPct(
              prisma,
              variant.product?.categoryId,
              variant.product?.categorySlug,
              variant.product?.vendorId,
              variant.product?.commissionPct
            );
            const shown = shownUnitPrice(variant, variant.product);
            unitPrice = orderUnitPrice({ shown, baseVendorRate: vRate, vendorRate: vRate, marginPct });
            const tiered = await resolveLineVendorRate(prisma, {
              productId: variant.productId,
              variantId: variant.id,
              baseVendorRate: vRate,
              productRefRate: variant.product?.vendorRate ? Number(variant.product.vendorRate) : null,
              qty: quantity,
            });
            if (tiered.tierApplied) tierUnitPrice = orderUnitPrice({ shown, baseVendorRate: vRate, vendorRate: tiered.vendorRate, marginPct });
            vendorTotal += tiered.vendorRate * quantity;
          } else {
            unitPrice = shownUnitPrice(variant, variant.product);
          }
          unitWeight = variant.weightKg || (variant.sqftPerBox ? (variant.sqftPerBox || 1) * 2 : 2.0);
          title = `${variant.product?.name || "Product"} - ${variant.attributeValue || variant.color || "Standard"}`;
          sku = variant.id;

          if (item.pricePerBox && Math.abs(Number(item.pricePerBox) - unitPrice) > 0.01) {
            return NextResponse.json(
              {
                error: `Price has been updated for "${variant.product?.name || "item"}". Please review your updated order total.`,
                priceUpdated: true,
                oldPrice: Number(item.pricePerBox),
                newPrice: unitPrice,
              },
              { status: 409 }
            );
          }

          // Quantity tier: the client sends the base unit price (checked above); the tier rate applies on top.
          if (tierUnitPrice !== null && tierUnitPrice < unitPrice) unitPrice = tierUnitPrice;
        }
      } else if (item.productId) {
        const product = await prisma.product.findUnique({
          where: { id: item.productId },
        });

        if (product) {
          const pRate = product.vendorRate ? Number(product.vendorRate) : 0;
          if (pRate > 0) {
            const marginPct = await getCategoryMarginPct(prisma, product.categoryId, product.categorySlug, product.vendorId, product.commissionPct);
            const tiered = await resolveLineVendorRate(prisma, {
              productId: product.id,
              baseVendorRate: pRate,
              productRefRate: pRate,
              qty: quantity,
            });
            unitPrice = orderUnitPrice({ shown: shownUnitPrice(null, product), baseVendorRate: pRate, vendorRate: tiered.vendorRate, marginPct });
            vendorTotal += tiered.vendorRate * quantity;
          } else {
            unitPrice = product.pricePerSqft || 0;
          }
          title = product.name;
        }
      }

      if (unitPrice <= 0 && item.pricePerBox) {
        unitPrice = Number(item.pricePerBox);
      }

      const itemTotal = unitPrice * quantity;
      recalculatedSubtotal += itemTotal;
      totalWeightKg += unitWeight * quantity;

      verifiedItems.push({
        productId: item.productId,
        variantId: item.variantId,
        title,
        sku,
        quantity,
        price: unitPrice,
        total: itemTotal,
        weightKg: unitWeight * quantity,
      });
    }

    // 3. Evaluate Vehicle Delivery Fee Slabs (Delivery Fee turned OFF)
    let deliveryFee = 0;
    let vehicleType = "Free Delivery";

    // 4. Validate Coupon Discount server-side
    let discount = 0;
    let appliedCoupon: any = null;

    if (couponCode) {
      const cleanCoupon = couponCode.toUpperCase().trim();
      const coupon = await prisma.coupon.findUnique({
        where: { code: cleanCoupon },
      });

      if (coupon && coupon.isActive) {
        const isExpired = coupon.validTill && new Date() > new Date(coupon.validTill);
        const limitReached = coupon.usageLimit && coupon.usedCount >= coupon.usageLimit;
        const minOrderSatisfied = !coupon.minOrderValue || recalculatedSubtotal >= coupon.minOrderValue;

        if (!isExpired && !limitReached && minOrderSatisfied) {
          discount =
            coupon.discountType === "percentage"
              ? Math.min(coupon.maxDiscountCap || Infinity, Math.round((recalculatedSubtotal * coupon.value) / 100))
              : Math.min(coupon.value, recalculatedSubtotal);
          if (await couponFitsMargin(prisma, { subtotal: recalculatedSubtotal, vendorTotal, discount })) appliedCoupon = coupon.code;
          else discount = 0;
        }
      }
    }

    // 5. Final Grand Total in INR and Paise
    const finalTotalRupees = Math.max(1, recalculatedSubtotal + deliveryFee - discount);
    const amountPaise = Math.round(finalTotalRupees * 100);

    console.log("[Checkout-V2 Create Order] Price Breakdown:", {
      subtotal: recalculatedSubtotal,
      totalWeightKg: totalWeightKg.toFixed(2),
      deliveryFee,
      vehicleType,
      discount,
      appliedCoupon,
      finalTotalRupees,
      amountPaise,
    });

    // 6. Razorpay API Key Check
    const key_id = (process.env.RAZORPAY_KEY_ID || "").trim();
    const key_secret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

    if (!key_id || !key_secret) {
      console.error("[Checkout-V2 Create Order] Missing Razorpay credentials in server environment variables!");
      return NextResponse.json(
        { error: "Razorpay credentials not configured on server" },
        { status: 500 }
      );
    }

    // 7. Call Razorpay Orders API with Full Error Diagnostic Logging
    const razorpay = new Razorpay({ key_id, key_secret });
    const receipt = `rcpt_${Date.now().toString().slice(-8)}`;

    try {
      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt,
        payment_capture: true,
        notes: {
          subtotal: recalculatedSubtotal.toString(),
          deliveryFee: deliveryFee.toString(),
          vehicleType,
          discount: discount.toString(),
          coupon: appliedCoupon || "NONE",
          itemCount: items.length.toString(),
        },
      });

      console.log(`[Checkout-V2 Create Order] ✔ Razorpay Order Created [${Date.now() - startTime}ms]:`, {
        order_id: rzpOrder.id,
        amount: rzpOrder.amount,
        status: rzpOrder.status,
        receipt: rzpOrder.receipt,
      });

      return NextResponse.json({
        success: true,
        order_id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        receipt: rzpOrder.receipt,
        key_id,
        breakdown: {
          subtotal: recalculatedSubtotal,
          deliveryFee,
          vehicleType,
          totalWeightKg: Number(totalWeightKg.toFixed(1)),
          discount,
          grandTotal: finalTotalRupees,
        },
      });
    } catch (rzpError: any) {
      console.error("[Checkout-V2 Create Order] ❌ FULL Razorpay API Error:", {
        statusCode: rzpError?.statusCode,
        error: rzpError?.error,
        code: rzpError?.error?.code || rzpError?.code,
        description: rzpError?.error?.description || rzpError?.description || rzpError?.message,
        source: rzpError?.error?.source,
        step: rzpError?.error?.step,
        reason: rzpError?.error?.reason,
        field: rzpError?.error?.field,
        raw: rzpError,
      });

      const message =
        rzpError?.error?.description ||
        rzpError?.description ||
        rzpError?.message ||
        "Razorpay order initialization failed";

      return NextResponse.json(
        {
          error: message,
          details: {
            code: rzpError?.error?.code || "RAZORPAY_ERROR",
            description: message,
            source: rzpError?.error?.source || "razorpay",
            step: rzpError?.error?.step,
            reason: rzpError?.error?.reason,
          },
        },
        { status: 400 }
      );
    }
  } catch (error: any) {
    console.error("[Checkout-V2 Create Order] Unexpected Server Error:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error creating order" },
      { status: 500 }
    );
  }
}
