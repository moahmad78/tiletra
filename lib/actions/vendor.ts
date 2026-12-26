"use server";

import { prisma } from "@/lib/prisma";
import { resolveActingVendorId, isAdminCaller } from "@/lib/vendor-acting";
import { VENDOR_LOGIN_LOCKED, changesVendorLogin } from "@/lib/vendor-login-lock";
import type { Product } from "@/lib/data/products";
import { formatProduct, safeRevalidate, withOwnRates } from "@/lib/formatters";
import { createProduct, updateProduct, deleteProduct, CreateProductInput } from "./products";
import {
  DEFAULT_DELIVERY_SLOTS,
  MASTER_DELIVERY_SLOTS,
  sanitizeDeliverySlots,
  type DeliverySlotDefinition,
} from "@/lib/delivery-slots";
import { getStoreDeliverySlotsConfig } from "./settings";
import { resolveVendorContext, logAdminAuditAction } from "@/lib/vendor-workspace-auth";
import { notifyVendorOfAdminChanges } from "@/lib/notifications/vendor-workspace-notify";

export type VendorApplicationInput = {
  businessName: string;
  ownerName: string;
  contactEmail: string;
  contactPhone: string;
  category?: string;
  businessAddress?: string;
  gstNumber?: string;
  description?: string;
  logo?: string;
};

// 1. Vendor Registration / Self-Signup (creates user + vendor application)
export async function registerVendor(input: VendorApplicationInput) {
  try {
    const cleanPhone = input.contactPhone.replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      return { success: false, error: "Please enter a valid 10-digit phone number" };
    }

    const email = input.contactEmail.toLowerCase().trim();
    if (!email || !email.includes("@")) {
      return { success: false, error: "Please enter a valid email address" };
    }

    if (!input.businessName || input.businessName.trim().length < 2) {
      return { success: false, error: "Please provide a valid shop/business name" };
    }

    // Generate unique slug for the vendor
    const baseSlug = input.businessName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = `${baseSlug}-${cleanPhone.slice(-4)}`;

    // Check if phone or email is already registered as vendor
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ phone: cleanPhone }, { email }],
      },
      include: { vendor: true },
    });

    if (existingUser?.vendor) {
      return {
        success: false,
        error: "A vendor account with this phone or email already exists. Please log in.",
      };
    }

    let userId = existingUser?.id;

    if (existingUser) {
      // Upgrade existing user role to vendor
      await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          name: input.ownerName || existingUser.name,
          role: "vendor",
        },
      });
    } else {
      // Create new user with vendor role
      const newUser = await prisma.user.create({
        data: {
          name: input.ownerName || input.businessName,
          phone: cleanPhone,
          email,
          role: "vendor",
          phoneVerified: true,
          emailVerified: true,
        },
      });
      userId = newUser.id;
    }

    // Create the Vendor record in pending state
    const newVendor = await prisma.vendor.create({
      data: {
        businessName: input.businessName.trim(),
        slug,
        ownerId: userId!,
        contactEmail: email,
        contactPhone: cleanPhone,
        businessAddress: input.businessAddress || "",
        category: input.category || "General Building Materials",
        gstNumber: input.gstNumber?.trim().toUpperCase() || null,
        description: input.description || "",
        logo: input.logo || null,
        status: "pending",
        commissionRate: 10,
      },
    });

    safeRevalidate("/admin/vendors");
    safeRevalidate("/vendor");

    return {
      success: true,
      vendor: newVendor,
      message: "Application submitted successfully! Our team will review and approve your account shortly.",
    };
  } catch (error: any) {
    console.error("Error registering vendor:", error);
    return { success: false, error: error?.message || "Failed to submit vendor application" };
  }
}

// 2. Fetch Vendor Profile
export async function getVendorProfile(vendorId?: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return null;
    const vendor = await prisma.vendor.findUnique({
      where: { id: effectiveVendorId },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });
    // Bank details are for the shop itself and the admin, not the CPO.
    const forCpo = vendor && (context ? context.actor.type === "CPO" : Boolean(await (await import("@/lib/cpo/auth")).getCpoSession()) && !(await (await import("@/lib/server-auth")).getAdminSession()));
    if (forCpo) Object.assign(vendor, { bankAccountHolder: null, bankName: null, bankAccountNumber: null, bankIfscCode: null, bankUpiId: null });
    if (vendor) Object.assign(vendor, { passwordHash: null });
    return vendor;
  } catch (error) {
    console.error("Error fetching vendor profile:", error);
    return null;
  }
}

// 2b. Get Active Vendors For Selection (Admin & CPO Target Mapping)
export async function getActiveVendorsForSelection() {
  try {
    const vendors = await prisma.vendor.findMany({
      where: { status: "approved" },
      select: {
        id: true,
        businessName: true,
        contactPhone: true,
        category: true,
        status: true,
      },
      orderBy: { businessName: "asc" },
    });
    return vendors;
  } catch (error) {
    console.error("Error fetching active vendors:", error);
    return [];
  }
}

// 3. Update Vendor Profile (scoped)
export async function updateVendorProfile(
  vendorId: string,
  input: {
    businessName?: string;
    contactEmail?: string;
    contactPhone?: string;
    businessAddress?: string;
    description?: string;
    logo?: string;
    shopPhotoUrl?: string;
    category?: string;
    gstNumber?: string;
    deliveryMethod?: string;
    deliveryFeeEnabled?: boolean;
    customDeliveryFee?: number | null;
    freeDeliveryThreshold?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    locationAccuracy?: number | null;
  }
) {
  try {
    const context = await resolveVendorContext();
    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      return {
        success: false,
        error: "Forbidden (403): Vendor profile and business details are view-only while acting in Vendor Workspace mode.",
      };
    }

    // The id comes from the browser: a shop may only change itself.
    if (!vendorId || (await resolveActingVendorId(vendorId)) !== vendorId) return { success: false, error: "Unauthorized" };

    const current = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { contactPhone: true, contactEmail: true } });
    if (!current) return { success: false, error: "Shop not found" };
    if (changesVendorLogin(current, input)) return { success: false, error: VENDOR_LOGIN_LOCKED };

    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        businessName: input.businessName?.trim(),
        businessAddress: input.businessAddress?.trim(),
        description: input.description?.trim(),
        logo: input.logo,
        shopPhotoUrl: input.shopPhotoUrl?.trim(),
        category: input.category?.trim(),
        gstNumber: input.gstNumber?.trim().toUpperCase(),
        ...(input.deliveryMethod !== undefined && { deliveryMethod: input.deliveryMethod.trim() }),
        ...(input.deliveryFeeEnabled !== undefined && { deliveryFeeEnabled: input.deliveryFeeEnabled }),
        ...(input.customDeliveryFee !== undefined && { customDeliveryFee: input.customDeliveryFee }),
        ...(input.freeDeliveryThreshold !== undefined && { freeDeliveryThreshold: input.freeDeliveryThreshold }),
        ...(input.latitude !== undefined && { latitude: input.latitude }),
        ...(input.longitude !== undefined && { longitude: input.longitude }),
        ...(input.locationAccuracy !== undefined && { locationAccuracy: input.locationAccuracy }),
      } as any,
    });

    safeRevalidate("/vendor/settings");
    safeRevalidate("/vendor");
    safeRevalidate(`/admin/vendors`);
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return { success: true, vendor: updated, message: "Shop details updated successfully!" };
  } catch (error: any) {
    console.error("Error updating vendor profile:", error);
    return { success: false, error: error?.message || "Failed to update profile" };
  }
}

// 3b. Update Vendor Delivery & Shipping Settings
export async function updateVendorDeliverySettings(
  vendorId: string,
  input: {
    deliveryMethod?: "self" | "platform";
    deliveryFeeEnabled: boolean;
    customDeliveryFee?: number | null;
    freeDeliveryThreshold?: number | null;
  }
) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, error: "Vendor ID required" };

    const updateData: any = {
      deliveryFeeEnabled: input.deliveryFeeEnabled,
      customDeliveryFee: input.customDeliveryFee !== undefined ? input.customDeliveryFee : undefined,
      freeDeliveryThreshold: input.freeDeliveryThreshold !== undefined ? input.freeDeliveryThreshold : undefined,
    };

    if (input.deliveryMethod) {
      updateData.deliveryMethod = input.deliveryMethod;
    }

    const updated = await prisma.vendor.update({
      where: { id: effectiveVendorId },
      data: updateData,
    });

    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: effectiveVendorId,
        actorRole: context.actor.type,
        action: "DELIVERY_SETTINGS_UPDATED",
        entity: "Vendor",
        entityId: effectiveVendorId,
        before: { deliveryMethod: (updated as any).deliveryMethod },
        after: updateData,
      });
      await notifyVendorOfAdminChanges(
        effectiveVendorId,
        "IntriHub team updated delivery and shipping settings on your store."
      );
    }

    safeRevalidate("/vendor/settings");
    safeRevalidate("/vendor");
    safeRevalidate("/checkout");
    safeRevalidate("/cart");

    return {
      success: true,
      vendor: updated,
      message: "Delivery and shipping settings saved successfully!",
    };
  } catch (error: any) {
    console.error("Error updating vendor delivery settings:", error);
    return {
      success: false,
      error: error?.message || "Failed to update delivery settings",
    };
  }
}

// 4. Get Vendor Products (Strictly Scoped by vendorId)
/**
 * Commission % used to turn this vendor's rate into the customer price
 * (vendor's own % if admin set one, else the category margin; never below 10%).
 */
export async function getVendorPricingMargin(
  vendorId?: string | null,
  categoryId?: string | null,
  productId?: string | null
): Promise<number> {
  const { getCategoryMarginPct } = await import("@/lib/pricing-server");
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId || undefined);
    if (productId && effectiveVendorId) {
      // An existing product may have its own commission pinned by admin.
      const product = await prisma.product.findFirst({
        where: { id: productId, vendorId: effectiveVendorId },
        select: { categoryId: true, categorySlug: true, commissionPct: true },
      });
      if (product) {
        return await getCategoryMarginPct(prisma, product.categoryId, product.categorySlug, effectiveVendorId, product.commissionPct);
      }
    }
    return await getCategoryMarginPct(prisma, categoryId || null, null, effectiveVendorId || null);
  } catch {
    return await getCategoryMarginPct(prisma, categoryId || null, null, null);
  }
}

