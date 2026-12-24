"use server";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireCpoSession } from "@/lib/cpo/auth";
import { formatProduct, safeRevalidate, withOwnRates } from "@/lib/formatters";
import { createVendorManually, reactivateVendor, suspendVendor } from "@/lib/actions/admin-vendor";
import { countNewInquiries } from "@/lib/vendor-inquiries";

/** What the CPO sees of a vendor. Never the bank account, the password or the login settings. */
const VENDOR_FIELDS = {
  id: true, businessName: true, slug: true, logo: true, description: true, contactEmail: true, contactPhone: true,
  businessAddress: true, category: true, gstNumber: true, status: true, rejectionReason: true, commissionRate: true,
  onboardingPath: true, internalNotes: true, kycStatus: true, kycNotes: true, deliveryMethod: true,
  autoPublishEnabled: true, autoAcceptOrders: true, isOnline: true, latitude: true, longitude: true, serviceAreaRadiusKm: true,
  createdAt: true,
  owner: { select: { id: true, name: true } },
  _count: { select: { products: { where: { status: { notIn: ["archived", "discontinued"] } } }, splits: true } },
} satisfies Prisma.VendorSelect;

/** The numbers on the CPO home page: what needs doing now, and the size of the market. */
export async function getCpoDashboardStats() {
  await requireCpoSession("dashboard:view");
  const [newVendors, toApprove, vendors, onHold, live, noPhoto, waiting] = await Promise.all([
    countNewInquiries(),
    prisma.product.count({ where: { approvalStatus: "pending", status: { notIn: ["archived", "discontinued"] } } }),
    prisma.vendor.count({ where: { status: "approved" } }),
    prisma.vendor.count({ where: { status: { in: ["suspended", "paused"] } } }),
    prisma.product.count({ where: { status: "active", approvalStatus: "approved" } }),
    prisma.product.count({ where: { status: { notIn: ["archived", "discontinued"] }, OR: [{ images: { isEmpty: true } }, { images: { has: "/placeholders/product.svg" } }] } }),
    prisma.vendorOrderSplit.findMany({
      where: { fulfillmentStatus: { equals: "processing", mode: "insensitive" }, createdAt: { gte: new Date(Date.now() - 7 * 86400000) } },
      select: { id: true, orderId: true, createdAt: true, vendor: { select: { id: true, businessName: true, contactPhone: true } } },
      orderBy: { createdAt: "asc" },
      take: 20,
    }),
  ]);
  return { newVendors, toApprove, vendors, onHold, live, noPhoto, waiting: waiting.map((w) => ({ ...w, createdAt: w.createdAt.toISOString() })) };
}

/** The two counts beside the menu words. */
export async function getCpoCounts() {
  await requireCpoSession("dashboard:view");
  const [leads, approve] = await Promise.all([
    countNewInquiries(),
    prisma.product.count({ where: { approvalStatus: "pending", status: { notIn: ["archived", "discontinued"] } } }),
  ]);
  return { leads, approve };
}

/** All vendors, with search and state. */
export async function getCpoVendors(options?: { search?: string; status?: string; category?: string }) {
  await requireCpoSession("vendor:list");
  try {
    const where: any = {};
    if (options?.status === "suspended") where.status = { in: ["suspended", "paused"] };
    else if (options?.status && options.status !== "all") where.status = options.status;
    if (options?.category && options.category !== "all") where.category = options.category;
    const term = options?.search?.trim();
    if (term) {
      const has = { contains: term, mode: "insensitive" };
      where.OR = [{ businessName: has }, { contactEmail: has }, { contactPhone: has }, { category: has }, { gstNumber: has }, { owner: { name: has } }];
    }
    return await prisma.vendor.findMany({ where, select: VENDOR_FIELDS, orderBy: { createdAt: "desc" } });
  } catch (error) {
    console.error("getCpoVendors error:", error);
    return [];
  }
}

/** One vendor: details, what is on sale, and the latest orders. */
export async function getCpoVendor(vendorId: string) {
  await requireCpoSession("vendor:view_profile");
  const vendor = await prisma.vendor.findUnique({ where: { id: String(vendorId) }, select: VENDOR_FIELDS });
  if (!vendor) return null;
  const gone = { notIn: ["archived", "discontinued"] };
  const [live, checking, items, delivered, orders] = await Promise.all([
    prisma.product.count({ where: { vendorId, status: "active", approvalStatus: "approved" } }),
    prisma.product.count({ where: { vendorId, approvalStatus: "pending", status: gone } }),
    prisma.product.count({ where: { vendorId, status: gone } }),
    prisma.vendorOrderSplit.aggregate({ where: { vendorId, fulfillmentStatus: { equals: "delivered", mode: "insensitive" } }, _sum: { subtotal: true, commissionAmount: true }, _count: true }),
    prisma.vendorOrderSplit.findMany({ where: { vendorId }, select: { id: true, orderId: true, subtotal: true, commissionAmount: true, fulfillmentStatus: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  return {
    vendor,
    stats: { live, checking, items, delivered: delivered._count, sales: delivered._sum.subtotal || 0, commission: delivered._sum.commissionAmount || 0 },
    orders: orders.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
  };
}

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

/**
 * Changes a vendor's shop details, order mode, publishing, commission or notes.
 * The number and email are the vendor's login, and the bank account is for the admin: neither can be sent here.
 */
export async function updateCpoVendorSettings(params: {
  vendorId: string;
  businessName?: string;
  ownerName?: string;
  category?: string;
  businessAddress?: string;
  description?: string;
  gstNumber?: string;
  latitude?: number;
  longitude?: number;
  serviceAreaRadiusKm?: number;
  commissionRate?: number;
  autoAcceptOrders?: boolean;
  autoPublishEnabled?: boolean;
  isOnline?: boolean;
  internalNotes?: string;
}) {
  try {
    const cpo = await requireCpoSession("vendor:edit_settings");
    const existing = await prisma.vendor.findUnique({ where: { id: String(params.vendorId) }, select: VENDOR_FIELDS });
    if (!existing) return { success: false, error: "Vendor not found." };

    const data: Record<string, any> = {};
    const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
    if (params.businessName !== undefined) {
      data.businessName = text(params.businessName, 120);
      if (data.businessName.length < 2) return { success: false, error: "Write the shop name." };
    }
    if (params.category !== undefined) data.category = text(params.category, 80) || "General";
    if (params.businessAddress !== undefined) data.businessAddress = text(params.businessAddress, 400);
    if (params.description !== undefined) data.description = text(params.description, 1000);
    if (params.internalNotes !== undefined) data.internalNotes = text(params.internalNotes, 4000);
    if (params.gstNumber !== undefined) {
      const gst = text(params.gstNumber, 20).replace(/\s/g, "").toUpperCase();
      if (gst && !GSTIN.test(gst)) return { success: false, error: "GST number is not right." };
      data.gstNumber = gst || null;
    }
    if (params.latitude !== undefined || params.longitude !== undefined) {
      const [lat, lng] = [Number(params.latitude), Number(params.longitude)];
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng))) return { success: false, error: "Pick the shop on the map again." };
      Object.assign(data, { latitude: lat, longitude: lng });
    }
    if (params.serviceAreaRadiusKm !== undefined) {
      const km = Number(params.serviceAreaRadiusKm);
      if (!(km >= 1 && km <= 50)) return { success: false, error: "Delivery distance must be 1 to 50 km." };
      data.serviceAreaRadiusKm = km;
    }
    for (const k of ["autoAcceptOrders", "autoPublishEnabled", "isOnline"] as const) if (typeof params[k] === "boolean") data[k] = params[k];
    if (params.commissionRate !== undefined && Number(params.commissionRate) !== Number(existing.commissionRate)) {
      const { vendorCommissionError } = await import("@/lib/pricing-server");
      const invalid = vendorCommissionError(params.commissionRate) || (Number(params.commissionRate) > 50 ? "Commission cannot be more than 50%." : null);
      if (invalid) return { success: false, error: invalid };
      data.commissionRate = Number(params.commissionRate);
    }
    const ownerName = params.ownerName !== undefined ? text(params.ownerName, 100) : undefined;

    // Only what really changed, so the activity list stays readable.
    const before: Record<string, any> = {};
    for (const k of Object.keys(data)) {
      if ((existing as any)[k] === data[k]) delete data[k];
      else before[k] = (existing as any)[k] ?? null;
    }
    const newOwner = ownerName && ownerName !== existing.owner.name ? ownerName : null;
    if (!Object.keys(data).length && !newOwner) return { success: true };

    if (Object.keys(data).length) await prisma.vendor.update({ where: { id: existing.id }, data });
    if (newOwner) await prisma.user.update({ where: { id: existing.owner.id }, data: { name: newOwner } });
    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId, vendorId: existing.id, action: "CPO_VENDOR_SETTINGS_UPDATED", entity: "Vendor", entityId: existing.id, actorRole: "CPO",
        before: { ...before, ...(newOwner ? { ownerName: existing.owner.name } : {}) },
        after: { ...data, ...(newOwner ? { ownerName: newOwner } : {}) },
      },
    });
    if (data.commissionRate !== undefined) {
      const { recalcVendorLivePrices } = await import("@/lib/pricing-server");
      await recalcVendorLivePrices(prisma, existing.id, cpo.userId);
      safeRevalidate("/shop");
    }
    safeRevalidate("/cpo/vendors");
    safeRevalidate("/admin/vendors");
    safeRevalidate("/vendor");
    return { success: true };
  } catch (error: any) {
    console.error("updateCpoVendorSettings error:", error);
    return { success: false, error: "Could not save. Please try again." };
  }
}