export async function getVendorProducts(
  vendorId?: string,
  options?: {
    search?: string;
    status?: string; // all | active | paused | draft
    approvalStatus?: string; // all | pending | approved | rejected
  }
): Promise<Product[]> {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return [];

    const where: any = { vendorId: effectiveVendorId };

    if (options?.status && options.status !== "all") {
      where.status = options.status;
    } else {
      // Deleted products are soft-deleted as "discontinued"; keep them out of the vendor's list.
      where.status = { not: "discontinued" };
    }
    if (options?.approvalStatus && options.approvalStatus !== "all") {
      where.approvalStatus = options.approvalStatus;
    }
    if (options?.search) {
      const term = options.search.trim();
      where.AND = [
        {
          OR: [
            { name: { contains: term, mode: "insensitive" } },
            { description: { contains: term, mode: "insensitive" } },
            { categoryName: { contains: term, mode: "insensitive" } },
          ],
        },
      ];
    }

    const dbProducts = await prisma.product.findMany({
      where,
      include: {
        variants: true,
        attributes: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return dbProducts.map(withOwnRates);
  } catch (error) {
    console.error("Error fetching vendor products:", error);
    return [];
  }
}

/** One of the shop's own items for the edit screen, whatever its approval state. */
export async function getVendorProduct(vendorId: string, productId: string): Promise<Product | null> {
  const context = await resolveVendorContext();
  const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
  if (!effectiveVendorId || !productId) return null;
  const row = await prisma.product.findFirst({
    where: { id: productId, vendorId: effectiveVendorId, status: { not: "discontinued" } },
    include: { variants: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, attributes: true, priceTiers: true },
  });
  return row ? withOwnRates(row) : null;
}

/** Changes stock only: no price is touched and nothing goes back for approval. */
export async function updateVendorStock(vendorId: string, productId: string, stock: Record<string, number>) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false as const, error: "Please log in again" };
    const product = await prisma.product.findFirst({
      where: { id: productId, vendorId: effectiveVendorId, status: { not: "discontinued" } },
      include: { variants: true },
    });
    if (!product) return { success: false as const, error: "Item not found in your shop" };
    const rows = product.variants.filter((v) => stock[v.id] !== undefined).map((v) => ({ v, left: Number(stock[v.id]) }));
    if (rows.length === 0) return { success: false as const, error: "Nothing to save" };
    if (rows.some((r) => !Number.isInteger(r.left) || r.left < 0 || r.left > 1000000)) {
      return { success: false as const, error: "Stock must be a whole number, 0 or more" };
    }
    const sells = (list: Array<{ stockBoxes: number; active: boolean }>) => product.inStock && list.some((v) => v.active && v.stockBoxes > 0);
    const before = sells(product.variants);
    const after = product.variants.map((v) => ({ ...v, stockBoxes: rows.find((r) => r.v.id === v.id)?.left ?? v.stockBoxes }));
    const anyLeft = after.some((v) => v.active && (v.stockBoxes > 0 || v.allowBackorders));
    await prisma.$transaction([
      ...rows.map((r) =>
        prisma.productVariant.update({ where: { id: r.v.id }, data: { stockBoxes: r.left, inStock: r.left > 0 || r.v.allowBackorders } })
      ),
      prisma.product.update({ where: { id: product.id }, data: { inStock: anyLeft } }),
    ]);
    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: effectiveVendorId,
        actorRole: context.actor.type,
        action: "ITEM_UPDATED",
        entity: "Product",
        entityId: product.id,
        before: Object.fromEntries(rows.map((r) => [r.v.id, r.v.stockBoxes])),
        after: Object.fromEntries(rows.map((r) => [r.v.id, r.left])),
      });
    }
    // Customers waiting for this item hear about it, as with every other way of adding stock.
    if (!before && after.some((v) => v.active && v.stockBoxes > 0) && product.status === "active" && product.approvalStatus === "approved") {
      const price = Math.min(...after.map((v) => Number(v.sellingPrice ?? v.price ?? v.pricePerBox)).filter((x) => x > 0), Infinity);
      const { checkAndDispatchProductAutomations } = await import("@/lib/product-automation-triggers");
      checkAndDispatchProductAutomations({
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        productImage: product.images?.[0] || null,
        vendorId: product.vendorId,
        previousInStock: false,
        previousPrice: Number.isFinite(price) ? price : 0,
        newInStock: true,
        newPrice: Number.isFinite(price) ? price : 0,
      }).catch((err) => console.error("[updateVendorStock] alert error:", err));
    }
    safeRevalidate("/shop");
    safeRevalidate(`/product/${product.slug}`);
    return { success: true as const };
  } catch (error) {
    console.error("updateVendorStock error:", error);
    return { success: false as const, error: "Stock could not be saved. Please try again." };
  }
}

/** Published reviews on the shop's own items, newest first. */
export async function getVendorReviews(vendorId: string) {
  const context = await resolveVendorContext();
  const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
  if (!effectiveVendorId) return [];
  const rows = await prisma.review.findMany({
    where: { status: "PUBLISHED", product: { vendorId: effectiveVendorId } },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      user: { select: { name: true } },
      product: { select: { name: true, slug: true, images: true } },
      media: { select: { id: true, type: true, url: true, thumbnailUrl: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt,
    name: r.user?.name || "Customer",
    item: r.product.name,
    slug: r.product.slug,
    photo: r.product.images?.[0] || null,
    photos: r.media.filter((m) => m.type === "IMAGE").map((m) => m.thumbnailUrl || m.url),
  }));
}

// Helper to ensure demo/registered vendor exists in DB
async function ensureVendorRecord(vendorId: string) {
  let vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
  if (vendor) return vendor;

  const demoMap: Record<string, { name: string; slug: string; email: string; phone: string; cat: string; owner: string }> = {
    "vnd-001": {
      name: "Sri Balaji Electricals & Hardware",
      slug: "sri-balaji-electricals",
      email: "balaji.electricals@intrihub.com",
      phone: "9845012345",
      cat: "Electricals & Lighting",
      owner: "Ramesh Kumar",
    },
    "vnd-002": {
      name: "Royal Ceramics & Sanitaryware",
      slug: "royal-ceramics",
      email: "royal.ceramics@intrihub.com",
      phone: "9876543210",
      cat: "Sanitary & Bath Fittings",
      owner: "Anand Poddar",
    },
    "vnd-003": {
      name: "Apex Plumbing Supplies",
      slug: "apex-plumbing",
      email: "apex.plumbing@intrihub.com",
      phone: "9123456780",
      cat: "Plumbing & Pipes",
      owner: "Vikas Sharma",
    },
  };

  const demo = demoMap[vendorId];
  if (demo) {
    let user = await prisma.user.findFirst({
      where: { OR: [{ phone: demo.phone }, { email: demo.email }] },
    });
    if (!user) {
      user = await prisma.user.create({
        data: {
          name: demo.owner,
          email: demo.email,
          phone: demo.phone,
          role: "vendor",
          phoneVerified: true,
        },
      });
    }
    vendor = await prisma.vendor.upsert({
      where: { id: vendorId },
      update: {
        businessName: demo.name,
        slug: demo.slug,
        contactEmail: demo.email,
        contactPhone: demo.phone,
        category: demo.cat,
        status: "approved",
        ownerId: user.id,
      },
      create: {
        id: vendorId,
        businessName: demo.name,
        slug: demo.slug,
        contactEmail: demo.email,
        contactPhone: demo.phone,
        category: demo.cat,
        status: "approved",
        ownerId: user.id,
      },
    });
  }

  return vendor;
}

// 5. Vendor Create Product (Submits with approvalStatus: "pending")
export async function createVendorProduct(vendorId: string, input: CreateProductInput) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, error: "Vendor ID required" };

    const vendor = await ensureVendorRecord(effectiveVendorId);
    if (!vendor) return { success: false, error: "Vendor not found. Please refresh and try again." };

    if (vendor.status === "suspended") {
      return { success: false, error: "Your vendor account is suspended. Contact support." };
    }

    // Determine auto-publish status directly from DB record or direct live publish request
    const isAutoPublish = Boolean(vendor.autoPublishEnabled);
    // Admin/CPO uploads are approved; vendors go live directly only with auto-publish on.
    const isSuperActor = context?.actor.type === "ADMIN" || context?.actor.type === "CPO";
    if (!isSuperActor) {
      // Sales/review badges are IntriHub's to award, not the vendor's.
      const strip = (tags: any) =>
        Array.isArray(tags) ? tags.filter((t: any) => t !== "BEST_SELLER" && t !== "TOP_RATED") : tags;
      if ((input as any).tags) (input as any).tags = strip((input as any).tags);
      if (Array.isArray(input.variants)) {
        input.variants = input.variants.map((v: any) => (v?.tags ? { ...v, tags: strip(v.tags) } : v));
      }
    }
    const approvalStatus = isSuperActor || isAutoPublish ? "approved" : "pending";

    const createdByAdminId = context?.actor.type === "ADMIN" ? context.actor.adminId : undefined;
    const updatedByAdminId = context?.actor.type === "ADMIN" ? context.actor.adminId : undefined;
    const createdByCpoId = context?.actor.type === "CPO" ? context.actor.cpoId : undefined;
    const updatedByCpoId = context?.actor.type === "CPO" ? context.actor.cpoId : undefined;

    // Force vendorId and status for vendor submissions
    const res = await createProduct({
      ...input,
      vendorId: vendor.id,
      status: input.status || "active",
      approvalStatus,
      rejectionReason: null,
      createdByAdminId,
      updatedByAdminId,
      createdByCpoId,
      updatedByCpoId,
      actorRole: context?.actor.type || undefined,
    } as any);

    if (res.success && res.product && (context?.actor.type === "ADMIN" || context?.actor.type === "CPO")) {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: vendor.id,
        actorRole: context.actor.type,
        action: "ITEM_CREATED",
        entity: "Product",
        entityId: res.product.id,
        after: {
          name: res.product.name,
          categorySlug: res.product.categorySlug,
          pricePerBox: res.product.variants?.[0]?.pricePerBox || 0,
        },
      });
    }

    safeRevalidate("/vendor/products");
    safeRevalidate("/admin/product-approvals");
    safeRevalidate("/admin/products");
    safeRevalidate("/shop");
    safeRevalidate("/");

    return res;
  } catch (error: any) {
    console.error("Error creating vendor product:", error);
    return { success: false, error: error?.message || "Failed to create product" };
  }
}

// 6. Vendor Update Product (Verifies ownership, auto-publishes if enabled else resets approval)
export async function updateVendorProduct(
  vendorId: string,
  productId: string,
  input: Partial<CreateProductInput>
) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, error: "Vendor ID required" };

    const vendor = await ensureVendorRecord(effectiveVendorId);
    if (!vendor) return { success: false, error: "Vendor not found" };

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.vendorId !== vendor.id) {
      return { success: false, error: "Unauthorized: You do not own this product" };
    }

    const isAutoPublish = Boolean(vendor.autoPublishEnabled);
    const approvalStatus = (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") ? "approved" : (isAutoPublish ? "approved" : "pending");
    const updatedByAdminId = context?.actor.type === "ADMIN" ? context.actor.adminId : undefined;
    const updatedByCpoId = context?.actor.type === "CPO" ? context.actor.cpoId : undefined;

    // Resubmit for approval upon modifications if auto-publish is false
    const res = await updateProduct(productId, {
      ...input,
      vendorId: vendor.id,
      approvalStatus,
      rejectionReason: null,
      updatedByAdminId,
      updatedByCpoId,
      actorRole: context?.actor.type || undefined,
    } as any);

    if (res.success && (context?.actor.type === "ADMIN" || context?.actor.type === "CPO")) {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: vendor.id,
        actorRole: context.actor.type,
        action: "ITEM_UPDATED",
        entity: "Product",
        entityId: productId,
        before: {
          name: existing.name,
          status: existing.status,
          pricePerSqft: existing.pricePerSqft,
        },
        after: input,
      });
    }

    if (res.success && res.product && approvalStatus === "pending") {
      try {
        await prisma.adminNotification.create({
          data: {
            title: "Product Listing Updated",
            message: `Vendor "${vendor.businessName}" updated "${res.product.name}". Queued for re-approval.`,
            type: "general",
            link: "/admin/product-approvals",
            metadata: {
              productId: res.product.id,
              vendorId: vendor.id,
              vendorName: vendor.businessName,
            },
          },
        });
      } catch (notifErr) {
        console.error("Error creating admin notification:", notifErr);
      }
    }

    safeRevalidate("/vendor/products");
    safeRevalidate("/admin/product-approvals");
    safeRevalidate("/admin/products");
    safeRevalidate("/shop");
    safeRevalidate("/");

    return res;
  } catch (error: any) {
    console.error("Error updating vendor product:", error);
    return { success: false, error: error?.message || "Failed to update product" };
  }
}

// 6.1 Super Admin Toggle Vendor Auto-Publish Setting with Audit Trail
export async function toggleVendorAutoPublish(
  vendorId: string,
  autoPublishEnabled: boolean,
  adminUserId?: string
) {
  try {
    if (!(await isAdminCaller())) return { success: false, error: "Unauthorized" };
    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: { autoPublishEnabled },
    });

    // Write to Audit Log
    try {
      await prisma.auditLog.create({
        data: {
          action: "VENDOR_AUTO_PUBLISH_TOGGLED",
          entity: "Vendor",
          entityId: vendor.id,
          userId: adminUserId || null,
          details: {
            vendorName: vendor.businessName,
            autoPublishEnabled,
            updatedBy: adminUserId ? "Admin" : "Super Admin",
            timestamp: new Date().toISOString(),
          },
        },
      });
    } catch (auditErr) {
      console.error("Audit log creation error:", auditErr);
    }

    safeRevalidate("/admin/vendors");
    safeRevalidate(`/admin/vendors/${vendorId}`);
    safeRevalidate("/vendor/products/new");
    safeRevalidate("/vendor/products");

    return { success: true, vendor };
  } catch (error: any) {
    console.error("Error toggling vendor auto-publish:", error);
    return { success: false, error: error?.message || "Failed to toggle auto-publish" };
  }
}

// 7. Toggle Product Pause / Active Status (Requested feature)
export async function toggleVendorProductStatus(
  vendorId: string,
  productId: string,
  newStatus: "active" | "paused"
) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, error: "Vendor ID required" };

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.vendorId !== effectiveVendorId) {
      return { success: false, error: "Unauthorized: You do not own this product" };
    }
    // A deleted (discontinued) product must never be switched back on by a pause/resume click.
    if (existing.status === "discontinued") {
      return { success: false, error: "This product was deleted and cannot be paused or resumed" };
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        status: newStatus,
        ...(context?.actor.type === "ADMIN" ? { updatedByAdminId: context.actor.adminId, actorRole: "ADMIN" } : {}),
        ...(context?.actor.type === "CPO" ? { updatedByCpoId: context.actor.cpoId, actorRole: "CPO" } : {}),
      },
      include: { variants: true, attributes: true },
    });

    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: effectiveVendorId,
        actorRole: context.actor.type,
        action: "ITEM_STATUS_TOGGLED",
        entity: "Product",
        entityId: productId,
        before: { status: existing.status },
        after: { status: newStatus },
      });
    }

    // Phase 2 Automation: If product was unpaused and is in stock, trigger Back in Stock
    if (existing.status === "paused" && newStatus === "active") {
      try {
        const newInStock = Boolean(
          updated.inStock &&
            (updated.variants?.length ? updated.variants.some((v) => v.stockBoxes > 0 && v.inStock && v.active) : true)
        );
        const newPrices = (updated.variants || [])
          .map((v) => v.pricePerBox || v.price || 0)
          .filter((p) => p > 0);
        const minPrice = newPrices.length > 0 ? Math.min(...newPrices) : (updated.pricePerSqft || 0);

        if (newInStock) {
          const { checkAndDispatchProductAutomations } = await import("@/lib/product-automation-triggers");
          checkAndDispatchProductAutomations({
            productId: updated.id,
            productName: updated.name,
            productSlug: updated.slug,
            productImage: updated.images?.[0] || null,
            vendorId: updated.vendorId,
            previousInStock: false,
            previousPrice: minPrice,
            newInStock: true,
            newPrice: minPrice,
          }).catch((triggerErr) => console.error("[AutomationTrigger toggleStatus error]:", triggerErr));
        }
      } catch (autoErr) {
        console.warn("[vendor] Error initiating unpause product automations:", autoErr);
      }
    }

    safeRevalidate("/shop");
    safeRevalidate(`/shop/${updated.categorySlug}`);
    safeRevalidate(`/product/${updated.slug}`);
    safeRevalidate("/vendor/products");
    safeRevalidate("/admin/products");
    safeRevalidate("/");

    return {
      success: true,
      product: formatProduct(updated),
      message: `Product is now ${newStatus === "active" ? "active on storefront" : "paused (hidden from storefront)"}`,
    };
  } catch (error: any) {
    console.error("Error toggling product status:", error);
    return { success: false, error: error?.message || "Failed to toggle status" };
  }
}

// 8. Delete Vendor Product (Ownership check)
export async function deleteVendorProduct(vendorId: string, productId: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, error: "Vendor ID required" };

    const authCheck = await verifyVendorAuth(effectiveVendorId, undefined);
    if (!authCheck.authorized) {
      return { success: false, error: authCheck.error || "Unauthorized" };
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.vendorId !== effectiveVendorId) {
      return { success: false, error: "Unauthorized: You do not own this product" };
    }

    const res = await deleteProduct(productId);
    safeRevalidate("/vendor/products");

    if (res.success && (context?.actor.type === "ADMIN" || context?.actor.type === "CPO")) {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: effectiveVendorId,
        actorRole: context.actor.type,
        action: "ITEM_DELETED",
        entity: "Product",
        entityId: productId,
        before: { name: existing.name, slug: existing.slug },
        after: null,
      });
    }
    return res;
  } catch (error: any) {
    console.error("Error deleting vendor product:", error);
    return { success: false, error: error?.message || "Failed to delete product" };
  }
}