/** Puts an open shop on hold (its items leave the shop), or opens it again. A new vendor is opened by the KYC check. */
export async function setCpoVendorHold(vendorId: string, hold: boolean, reason?: string) {
  try {
    const cpo = await requireCpoSession("vendor:update_status");
    const vendor = await prisma.vendor.findUnique({ where: { id: String(vendorId) }, select: { id: true, status: true } });
    if (!vendor) return { success: false, error: "Vendor not found." };
    if (hold ? vendor.status !== "approved" : !["suspended", "paused"].includes(vendor.status)) return { success: false, error: "This shop's state has changed. Open it again." };
    const why = String(reason || "").trim().slice(0, 300);
    if (hold && why.length < 3) return { success: false, error: "Write the reason." };
    const r: any = hold ? await suspendVendor(vendor.id, why) : await reactivateVendor(vendor.id);
    if (!r?.success) return { success: false, error: r?.error || "Could not save. Please try again." };
    await prisma.adminAuditLog.create({
      data: { adminId: cpo.userId, vendorId: vendor.id, action: hold ? "CPO_VENDOR_ON_HOLD" : "CPO_VENDOR_OPENED", entity: "Vendor", entityId: vendor.id, actorRole: "CPO", before: { status: vendor.status }, after: { status: hold ? "suspended" : "approved", ...(why ? { reason: why } : {}) } },
    });
    return { success: true };
  } catch (error) {
    console.error("setCpoVendorHold error:", error);
    return { success: false, error: "Could not save. Please try again." };
  }
}

/**
 * Add a new vendor through CPO (reusing standard manual vendor creation)
 */
export async function createCpoVendor(data: {
  businessName: string;
  ownerName: string;
  contactEmail: string;
  contactPhone: string;
  category?: string;
  businessAddress?: string;
  gstNumber?: string;
  description?: string;
  commissionRate?: number;
  customPassword?: string;
}) {
  const cpo = await requireCpoSession("vendor:create");
  if (data.commissionRate !== undefined && !(Number(data.commissionRate) >= 0 && Number(data.commissionRate) <= 50)) return { success: false, error: "Commission must be 0 to 50" };
  const res = await createVendorManually(data);

  if (res.success && res.vendor) {
    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId,
        vendorId: res.vendor.id,
        action: "CPO_VENDOR_CREATED",
        entity: "Vendor",
        entityId: res.vendor.id,
        actorRole: "CPO",
        after: {
          businessName: res.vendor.businessName,
          category: res.vendor.category,
          contactEmail: res.vendor.contactEmail,
        },
      },
    });
  }

  safeRevalidate("/cpo/vendors");
  return res;
}