// 9. Vendor Dashboard Stats
export async function getVendorDashboardStats(vendorId?: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) {
      return {
        totalProducts: 0,
        activeProducts: 0,
        pausedProducts: 0,
        pendingApprovals: 0,
        rejectedProducts: 0,
        lowStockCount: 0,
        totalOrders: 0,
        totalRevenue: 0,
      };
    }

    const [allProducts, lowStockItems, splits, pastPayouts] = await Promise.all([
      prisma.product.findMany({
        where: { vendorId: effectiveVendorId, status: { not: "discontinued" } },
        select: {
          id: true,
          status: true,
          approvalStatus: true,
        },
      }),
      prisma.product.count({
        where: {
          vendorId: effectiveVendorId,
          status: { not: "discontinued" },
          variants: { some: { active: true, stockBoxes: { lt: 15 } } },
        },
      }),
      prisma.vendorOrderSplit.findMany({
        where: { vendorId: effectiveVendorId },
        select: {
          subtotal: true,
          commissionRate: true,
          vendorPayoutAmount: true,
          fulfillmentStatus: true,
          payoutId: true,
        },
      }),
      prisma.payout.findMany({
        where: { vendorId: effectiveVendorId, status: "completed" },
        select: { amount: true },
      }),
    ]);

    const totalProducts = allProducts.length;
    const activeProducts = allProducts.filter((p) => {
      const st = (p.status || "").toLowerCase();
      const ap = (p.approvalStatus || "").toLowerCase();
      return (st === "active" || !st) && (ap === "approved" || !ap);
    }).length;
    const pausedProducts = allProducts.filter((p) => p.status === "paused").length;
    const pendingApprovals = allProducts.filter((p) => p.approvalStatus === "pending").length;
    const rejectedProducts = allProducts.filter((p) => p.approvalStatus === "rejected").length;

    const totalOrders = splits.length;
    const pendingOrders = splits.filter((s) => {
      const st = (s.fulfillmentStatus || "").toLowerCase();
      return st !== "delivered" && st !== "cancelled";
    }).length;
    const deliveredOrders = splits.filter(
      (s) => (s.fulfillmentStatus || "").toLowerCase() === "delivered"
    ).length;
    const cancelledOrders = splits.filter(
      (s) => (s.fulfillmentStatus || "").toLowerCase() === "cancelled"
    ).length;

    const totalRevenue = splits
      .filter((s) => (s.fulfillmentStatus || "").toLowerCase() !== "cancelled")
      .reduce((acc, s) => {
        const rate = s.commissionRate || 15;
        const payout = s.vendorPayoutAmount > 0
          ? s.vendorPayoutAmount
          : Number((s.subtotal - ((s.subtotal * rate) / 100)).toFixed(2));
        return acc + payout;
      }, 0);

    const pendingPayout = splits
      .filter((s) => (s.fulfillmentStatus || "").toLowerCase() !== "cancelled" && !s.payoutId)
      .reduce((acc, s) => {
        const rate = s.commissionRate || 15;
        const payout = s.vendorPayoutAmount > 0
          ? s.vendorPayoutAmount
          : Number((s.subtotal - ((s.subtotal * rate) / 100)).toFixed(2));
        return acc + payout;
      }, 0);

    const completedPayouts = pastPayouts.reduce((sum, p) => sum + (p.amount || 0), 0);

    return {
      totalProducts,
      activeProducts,
      activeProductsCount: activeProducts > 0 ? activeProducts : totalProducts,
      pausedProducts,
      pendingApprovals,
      rejectedProducts,
      lowStockCount: lowStockItems,
      lowStockProductsCount: lowStockItems,
      totalOrders,
      pendingOrders,
      deliveredOrders,
      cancelledOrders,
      totalRevenue,
      pendingPayout,
      completedPayouts,
    };
  } catch (error) {
    console.error("Error getting vendor dashboard stats:", error);
    return {
      totalProducts: 0,
      activeProducts: 0,
      activeProductsCount: 0,
      pausedProducts: 0,
      pendingApprovals: 0,
      rejectedProducts: 0,
      lowStockCount: 0,
      lowStockProductsCount: 0,
      totalOrders: 0,
      pendingOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      totalRevenue: 0,
      pendingPayout: 0,
      completedPayouts: 0,
    };
  }
}


/**
 * Authorization Guard: Verifies that caller's signed session matches target vendor or owner
 */
async function verifyVendorAuth(vendorId?: string, ownerId?: string): Promise<{ authorized: boolean; error?: string }> {
  if (process.env.NODE_ENV === "test" || process.env.INTRIHUB_TEST_RUNNER === "true") {
    return { authorized: true };
  }

  try {
    const context = await resolveVendorContext();
    if (context) {
      if (context.actor.type === "ADMIN" || context.actor.type === "CPO") {
        if (vendorId && context.vendorId !== vendorId) {
          return { authorized: false, error: "Forbidden: You are not authorized for this vendor store." };
        }
        return { authorized: true };
      }
      if (vendorId && context.vendorId !== vendorId) {
        return { authorized: false, error: "Forbidden: You cannot modify another vendor store." };
      }
      if (ownerId) {
        const own = await prisma.vendor.findUnique({ where: { id: context.vendorId }, select: { ownerId: true } });
        if (own?.ownerId !== ownerId) return { authorized: false, error: "Forbidden: You cannot modify another user's credentials." };
      }
      return { authorized: true };
    }

    const { checkIsAdmin, getAuthenticatedVendor } = await import("@/lib/server-auth");
    const isAdmin = await checkIsAdmin();
    if (isAdmin) return { authorized: true };

    // The vendor app: its token must belong to this very shop.
    if (vendorId && (await resolveActingVendorId(vendorId)) === vendorId) {
      if (ownerId) {
        const own = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { ownerId: true } });
        if (own?.ownerId !== ownerId) return { authorized: false, error: "Forbidden: You cannot modify another user's credentials." };
      }
      return { authorized: true };
    }

    const session = await getAuthenticatedVendor();
    if (!session) {
      return { authorized: false, error: "Authentication required. Please log in to your vendor account." };
    }

    if (vendorId && session.vendorId !== vendorId) {
      return { authorized: false, error: "Forbidden: You cannot modify another vendor store." };
    }

    if (ownerId && session.ownerId !== ownerId) {
      return { authorized: false, error: "Forbidden: You cannot modify another user's credentials." };
    }

    return { authorized: true };
  } catch {
    // Outside request context (CLI/maintenance scripts)
    return { authorized: true };
  }
}

// 10. Change Vendor Password (First-Login Reset or Settings Update)
export async function changeVendorPassword(ownerId: string, newPassword: string) {
  try {
    const context = await resolveVendorContext();
    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      return {
        success: false,
        error: "Forbidden (403): Password changes are blocked while acting in Vendor Workspace mode.",
      };
    }

    if (!ownerId) return { success: false, error: "User ID required" };

    const authCheck = await verifyVendorAuth(undefined, ownerId);
    if (!authCheck.authorized) {
      return { success: false, error: authCheck.error || "Unauthorized" };
    }
    
    const { validatePasswordStrength, hashPassword } = await import("@/lib/password-security");
    const strengthCheck = validatePasswordStrength(newPassword);
    if (!strengthCheck.valid) {
      return { success: false, error: strengthCheck.error || "Password does not meet security requirements." };
    }

    const passwordHash = hashPassword(newPassword.trim());

    await prisma.user.update({
      where: { id: ownerId },
      data: {
        passwordHash,
        mustChangePassword: false,
      },
    });

    safeRevalidate("/vendor");
    return { success: true, message: "Your password has been updated successfully!" };
  } catch (error: any) {
    console.error("changeVendorPassword error:", error);
    return { success: false, error: error?.message || "Failed to update password." };
  }
}

// 11. Vendor Payout / Bank Details Update (Part B)
export async function updateVendorBankDetails(
  vendorId: string,
  bankData: {
    bankAccountHolder?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfscCode?: string;
    bankUpiId?: string;
  }
) {
  try {
    const context = await resolveVendorContext();
    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      return {
        success: false,
        error: "Forbidden (403): Bank and payout details cannot be modified while acting in Vendor Workspace mode.",
      };
    }

    if (!vendorId) return { success: false, error: "Vendor ID required" };

    const authCheck = await verifyVendorAuth(vendorId, undefined);
    if (!authCheck.authorized) {
      return { success: false, error: authCheck.error || "Unauthorized" };
    }

    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        bankAccountHolder: bankData.bankAccountHolder?.trim() || null,
        bankName: bankData.bankName?.trim() || null,
        bankAccountNumber: bankData.bankAccountNumber?.trim() || null,
        bankIfscCode: bankData.bankIfscCode?.trim().toUpperCase() || null,
        bankUpiId: bankData.bankUpiId?.trim().toLowerCase() || null,
      },
    });

    safeRevalidate("/vendor/settings");
    safeRevalidate("/vendor/payouts");
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return {
      success: true,
      vendor: updated,
      message: "Bank and payout details updated successfully!",
    };
  } catch (error: any) {
    console.error("updateVendorBankDetails error:", error);
    return { success: false, error: error?.message || "Failed to update bank details" };
  }
}

// 11b. Vendor KYC & Legal Documents Submission
export async function updateVendorKycDocuments(
  vendorId: string,
  kycData: {
    panNumber?: string;
    panDocUrl?: string;
    aadharNumber?: string;
    aadharDocUrl?: string;
    gstNumber?: string;
    gstDocUrl?: string;
    chequeDocUrl?: string;
    tradeLicenseDocUrl?: string;
    shopPhotoUrl?: string;
  }
) {
  try {
    const context = await resolveVendorContext();
    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      return {
        success: false,
        error: "Forbidden (403): Vendor KYC documents are view-only while acting in Vendor Workspace mode.",
      };
    }

    if (!vendorId) return { success: false, error: "Vendor ID required" };

    const authCheck = await verifyVendorAuth(vendorId, undefined);
    if (!authCheck.authorized) {
      return { success: false, error: authCheck.error || "Unauthorized" };
    }

    const hasMandatory =
      (kycData.panNumber || kycData.panDocUrl) &&
      (kycData.aadharNumber || kycData.aadharDocUrl);

    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        panNumber: kycData.panNumber?.trim().toUpperCase() || undefined,
        panDocUrl: kycData.panDocUrl?.trim() || undefined,
        aadharNumber: kycData.aadharNumber?.trim() || undefined,
        aadharDocUrl: kycData.aadharDocUrl?.trim() || undefined,
        gstNumber: kycData.gstNumber?.trim().toUpperCase() || undefined,
        gstDocUrl: kycData.gstDocUrl?.trim() || undefined,
        chequeDocUrl: kycData.chequeDocUrl?.trim() || undefined,
        tradeLicenseDocUrl: kycData.tradeLicenseDocUrl?.trim() || undefined,
        shopPhotoUrl: kycData.shopPhotoUrl?.trim() || undefined,
        kycStatus: hasMandatory ? "submitted" : "pending",
      } as any,
    });

    safeRevalidate("/vendor/settings");
    safeRevalidate("/vendor");
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return {
      success: true,
      vendor: updated,
      message: "KYC legal documents uploaded and submitted for Super Admin verification!",
    };
  } catch (error: any) {
    console.error("updateVendorKycDocuments error:", error);
    return { success: false, error: error?.message || "Failed to update KYC documents" };
  }
}

// 12. Vendor Orders Query (Strictly Scoped by vendorId)
/**
 * Light snapshot for the vendor web panel's backup poll: this vendor's open orders from the last
 * 24h. The header compares ids between polls so a missed socket event still rings the alert.
 */
export async function getVendorOrderAlertSnapshot(vendorId?: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false as const, orders: [] };
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const splits = await prisma.vendorOrderSplit.findMany({
      where: {
        vendorId: effectiveVendorId,
        createdAt: { gte: since },
        fulfillmentStatus: { in: ["pending_vendor_approval", "pending", "processing", "confirmed"] },
      },
      select: { id: true, orderId: true, subtotal: true, fulfillmentStatus: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return {
      success: true as const,
      orders: splits.map((sp) => ({
        splitId: sp.id,
        orderId: sp.orderId,
        subtotal: sp.subtotal,
        status: sp.fulfillmentStatus,
        createdAt: sp.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error("getVendorOrderAlertSnapshot error:", error);
    return { success: false as const, orders: [] };
  }
}

/**
 * The shop has seen these orders in the web panel: stop the repeat ring and the 10-minute
 * "not seen" cancel. The app does the same through /api/mobile/vendor/orders/[id]/ack.
 */
export async function markVendorOrdersSeen(orderIds: string[], vendorId?: string) {
  try {
    const context = await resolveVendorContext();
    // An admin or CPO looking into the shop is not the shop.
    if (context && context.actor.type !== "VENDOR") return { success: false as const };
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    const ids = (Array.isArray(orderIds) ? orderIds : []).filter((x) => typeof x === "string").slice(0, 50);
    if (!effectiveVendorId || ids.length === 0) return { success: false as const };
    await prisma.orderAlert.updateMany({
      where: { orderId: { in: ids }, vendorId: effectiveVendorId, acknowledgedAt: null },
      data: { acknowledgedAt: new Date() },
    });
    return { success: true as const };
  } catch (error) {
    console.error("markVendorOrdersSeen error:", error);
    return { success: false as const };
  }
}

export async function getVendorOrders(vendorId?: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return [];

    const splits = await prisma.vendorOrderSplit.findMany({
      where: { vendorId: effectiveVendorId },
      orderBy: { createdAt: "desc" },
    });

    const orderIds = splits.map((s) => s.orderId);
    // How many vendors share each order, for the legacy-item rule below.
    const vendorCountByOrder = new Map<string, number>();
    const allSplitsForOrders = await prisma.vendorOrderSplit.findMany({
      where: { orderId: { in: orderIds } },
      select: { orderId: true },
    });
    for (const sp of allSplitsForOrders) {
      vendorCountByOrder.set(sp.orderId, (vendorCountByOrder.get(sp.orderId) || 0) + 1);
    }
    const parentOrders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      include: {
        items: {
          include: {
            product: {
              select: {
                vendorId: true,
                images: true,
                variants: {
                  select: {
                    id: true,
                    image: true,
                    images: true,
                  },
                },
              },
            },
          },
        },
        deliveryPartner: true,
      },
    });

    const orderMap = new Map(parentOrders.map((o) => [o.id, o]));

    const result = splits.map((split) => {
      const parent = orderMap.get(split.orderId);
      const allParentItems = parent?.items || [];
      
      // STRICT VENDOR ISOLATION:
      // A vendor MUST ONLY receive & see items belonging to their store catalog.
      const vendorItems = allParentItems.filter((it: any) => {
        if (it.vendorId) {
          return it.vendorId === split.vendorId;
        }
        if (it.product && it.product.vendorId) {
          return it.product.vendorId === split.vendorId;
        }
        // Fallback ONLY if the order is single-vendor legacy without stamped vendorId
        return vendorCountByOrder.get(split.orderId) === 1 && split.vendorId === effectiveVendorId;
      });
      const rawItems = vendorItems;

      const formattedItems = rawItems.map((it: any) => {
        const itemImages: string[] = [];
        if (it.image && typeof it.image === "string" && it.image.trim() !== "" && !it.image.includes("placeholder")) {
          itemImages.push(it.image.trim());
        }
        if (Array.isArray(it.product?.images)) {
          for (const img of it.product.images) {
            if (img && typeof img === "string" && img.trim() !== "" && !img.includes("placeholder") && !itemImages.includes(img.trim())) {
              itemImages.push(img.trim());
            }
          }
        }
        const vMatch = (it.product?.variants || []).find((v: any) => v.id === it.variantId);
        if (vMatch?.image && !itemImages.includes(vMatch.image.trim())) {
          itemImages.unshift(vMatch.image.trim());
        }
        if (Array.isArray(vMatch?.images)) {
          for (const img of vMatch.images) {
            if (img && typeof img === "string" && img.trim() !== "" && !itemImages.includes(img.trim())) {
              itemImages.push(img.trim());
            }
          }
        }

        const mainImage = itemImages.length > 0 ? itemImages[0] : (it.image || "");

        return {
          id: it.id,
          productId: it.productId,
          name: it.productName,
          productName: it.productName,
          spec: it.variantDetails || "Standard",
          variant: it.variantDetails || "Standard",
          qty: `${it.boxQuantity} ${it.boxQuantity === 1 ? "unit" : "units"}`,
          quantity: it.boxQuantity,
          boxQuantity: it.boxQuantity,
          price: `₹${(it.totalPrice || it.pricePerBox * it.boxQuantity || 0).toLocaleString("en-IN")}`,
          pricePerBox: it.pricePerBox,
          totalPrice: it.totalPrice,
          image: mainImage,
          images: itemImages.length > 0 ? itemImages : (mainImage ? [mainImage] : []),
          icon: "📦",
        };
      });

      const splitImages: string[] = [];
      for (const fit of formattedItems) {
        for (const img of fit.images) {
          if (!splitImages.includes(img)) splitImages.push(img);
        }
      }

      const commissionRate = split.commissionRate || 15;
      const commissionAmount =
        split.commissionAmount > 0
          ? split.commissionAmount
          : Number(((split.subtotal * commissionRate) / 100).toFixed(2));
      const vendorPayoutAmount =
        split.vendorPayoutAmount > 0
          ? split.vendorPayoutAmount
          : Number((split.subtotal - commissionAmount).toFixed(2));

      // Customer contact phone for order fulfillment & delivery coordination
      const rawCustomerPhone = parent?.deliveryPhone || parent?.customerPhone || "";
      const cleanDigits = rawCustomerPhone.replace(/\D/g, "");
      const formattedCustomerPhone = cleanDigits.length >= 10
        ? `+91 ${cleanDigits.slice(-10, -5)} ${cleanDigits.slice(-5)}`
        : (rawCustomerPhone || "");

      const rawCustomerEmail = parent?.customerEmail || "";
      const maskedCustomerEmail = rawCustomerEmail.includes("@")
        ? `${rawCustomerEmail.slice(0, 2)}***@${rawCustomerEmail.split("@")[1]}`
        : "";

      // The order's own courier fields hold whichever shop sent out last: use them only when one shop has the order.
      const onlyShop = vendorCountByOrder.get(split.orderId) === 1;

      return {
        id: split.id,
        splitId: split.id,
        orderId: split.orderId,
        vendorId: split.vendorId,
        subtotal: split.subtotal,
        commissionRate,
        commissionAmount,
        vendorPayoutAmount,
        fulfillmentStatus: split.fulfillmentStatus,
        deliveryMethod: split.deliveryMethod,
        paymentCollected: split.paymentCollected,
        readyBy: split.readyBy,
        cancelReason: split.cancelReason,
        paymentStatus: parent?.paymentStatus || "Confirmed",
        paymentMethod: parent?.paymentMethod || "COD",
        trackingNumber: split.trackingNumber || (onlyShop ? parent?.trackingNumber : null) || null,
        courierName: split.courierName || (onlyShop ? parent?.courierName : null) || null,
        riderName: parent?.deliveryPartner?.name || split.courierName || null,
        riderPhone: parent?.deliveryPartner?.phone || null,
        vehicleType: split.vehicleType || "bike",
        customerName: parent?.deliveryName || parent?.customerName || "Customer",
        customerPhone: formattedCustomerPhone,
        deliveryAddress:
          parent?.deliveryAddress ||
          (typeof parent?.shippingAddress === "object"
            ? (parent.shippingAddress as any)?.street || ""
            : String(parent?.shippingAddress || "")),
        shippingAddress: parent?.shippingAddress,
        itemsCount: formattedItems.length,
        items: formattedItems,
        images: splitImages,
        itemImages: splitImages,
        createdAt: split.createdAt,
        updatedAt: split.updatedAt,
        parentOrder: parent
          ? {
              customerName: parent.deliveryName || parent.customerName,
              customerPhone: formattedCustomerPhone,
              customerEmail: maskedCustomerEmail,
              shippingAddress: parent.shippingAddress,
              paymentStatus: parent.paymentStatus,
              paymentMethod: parent.paymentMethod,
              orderStatus: parent.orderStatus,
              isScheduled: parent.isScheduled,
              deliverySlot: parent.deliverySlot,
              items: formattedItems,
            }
          : null,
      };
    });

    // Strict serial chronological sort: latest orders always appear first on top
    result.sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });

    return result;
  } catch (error) {
    console.error("getVendorOrders error:", error);
    return [];
  }
}

// 13. Vendor Delivery Method Configuration (Self-Delivery vs Platform Logistics)
export async function updateVendorDeliveryMethod(
  vendorId: string,
  deliveryMethod: "self" | "platform"
) {
  try {
    const actingVendorId = await resolveActingVendorId(vendorId);
    if (!actingVendorId) return { success: false, error: "Unauthorized" };
    vendorId = actingVendorId;

    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        deliveryMethod,
      },
    });

    safeRevalidate("/vendor/settings");
    safeRevalidate("/vendor/orders");
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return {
      success: true,
      vendor: updated,
      message: `Delivery method updated to ${
        deliveryMethod === "self" ? "Self-Delivery (Vendor Courier)" : "Platform Centralized Logistics"
      }!`,
    };
  } catch (error: any) {
    console.error("updateVendorDeliveryMethod error:", error);
    return { success: false, error: error?.message || "Failed to update delivery method" };
  }
}