/**
 * Get Cross-Vendor Catalog for CPO
 */
export async function getCpoCatalog(options?: {
  search?: string;
  vendorId?: string;
  categorySlug?: string;
  status?: string;
  imageFilter?: "all" | "missing" | "with_image";
  page?: number;
  limit?: number;
}) {
  await requireCpoSession("catalog:view");

  try {
    const where: any = {};

    if (options?.vendorId && options.vendorId !== "all") {
      where.vendorId = options.vendorId;
    }

    if (options?.categorySlug && options.categorySlug !== "all") {
      where.categorySlug = options.categorySlug;
    }

    if (options?.status && options.status !== "all") {
      if (options.status === "recycle_bin") {
        where.status = { in: ["archived", "discontinued"] };
      } else if (options.status === "pending" || options.status === "rejected") {
        where.approvalStatus = options.status;
        where.status = { notIn: ["archived", "discontinued"] };
      } else if (options.status === "active") {
        where.status = "active";
        where.approvalStatus = "approved";
      } else {
        where.status = options.status;
      }
    } else {
      where.status = { notIn: ["archived", "discontinued"] };
    }

    if (options?.search) {
      const term = options.search.trim();
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { brand: { contains: term, mode: "insensitive" } },
        { sku: { contains: term, mode: "insensitive" } },
        { categoryName: { contains: term, mode: "insensitive" } },
      ];
    }

    if (options?.imageFilter === "missing") {
      const missingCondition = {
        OR: [
          { images: { isEmpty: true } },
          { images: { has: "/placeholders/product.svg" } },
        ],
      };
      if (where.OR) {
        where.AND = [{ OR: where.OR }, missingCondition];
        delete where.OR;
      } else {
        where.OR = missingCondition.OR;
      }
    } else if (options?.imageFilter === "with_image") {
      where.AND = [
        ...(where.AND || []),
        { images: { isEmpty: false } },
        { NOT: { images: { has: "/placeholders/product.svg" } } },
      ];
    }

    const page = Math.max(1, options?.page || 1);
    const limit = Math.min(100, options?.limit || 50);
    const skip = (page - 1) * limit;

    const recycleBinWhere: any = {
      status: { in: ["archived", "discontinued"] },
    };
    if (options?.vendorId && options.vendorId !== "all") {
      recycleBinWhere.vendorId = options.vendorId;
    }

    const [products, total, recycleBinCount] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          variants: true,
          attributes: true,
          priceTiers: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              status: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
      prisma.product.count({ where: recycleBinWhere }),
    ]);

    return {
      products: products.map((p) => ({ ...withOwnRates(p), vendorId: p.vendorId, vendorName: p.vendor?.businessName || null })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
      recycleBinCount,
    };
  } catch (error) {
    console.error("getCpoCatalog error:", error);
    return { products: [], total: 0, page: 1, totalPages: 1, recycleBinCount: 0 };
  }
}

/**
 * Fetch Unified Activity Log for CPO
 */