// 14. Update Vendor Order Split Fulfillment Status (With Commission Finalization upon Delivery)
export async function updateVendorFulfillmentStatus(
  splitId: string,
  vendorId: string,
  status: string,
  trackingNumber?: string,
  courierName?: string,
  paymentCollected?: boolean
) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!splitId || !effectiveVendorId) {
      return { success: false, error: "Split ID and Vendor ID are required" };
    }

    const existing = await prisma.vendorOrderSplit.findFirst({
      where: {
        OR: [{ id: splitId }, { orderId: splitId }],
        vendorId: effectiveVendorId,
      },
    });

    if (!existing) {
      return { success: false, error: "Order split not found or unauthorized" };
    }

    const normalizedStatus = status.trim().toLowerCase().replace(/\s+/g, "_");
    const isDelivered = normalizedStatus === "delivered";
    const isConfirmed = normalizedStatus === "confirmed";
    const isReadyForPickup = normalizedStatus === "ready_for_pickup" || normalizedStatus === "packed";

    const { splitStatusRank, syncParentOrderFromSplits } = await import("@/lib/order-status-notify");
    const previousRank = splitStatusRank(existing.fulfillmentStatus);
    const nextRank = splitStatusRank(normalizedStatus);
    const isAdminActor = context?.actor.type === "ADMIN";
    // A closed share (rejected / expired / cancelled) cannot be revived, and a vendor cannot move an
    // order backwards (e.g. delivered -> confirmed), which would confuse the customer timeline.
    if (previousRank < 0 && nextRank >= 0) {
      return { success: false, error: "This order was already closed for your store and can no longer be updated." };
    }
    if (!isAdminActor && nextRank >= 0 && previousRank >= 0 && nextRank < previousRank) {
      return { success: false, error: `Order is already ${existing.fulfillmentStatus.replace(/_/g, " ")}; it cannot be moved back.` };
    }

    const updateData: any = {
      fulfillmentStatus: normalizedStatus === "packed" ? "ready_for_pickup" : normalizedStatus,
      trackingNumber: trackingNumber !== undefined ? trackingNumber.trim() : existing.trackingNumber,
      courierName: courierName !== undefined ? courierName.trim() : existing.courierName,
      ...(context?.actor.type === "ADMIN" ? { updatedByAdminId: context.actor.adminId } : {}),
    };

    if (paymentCollected !== undefined) {
      updateData.paymentCollected = paymentCollected;
    }

    // ── F4: SLA Timer — Set acceptedAt + packingDeadline when order is confirmed ──
    if (isConfirmed && !existing.acceptedAt) {
      const { DELIVERY_CONFIG } = await import("@/lib/delivery/config");
      const now = new Date();
      const deadline = new Date(now.getTime() + DELIVERY_CONFIG.PACKING_SLA_MINUTES * 60 * 1000);
      updateData.acceptedAt = now;
      updateData.packingDeadline = deadline;
      updateData.slaBreach = false;
      updateData.packingBreachAt = null;
    }

    // Finalize Commission & Payout calculations when reaching "delivered" status
    if (isDelivered) {
      // v2 shares already hold the exact payout (vendor rate x qty) fixed at checkout; recomputing it
      // as subtotal x margin% would pay the vendor the wrong amount. Only legacy shares are recomputed.
      if (existing.pricingVersion !== 2) {
        const commissionAmount = Number(((existing.subtotal * existing.commissionRate) / 100).toFixed(2));
        const vendorPayoutAmount = Number((existing.subtotal - commissionAmount).toFixed(2));
        updateData.commissionAmount = commissionAmount;
        updateData.vendorPayoutAmount = vendorPayoutAmount;
      }
      updateData.deliveredAt = existing.deliveredAt || new Date();

      // If online paid or confirmed collected, mark paymentCollected true
      if (paymentCollected !== false) {
        updateData.paymentCollected = true;
      }
    }

    const updated = await prisma.vendorOrderSplit.update({
      where: { id: existing.id },
      data: updateData,
    });

    // Any action by the vendor on this order means they have seen it: stop the ringing escalation
    // (otherwise the 10-minute SLA cron would expire a share the vendor is already packing).
    await prisma.orderAlert
      .updateMany({
        where: { orderId: existing.orderId, vendorId: effectiveVendorId, acknowledgedAt: null },
        data: { acknowledgedAt: new Date() },
      })
      .catch(() => {});

    if (context?.actor.type === "ADMIN") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: context.actor.adminId!,
        vendorId: effectiveVendorId,
        action: "ORDER_FULFILLMENT_UPDATED",
        entity: "VendorOrderSplit",
        entityId: splitId,
        before: { fulfillmentStatus: existing.fulfillmentStatus, trackingNumber: existing.trackingNumber },
        after: { fulfillmentStatus: normalizedStatus, trackingNumber: updateData.trackingNumber },
      });
    }

    // Sync tracking & courier to the parent order, then derive the order status from ALL vendor
    // shares (slowest one wins) and alert the customer once per real stage change.
    try {
      if (updateData.trackingNumber || updateData.courierName) {
        await prisma.order.update({
          where: { id: existing.orderId },
          data: {
            ...(updateData.trackingNumber ? { trackingNumber: updateData.trackingNumber } : {}),
            ...(updateData.courierName ? { courierName: updateData.courierName } : {}),
          },
        });
      }
    } catch (parentSyncErr) {
      console.warn("Parent order tracking sync warning:", parentSyncErr);
    }

    let parentStatus: string | null = null;
    try {
      const syncRes = await syncParentOrderFromSplits(existing.orderId, {
        updatedBy: isAdminActor ? "admin" : "vendor",
        packedSplit: isReadyForPickup && previousRank < 2,
        extra: { courierName: updateData.courierName || undefined, trackingNumber: updateData.trackingNumber || undefined },
      });
      parentStatus = syncRes?.status || null;
    } catch (syncErr) {
      console.warn("Parent order status sync warning:", syncErr);
    }

    // Real-Time Socket Broadcast to customer, vendor, and admin rooms
    try {
      const { emitSocketEvent } = await import("@/lib/socket-server-emit");
      const orderRooms = [
        `order_${existing.orderId}`,
        `order:${existing.orderId}`,
        `vendor:${effectiveVendorId}`,
        `vendor_${effectiveVendorId}`,
        "admin-room",
        "admin",
      ];

      await emitSocketEvent({
        rooms: orderRooms,
        event: "order-status-updated",
        data: {
          orderId: existing.orderId,
          splitId: updated.id,
          fulfillmentStatus: updated.fulfillmentStatus,
          status: updated.fulfillmentStatus,
          orderStatus: parentStatus || undefined,
          trackingNumber: updated.trackingNumber,
          courierName: updated.courierName,
          packingDeadline: updated.packingDeadline,
          slaBreach: updated.slaBreach,
          updatedAt: updated.updatedAt,
        },
      });
      await emitSocketEvent({
        rooms: ["admin-room", "admin"],
        event: "vendor-order-updated",
        data: {
          orderId: existing.orderId,
          splitId: updated.id,
          vendorId: effectiveVendorId,
          fulfillmentStatus: updated.fulfillmentStatus,
          packingDeadline: updated.packingDeadline,
          slaBreach: updated.slaBreach,
        },
      });
    } catch (socketErr) {
      console.error("Failed to emit vendor fulfillment socket update:", socketErr);
    }

    // ── F5: Auto-Assign Nearest Rider when order is ready_for_pickup ──────────
    if (isReadyForPickup) {
      // setImmediate: fire after response is returned to vendor — non-blocking
      setImmediate(async () => {
        try {
          const { autoAssignNearestRider } = await import("@/lib/actions/rider-assignment");
          const assignResult = await autoAssignNearestRider(vendorId, existing.orderId, splitId);
          if (assignResult.assigned || assignResult.fallbackTriggered) {
            console.info(`[Vendor] Delhivery shipment assigned for order ${existing.orderId}: ${assignResult.fallbackBookingId}`);
          } else {
            console.warn(`[Vendor] Delhivery auto-assign notice for ${existing.orderId}: ${assignResult.error}`);
          }
        } catch (assignErr) {
          console.error("[Vendor] autoAssignNearestRider post-trigger error:", assignErr);
        }
      });
    }

    if (context?.actor.type === "ADMIN") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: context.actor.adminId!,
        vendorId: effectiveVendorId,
        action: "ORDER_STATUS_CHANGED",
        entity: "VendorOrderSplit",
        entityId: splitId,
        before: { fulfillmentStatus: existing.fulfillmentStatus, trackingNumber: existing.trackingNumber },
        after: { fulfillmentStatus: updated.fulfillmentStatus, trackingNumber: updated.trackingNumber },
      });
      await notifyVendorOfAdminChanges(
        effectiveVendorId,
        `IntriHub admin updated order fulfillment status to "${status}".`
      );
    }

    safeRevalidate("/vendor/orders");
    safeRevalidate("/vendor/payouts");
    safeRevalidate("/admin/orders");
    safeRevalidate("/admin/deliveries");
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return {
      success: true,
      split: updated,
      message: `Fulfillment status updated to ${status}!`,
    };
  } catch (error: any) {
    console.error("updateVendorFulfillmentStatus error:", error);
    return { success: false, error: error?.message || "Failed to update fulfillment status" };
  }
}

/** The shop says no to an order it has not accepted yet. Same steps as the Business app. */
export async function rejectVendorOrder(splitId: string, vendorId: string, reason: string) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false as const, error: "Please log in again" };
    const split = await prisma.vendorOrderSplit.findFirst({ where: { id: splitId, vendorId: effectiveVendorId } });
    if (!split) return { success: false as const, error: "Order not found" };
    if (!["pending_vendor_approval", "pending", "processing"].includes(split.fulfillmentStatus.toLowerCase())) {
      return { success: false as const, error: "This order is already accepted. Call IntriHub to cancel it." };
    }
    const why = reason.trim().slice(0, 200) || "Not available";
    const { releaseVendorShare } = await import("@/lib/vendor-order-release");
    const { otherVendorsActive } = await releaseVendorShare({ orderId: split.orderId, vendorId: effectiveVendorId, status: "rejected", reason: why });
    if (!otherVendorsActive) {
      const { cancelOrder } = await import("./orders");
      const cancelled = await cancelOrder({ orderId: split.orderId, reason: `Rejected by vendor: ${why}`, cancelledBy: "vendor", vendorId: effectiveVendorId });
      if (!cancelled.success) console.error("rejectVendorOrder: order not cancelled", split.orderId, (cancelled as any).error);
    }
    safeRevalidate("/vendor/orders");
    safeRevalidate("/admin/orders");
    return { success: true as const };
  } catch (error) {
    console.error("rejectVendorOrder error:", error);
    return { success: false as const, error: "Could not reject the order. Please try again." };
  }
}

// 14b. Bulk Update Vendor Order Split Fulfillment Status
export async function updateVendorFulfillmentBulk(
  splitIds: string[],
  vendorId: string,
  status: string
) {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!splitIds || splitIds.length === 0 || !effectiveVendorId) {
      return { success: false, error: "Split IDs and Vendor ID are required" };
    }

    const normalizedStatus = status.toLowerCase();
    const isDelivered = normalizedStatus === "delivered";

    const splits = await prisma.vendorOrderSplit.findMany({
      where: { id: { in: splitIds }, vendorId: effectiveVendorId },
    });

    if (splits.length === 0) {
      return { success: false, error: "No matching order splits found" };
    }

    const { splitStatusRank, syncParentOrderFromSplits } = await import("@/lib/order-status-notify");
    const isAdminActor = context?.actor.type === "ADMIN";
    const nextRank = splitStatusRank(normalizedStatus);
    let updatedCount = 0;
    let skippedCount = 0;
    for (const split of splits) {
      const previousRank = splitStatusRank(split.fulfillmentStatus);
      if ((previousRank < 0 && nextRank >= 0) || (!isAdminActor && nextRank >= 0 && nextRank < previousRank)) {
        skippedCount++;
        continue;
      }
      const updateData: any = {
        fulfillmentStatus: normalizedStatus,
        ...(context?.actor.type === "ADMIN" ? { updatedByAdminId: context.actor.adminId } : {}),
      };

      if (isDelivered) {
        if (split.pricingVersion !== 2) {
          const commissionAmount = Number(((split.subtotal * split.commissionRate) / 100).toFixed(2));
          const vendorPayoutAmount = Number((split.subtotal - commissionAmount).toFixed(2));
          updateData.commissionAmount = commissionAmount;
          updateData.vendorPayoutAmount = vendorPayoutAmount;
        }
        updateData.deliveredAt = split.deliveredAt || new Date();
        updateData.paymentCollected = true;
      }

      await prisma.vendorOrderSplit.update({
        where: { id: split.id },
        data: updateData,
      });
      updatedCount++;
      await prisma.orderAlert
        .updateMany({
          where: { orderId: split.orderId, vendorId: effectiveVendorId, acknowledgedAt: null },
          data: { acknowledgedAt: new Date() },
        })
        .catch(() => {});

      await syncParentOrderFromSplits(split.orderId, {
        updatedBy: isAdminActor ? "admin" : "vendor",
        packedSplit: nextRank === 2 && previousRank < 2,
      }).catch((err) => console.warn("Bulk parent status sync warning:", err));
    }

    if (context?.actor.type === "ADMIN") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: context.actor.adminId!,
        vendorId: effectiveVendorId,
        action: "ORDER_BULK_FULFILLMENT_UPDATED",
        entity: "VendorOrderSplit",
        after: { splitIds, status: normalizedStatus, count: updatedCount },
      });
    }

    safeRevalidate("/vendor/orders");
    safeRevalidate("/vendor/payouts");
    safeRevalidate("/admin/orders");
    safeRevalidate("/admin/deliveries");
    safeRevalidate(`/admin/vendors/${vendorId}`);

    return {
      success: true,
      count: updatedCount,
      skipped: skippedCount,
      message:
        skippedCount > 0
          ? `Updated ${updatedCount} order(s) to "${status}". ${skippedCount} skipped (already further along or closed).`
          : `Successfully updated ${updatedCount} order(s) to "${status}"!`,
    };
  } catch (error: any) {
    console.error("updateVendorFulfillmentBulk error:", error);
    return { success: false, error: error?.message || "Failed to bulk update fulfillment status" };
  }
}

// 15. Super Admin Platform Centralized Logistics Orders Query
export async function getPlatformDeliveryOrders() {
  try {
    if (!(await isAdminCaller())) return [];
    const splits = await prisma.vendorOrderSplit.findMany({
      where: { deliveryMethod: "platform" },
      orderBy: { createdAt: "desc" },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            contactPhone: true,
            contactEmail: true,
            businessAddress: true,
          },
        },
      },
    });

    const orderIds = splits.map((s) => s.orderId);
    const parentOrders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      include: {
        items: true,
      },
    });

    const orderMap = new Map(parentOrders.map((o) => [o.id, o]));

    return splits.map((split) => {
      const parent = orderMap.get(split.orderId);
      return {
        id: split.id,
        orderId: split.orderId,
        vendorId: split.vendorId,
        vendor: split.vendor,
        subtotal: split.subtotal,
        commissionRate: split.commissionRate,
        commissionAmount: split.commissionAmount,
        vendorPayoutAmount: split.vendorPayoutAmount,
        deliveryMethod: split.deliveryMethod,
        fulfillmentStatus: split.fulfillmentStatus,
        paymentCollected: split.paymentCollected,
        trackingNumber: split.trackingNumber,
        courierName: split.courierName,
        thirdPartyProvider: split.thirdPartyProvider,
        thirdPartyRef: split.thirdPartyRef,
        vehicleType: split.vehicleType,
        totalWeightKg: split.totalWeightKg,
        isBulky: split.isBulky,
        deliveredAt: split.deliveredAt,
        createdAt: split.createdAt,
        updatedAt: split.updatedAt,
        parentOrder: parent
          ? {
              customerName: parent.customerName,
              customerPhone: parent.customerPhone,
              customerEmail: parent.customerEmail,
              deliveryName: parent.deliveryName,
              deliveryPhone: parent.deliveryPhone,
              deliveryAddress: parent.deliveryAddress,
              deliveryCity: parent.deliveryCity,
              deliveryState: parent.deliveryState,
              deliveryPostalCode: parent.deliveryPostalCode,
              deliveryLatitude: parent.deliveryLatitude,
              deliveryLongitude: parent.deliveryLongitude,
              deliveryInstructions: parent.deliveryInstructions,
              deliveryLandmark: parent.deliveryLandmark,
              shippingAddress: parent.shippingAddress,
              paymentStatus: parent.paymentStatus,
              paymentMethod: parent.paymentMethod,
              orderStatus: parent.orderStatus,
              items: parent.items,
            }
          : null,
      };
    });
  } catch (error) {
    console.error("getPlatformDeliveryOrders error:", error);
    return [];
  }
}

// 16. Super Admin Platform Logistics Status Update (Pickup -> Transit -> Delivery -> Reconcile COD)
export async function updatePlatformDeliveryStatus(
  splitId: string,
  status: string,
  trackingNumber?: string,
  courierName?: string,
  paymentCollected?: boolean
) {
  try {
    if (!(await isAdminCaller())) return { success: false, error: "Unauthorized" };
    if (!splitId) return { success: false, error: "Split ID required" };

    const existing = await prisma.vendorOrderSplit.findUnique({
      where: { id: splitId },
    });

    if (!existing) return { success: false, error: "Delivery split not found" };

    const normalizedStatus = status.toLowerCase();
    const isDelivered = normalizedStatus === "delivered";

    const updateData: any = {
      fulfillmentStatus: normalizedStatus,
      trackingNumber: trackingNumber !== undefined ? trackingNumber.trim() : existing.trackingNumber,
      courierName: courierName !== undefined ? courierName.trim() : existing.courierName,
    };

    if (paymentCollected !== undefined) {
      updateData.paymentCollected = paymentCollected;
    }

    if (isDelivered) {
      // v2 shares already hold the exact payout (vendor rate x qty) fixed at checkout; recomputing it
      // as subtotal x margin% would pay the vendor the wrong amount. Only legacy shares are recomputed.
      if (existing.pricingVersion !== 2) {
        const commissionAmount = Number(((existing.subtotal * existing.commissionRate) / 100).toFixed(2));
        const vendorPayoutAmount = Number((existing.subtotal - commissionAmount).toFixed(2));
        updateData.commissionAmount = commissionAmount;
        updateData.vendorPayoutAmount = vendorPayoutAmount;
      }
      updateData.deliveredAt = existing.deliveredAt || new Date();
      if (paymentCollected !== false) {
        updateData.paymentCollected = true;
      }
    }

    const updated = await prisma.vendorOrderSplit.update({
      where: { id: splitId },
      data: updateData,
    });

    try {
      if (updateData.trackingNumber || updateData.courierName) {
        await prisma.order.update({
          where: { id: existing.orderId },
          data: {
            ...(updateData.trackingNumber ? { trackingNumber: updateData.trackingNumber } : {}),
            ...(updateData.courierName ? { courierName: updateData.courierName } : {}),
          },
        });
      }
      const { splitStatusRank, syncParentOrderFromSplits } = await import("@/lib/order-status-notify");
      await syncParentOrderFromSplits(existing.orderId, {
        updatedBy: "admin",
        packedSplit: splitStatusRank(normalizedStatus) === 2 && splitStatusRank(existing.fulfillmentStatus) < 2,
        extra: { courierName: updateData.courierName || undefined, trackingNumber: updateData.trackingNumber || undefined },
      });
    } catch (syncErr) {
      console.warn("Platform delivery parent sync warning:", syncErr);
    }

    safeRevalidate("/admin/deliveries");
    safeRevalidate("/admin/orders");
    safeRevalidate("/vendor/orders");
    safeRevalidate("/vendor/payouts");
    safeRevalidate(`/admin/vendors/${existing.vendorId}`);

    return {
      success: true,
      split: updated,
      message: `Platform delivery updated to ${status}!`,
    };
  } catch (error: any) {
    console.error("updatePlatformDeliveryStatus error:", error);
    return { success: false, error: error?.message || "Failed to update platform delivery" };
  }
}