export async function getCpoActivityLogs(filters?: {
  vendorId?: string;
  action?: string;
  limit?: number;
}) {
  await requireCpoSession("activity:view");

  try {
    const where: any = {};
    if (filters?.vendorId && filters.vendorId !== "all") where.vendorId = filters.vendorId;
    if (filters?.action && filters.action !== "all") where.action = filters.action;

    const logs = await prisma.adminAuditLog.findMany({
      where,
      include: {
        admin: { select: { id: true, name: true, email: true, role: true } },
        vendor: { select: { id: true, businessName: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: filters?.limit || 50,
    });

    return logs.map((l) => ({
      id: l.id,
      actor: l.admin?.name || l.admin?.email || "IntriHub",
      actorRole: l.actorRole || (l.admin?.role === "cpo" ? "CPO" : "ADMIN"),
      vendorName: l.vendor?.businessName || "Global Platform",
      vendorId: l.vendorId,
      action: l.action,
      entity: l.entity,
      entityId: l.entityId,
      before: l.before,
      after: l.after,
      ip: l.ip,
      createdAt: l.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error("getCpoActivityLogs error:", error);
    return [];
  }
}

/**
 * Bulk Delete Products as CPO (Soft delete / Move to Recycle Bin, or Permanent Purge)
 */
export async function cpoBulkDeleteProducts(params: {
  productIds: string[];
  permanent?: boolean;
}) {
  const cpo = await requireCpoSession("catalog:delete_item");

  if (!params.productIds || params.productIds.length === 0) {
    return { success: false, error: "Please select at least one product." };
  }

  try {
    const { deleteProduct } = await import("@/lib/actions/products");

    if (params.permanent) {
      // Hard delete each product to ensure 301 redirects are properly recorded and variants cleaned up
      let deletedCount = 0;
      for (const id of params.productIds) {
        const res = await deleteProduct(id, { hardDelete: true });
        if (res.success) deletedCount++;
      }

      await prisma.adminAuditLog.create({
        data: {
          adminId: cpo.userId,
          action: "CPO_BULK_PERMANENT_DELETE",
          entity: "Product",
          actorRole: "CPO",
          after: {
            productIds: params.productIds,
            deletedCount,
          },
        },
      });

      safeRevalidate("/cpo/catalog");
      safeRevalidate("/cpo/recycle-bin");
      safeRevalidate("/shop");
      safeRevalidate("/vendor/products");

      return {
        success: true,
        count: deletedCount,
        message: `Permanently deleted ${deletedCount} product(s).`,
      };
    } else {
      // Soft delete: move to Recycle Bin (status: "archived")
      const res = await prisma.product.updateMany({
        where: { id: { in: params.productIds } },
        data: {
          status: "archived",
          updatedByCpoId: cpo.userId,
          actorRole: "CPO",
        },
      });

      await prisma.adminAuditLog.create({
        data: {
          adminId: cpo.userId,
          action: "CPO_BULK_MOVE_TO_RECYCLE_BIN",
          entity: "Product",
          actorRole: "CPO",
          after: {
            productIds: params.productIds,
            movedCount: res.count,
          },
        },
      });

      safeRevalidate("/cpo/catalog");
      safeRevalidate("/cpo/recycle-bin");
      safeRevalidate("/shop");
      safeRevalidate("/vendor/products");

      return {
        success: true,
        count: res.count,
        message: `Moved ${res.count} product(s) to Recycle Bin.`,
      };
    }
  } catch (error: any) {
    console.error("cpoBulkDeleteProducts error:", error);
    return { success: false, error: error?.message || "Failed to delete products." };
  }
}

/**
 * Restore a single product from Recycle Bin back to active
 */
export async function cpoRestoreProduct(productId: string) {
  const cpo = await requireCpoSession("catalog:edit_item");

  try {
    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });
    if (!existing) {
      return { success: false, error: "Product not found." };
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        status: "active",
        updatedByCpoId: cpo.userId,
        actorRole: "CPO",
      },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId,
        vendorId: existing.vendorId,
        action: "CPO_PRODUCT_RESTORED",
        entity: "Product",
        entityId: existing.id,
        actorRole: "CPO",
        before: { status: existing.status },
        after: { status: "active" },
      },
    });

    safeRevalidate("/cpo/catalog");
    safeRevalidate("/cpo/recycle-bin");
    safeRevalidate("/shop");
    safeRevalidate(`/product/${existing.slug}`);

    return {
      success: true,
      product: formatProduct(updated),
      message: `Product "${existing.name}" restored to catalog!`,
    };
  } catch (error: any) {
    console.error("cpoRestoreProduct error:", error);
    return { success: false, error: error?.message || "Failed to restore product." };
  }
}

/**
 * Bulk restore multiple products from Recycle Bin back to active
 */
export async function cpoBulkRestoreProducts(productIds: string[]) {
  const cpo = await requireCpoSession("catalog:edit_item");

  if (!productIds || productIds.length === 0) {
    return { success: false, error: "Please select at least one product." };
  }

  try {
    const res = await prisma.product.updateMany({
      where: { id: { in: productIds } },
      data: {
        status: "active",
        updatedByCpoId: cpo.userId,
        actorRole: "CPO",
      },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId,
        action: "CPO_BULK_RESTORE_PRODUCTS",
        entity: "Product",
        actorRole: "CPO",
        after: {
          productIds,
          restoredCount: res.count,
        },
      },
    });

    safeRevalidate("/cpo/catalog");
    safeRevalidate("/cpo/recycle-bin");
    safeRevalidate("/shop");
    safeRevalidate("/vendor/products");

    return {
      success: true,
      count: res.count,
      message: `Successfully restored ${res.count} product(s) to active catalog!`,
    };
  } catch (error: any) {
    console.error("cpoBulkRestoreProducts error:", error);
    return { success: false, error: error?.message || "Failed to restore products." };
  }
}