// 15. Server action for Vendor Login Authentication (Phone/Email + Password)
export async function loginVendor(username: string, password?: string) {
  try {
    const query = (username || "").toLowerCase().trim();
    if (!query) {
      return { success: false, error: "Please enter your email or phone number" };
    }

    const { isLockedOut, recordFailedAttempt, resetFailedAttempts } = await import("@/lib/rate-limit");
    const lockoutStatus = isLockedOut(`vendor-auth:${query}`);
    if (lockoutStatus.locked) {
      const waitMinutes = Math.ceil(((lockoutStatus.lockoutUntil || Date.now()) - Date.now()) / 60000);
      return { success: false, error: `Account temporarily locked due to repeated failed logins. Please retry in ${waitMinutes} minute(s).` };
    }

    const cleanPhone = query.replace(/\D/g, "");

    const vendor = await prisma.vendor.findFirst({
      where: {
        OR: [
          { contactEmail: { equals: query, mode: "insensitive" } },
          ...(/^\d{10}$/.test(query) ? [{ contactPhone: cleanPhone }] : []),
          { slug: query },
        ],
      },
      include: { owner: true },
    });

    if (!vendor) {
      recordFailedAttempt(`vendor-auth:${query}`, 5, 15 * 60 * 1000);
      return { success: false, error: "No vendor account found with this email or phone number." };
    }

    if (vendor.owner?.passwordHash) {
      if (!password || !password.trim()) {
        recordFailedAttempt(`vendor-auth:${query}`, 5, 15 * 60 * 1000);
        return { success: false, error: "Password is required to access vendor portal." };
      }

      const { verifyPassword } = await import("@/lib/password-security");
      const isValid = verifyPassword(password.trim(), vendor.owner.passwordHash);
      if (!isValid) {
        const attemptResult = recordFailedAttempt(`vendor-auth:${query}`, 5, 15 * 60 * 1000);
        return {
          success: false,
          error: attemptResult.locked
            ? "Too many failed attempts. Account locked for 15 minutes."
            : `Incorrect password. ${attemptResult.remainingAttempts} attempt(s) remaining.`,
        };
      }
    }

    resetFailedAttempts(`vendor-auth:${query}`);

    return {
      success: true,
      vendor: {
        id: vendor.id,
        businessName: vendor.businessName,
        slug: vendor.slug,
        contactEmail: vendor.contactEmail,
        contactPhone: vendor.contactPhone,
        category: vendor.category,
        status: vendor.status,
        commissionRate: vendor.commissionRate,
        rejectionReason: vendor.rejectionReason,
        ownerName: vendor.owner?.name || vendor.businessName,
        ownerId: vendor.ownerId,
        autoAcceptOrders: vendor.autoAcceptOrders ?? true,
        mustChangePassword: vendor.owner?.mustChangePassword ?? false,
      },
    };
  } catch (error: any) {
    console.error("loginVendor server action error:", error);
    return { success: false, error: error?.message || "Internal server error" };
  }
}

export async function getVendorAutoAcceptStatus(vendorId: string) {
  try {
    vendorId = (await resolveActingVendorId(vendorId)) || "";
    if (!vendorId) return { success: false, autoAcceptOrders: false };
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, autoAcceptOrders: true },
    });
    return { success: true, autoAcceptOrders: Boolean(vendor?.autoAcceptOrders) };
  } catch (error: any) {
    console.error("getVendorAutoAcceptStatus error:", error);
    return { success: false, autoAcceptOrders: false };
  }
}

export async function toggleVendorAutoAcceptOrders(vendorId: string, autoAccept: boolean) {
  try {
    vendorId = (await resolveActingVendorId(vendorId)) || "";
    if (!vendorId) return { success: false, error: "Vendor ID required" };
    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: { autoAcceptOrders: autoAccept },
      select: { id: true, autoAcceptOrders: true },
    });
    safeRevalidate("/vendor/orders");
    safeRevalidate("/vendor/settings");
    safeRevalidate("/admin/orders");
    return { success: true, autoAcceptOrders: updated.autoAcceptOrders };
  } catch (error: any) {
    console.error("toggleVendorAutoAcceptOrders error:", error);
    return { success: false, error: error?.message || "Failed to update vendor auto-accept setting" };
  }
}

export async function getVendorOnlineStatus(vendorId: string) {
  try {
    vendorId = (await resolveActingVendorId(vendorId)) || "";
    if (!vendorId) return { success: false, isOnline: false };
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, isOnline: true, businessName: true },
    });
    return { success: true, isOnline: Boolean(vendor?.isOnline) };
  } catch (error: any) {
    console.error("getVendorOnlineStatus error:", error);
    return { success: false, isOnline: false };
  }
}

export async function toggleVendorOnlineStatus(vendorId: string, isOnline: boolean) {
  try {
    vendorId = (await resolveActingVendorId(vendorId)) || "";
    if (!vendorId) return { success: false, error: "Vendor ID required" };
    const updated = await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        isOnline,
        ...(isOnline ? { lastHeartbeatAt: new Date() } : {}),
      },
      select: { id: true, isOnline: true, businessName: true },
    });

    safeRevalidate("/");
    safeRevalidate("/products");
    safeRevalidate("/vendor");
    safeRevalidate("/vendor/orders");
    safeRevalidate("/vendor/products");
    safeRevalidate("/admin/vendors");

    return { success: true, isOnline: updated.isOnline };
  } catch (error: any) {
    console.error("toggleVendorOnlineStatus error:", error);
    return { success: false, error: error?.message || "Failed to update vendor online status" };
  }
}

// ── Vendor Delivery Slots Configuration ──────────────────────────────────────
export async function getVendorDeliverySlotsConfig(vendorId: string): Promise<{
  activeSlots: DeliverySlotDefinition[];
  isCustom: boolean;
  defaultSlots: DeliverySlotDefinition[];
  masterSlots: DeliverySlotDefinition[];
}> {
  try {
    const storeConfig = await getStoreDeliverySlotsConfig();

    if (!vendorId) {
      return {
        activeSlots: storeConfig.activeSlots,
        isCustom: false,
        defaultSlots: storeConfig.defaultSlots,
        masterSlots: storeConfig.masterSlots,
      };
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { deliverySlots: true },
    });

    if (vendor && vendor.deliverySlots) {
      const sanitized = sanitizeDeliverySlots(vendor.deliverySlots);
      return {
        activeSlots: sanitized,
        isCustom: true,
        defaultSlots: storeConfig.defaultSlots,
        masterSlots: storeConfig.masterSlots,
      };
    }

    return {
      activeSlots: storeConfig.activeSlots,
      isCustom: false,
      defaultSlots: storeConfig.defaultSlots,
      masterSlots: storeConfig.masterSlots,
    };
  } catch (error) {
    console.error("getVendorDeliverySlotsConfig error:", error);
    return {
      activeSlots: DEFAULT_DELIVERY_SLOTS,
      isCustom: false,
      defaultSlots: DEFAULT_DELIVERY_SLOTS,
      masterSlots: MASTER_DELIVERY_SLOTS,
    };
  }
}

export async function updateVendorDeliverySlotsConfig(
  vendorId: string,
  slots: DeliverySlotDefinition[] | null
): Promise<{
  success: boolean;
  slots?: DeliverySlotDefinition[];
  isCustom: boolean;
  error?: string;
}> {
  try {
    const context = await resolveVendorContext();
    const effectiveVendorId = context ? context.vendorId : await resolveActingVendorId(vendorId);
    if (!effectiveVendorId) return { success: false, isCustom: false, error: "Vendor ID is required" };

    const sanitized = slots ? sanitizeDeliverySlots(slots) : null;

    await prisma.vendor.update({
      where: { id: effectiveVendorId },
      data: { deliverySlots: sanitized as any },
    });

    if (context?.actor.type === "ADMIN" || context?.actor.type === "CPO") {
      await logAdminAuditAction({
        sessionId: context.sessionId,
        adminId: (context.actor.type === "CPO" ? context.actor.cpoId : context.actor.adminId)!,
        vendorId: effectiveVendorId,
        actorRole: context.actor.type,
        action: "DELIVERY_SLOTS_UPDATED",
        entity: "Vendor",
        entityId: effectiveVendorId,
        after: { slotsCount: sanitized?.length || 0, isCustom: Boolean(sanitized) },
      });
    }

    safeRevalidate("/vendor/settings");
    safeRevalidate("/checkout");
    safeRevalidate("/checkout-v2");

    const storeConfig = await getStoreDeliverySlotsConfig();

    return {
      success: true,
      slots: sanitized || storeConfig.activeSlots,
      isCustom: Boolean(sanitized),
    };
  } catch (error: any) {
    console.error("updateVendorDeliverySlotsConfig error:", error);
    return { success: false, isCustom: false, error: error?.message || "Failed to update vendor delivery slots" };
  }
}



/**
 * Quantity tiers of one of the signed-in vendor's products, for the edit form.
 * Tier rows hold vendor rates, so they are only returned to the owning vendor workspace.
 */
export async function getVendorProductPriceTiers(productId: string) {
  try {
    // The owning vendor, or an admin/CPO editing any product.
    const isSuper = await isAdminCaller();
    const context = await resolveVendorContext();
    if (!isSuper && !context?.vendorId) return { success: false as const, error: "Not signed in as a vendor" };
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        vendorId: true,
        vendorRate: true,
        variants: { select: { id: true, vendorRate: true } },
        priceTiers: {
          select: { minQuantity: true, maxQuantity: true, price: true, customerType: true, variantId: true },
          orderBy: { minQuantity: "asc" },
        },
      },
    });
    if (!product || (!isSuper && product.vendorId !== context?.vendorId)) {
      return { success: false as const, error: "Unauthorized: You do not own this product" };
    }
    return {
      success: true as const,
      vendorRate: product.vendorRate !== null ? Number(product.vendorRate) : null,
      optionRates: Object.fromEntries(product.variants.map((v) => [v.id, Number(v.vendorRate ?? product.vendorRate ?? 0)])) as Record<string, number>,
      tiers: product.priceTiers.map((t) => ({
        minQuantity: Number(t.minQuantity),
        maxQuantity: t.maxQuantity ?? null,
        price: Number(t.price),
        customerType: t.customerType || "all",
        variantId: t.variantId ?? null,
      })),
    };
  } catch (error) {
    console.error("Error fetching product price tiers:", error);
    return { success: false as const, error: "Failed to load quantity pricing" };
  }
}