/**
 * Empty the Recycle Bin completely (permanently purges all archived/discontinued items)
 */
export async function cpoEmptyRecycleBin(vendorId?: string) {
  const cpo = await requireCpoSession("catalog:delete_item");

  try {
    const { deleteProduct } = await import("@/lib/actions/products");

    const where: any = {
      status: { in: ["archived", "discontinued"] },
    };
    if (vendorId && vendorId !== "all") {
      where.vendorId = vendorId;
    }

    const items = await prisma.product.findMany({
      where,
      select: { id: true, name: true },
    });

    if (items.length === 0) {
      return { success: true, count: 0, message: "Recycle Bin is already empty." };
    }

    let purgedCount = 0;
    for (const item of items) {
      const res = await deleteProduct(item.id, { hardDelete: true });
      if (res.success) purgedCount++;
    }

    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId,
        action: "CPO_EMPTY_RECYCLE_BIN",
        entity: "Product",
        actorRole: "CPO",
        after: {
          vendorId: vendorId || "all",
          purgedCount,
        },
      },
    });

    safeRevalidate("/cpo/catalog");
    safeRevalidate("/cpo/recycle-bin");
    safeRevalidate("/shop");
    safeRevalidate("/vendor/products");

    return {
      success: true,
      count: purgedCount,
      message: `Emptied Recycle Bin: permanently removed ${purgedCount} product(s).`,
    };
  } catch (error: any) {
    console.error("cpoEmptyRecycleBin error:", error);
    return { success: false, error: error?.message || "Failed to empty Recycle Bin." };
  }
}

/**
 * Bulk update product status (active | paused)
 */
export async function cpoBulkUpdateProductStatus(
  productIds: string[],
  status: "active" | "paused"
) {
  const cpo = await requireCpoSession("catalog:bulk_edit");

  if (!productIds || productIds.length === 0) {
    return { success: false, error: "Please select at least one product." };
  }

  try {
    const res = await prisma.product.updateMany({
      where: { id: { in: productIds } },
      data: {
        status,
        updatedByCpoId: cpo.userId,
        actorRole: "CPO",
      },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId: cpo.userId,
        action: `CPO_BULK_STATUS_${status.toUpperCase()}`,
        entity: "Product",
        actorRole: "CPO",
        after: {
          productIds,
          status,
          updatedCount: res.count,
        },
      },
    });

    safeRevalidate("/cpo/catalog");
    safeRevalidate("/shop");
    safeRevalidate("/vendor/products");

    return {
      success: true,
      count: res.count,
      message: `Updated status to "${status}" for ${res.count} product(s).`,
    };
  } catch (error: any) {
    console.error("cpoBulkUpdateProductStatus error:", error);
    return { success: false, error: error?.message || "Failed to update product statuses." };
  }
}
