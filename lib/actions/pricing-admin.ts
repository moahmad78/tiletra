"use server";

import { prisma } from "@/lib/prisma";
import { requireAdminAction } from "@/lib/admin-guard";
import { safeRevalidate } from "@/lib/formatters";
import { MIN_MARGIN_PCT, calcSellingPrice, normalizeMarginPct } from "@/lib/pricing";
import { getCategoryMarginPct } from "@/lib/pricing-server";

export async function getAdminPricingOverview(authenticatedAdmin?: { adminId?: string }) {
  if (!authenticatedAdmin) {
    const auth = await requireAdminAction();
    if (!auth.authorized) {
      return { success: false, error: auth.error || "Unauthorized" };
    }
  }

  const [categories, reviewQueue, auditLogs, flaggedVendors] = await Promise.all([
    prisma.category.findMany({
      orderBy: { order: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        marginPct: true,
        _count: {
          select: {
            products: {
              where: { status: "active", approvalStatus: "approved" },
            },
          },
        },
      },
    }),
    prisma.product.findMany({
      where: {
        OR: [{ pendingReview: true }, { approvalStatus: "pending" }],
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        slug: true,
        categoryName: true,
        vendorRate: true,
        sellingPrice: true,
        mrp: true,
        pendingReview: true,
        reviewReason: true,
        approvalStatus: true,
        vendor: { select: { id: true, businessName: true } },
      },
    }),
    prisma.priceAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        product: { select: { id: true, name: true, slug: true } },
      },
    }),
    prisma.vendor.findMany({
      where: { pricingFlagged: true },
      select: {
        id: true,
        businessName: true,
        pricingFlagReason: true,
        updatedAt: true,
      },
    }),
  ]);

  return {
    success: true,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      marginPct: Number(c.marginPct),
      liveProductCount: c._count.products,
    })),
    reviewQueue: reviewQueue.map((p) => ({
      ...p,
      vendorRate: p.vendorRate ? Number(p.vendorRate) : null,
      sellingPrice: p.sellingPrice ? Number(p.sellingPrice) : null,
    })),
    auditLogs: auditLogs.map((l) => ({
      ...l,
      oldVendorRate: l.oldVendorRate ? Number(l.oldVendorRate) : null,
      newVendorRate: l.newVendorRate ? Number(l.newVendorRate) : null,
      oldMrp: l.oldMrp ? Number(l.oldMrp) : null,
      newMrp: l.newMrp ? Number(l.newMrp) : null,
      oldSellingPrice: l.oldSellingPrice ? Number(l.oldSellingPrice) : null,
      newSellingPrice: l.newSellingPrice ? Number(l.newSellingPrice) : null,
    })),
    flaggedVendors,
  };
}

export async function updateCategoryMarginAndRecalc(
  categoryId: string,
  marginPct: number,
  authenticatedAdmin?: { adminId?: string }
) {
  let adminId = authenticatedAdmin?.adminId;
  if (!authenticatedAdmin) {
    const auth = await requireAdminAction();
    if (!auth.authorized) {
      return { success: false, error: auth.error || "Unauthorized" };
    }
    adminId = auth.adminId;
  }

  const numericMargin = Number(marginPct);
  if (!Number.isFinite(numericMargin) || numericMargin < MIN_MARGIN_PCT) {
    return { success: false, error: `Margin cannot be less than ${MIN_MARGIN_PCT}%` };
  }
  const normalized = normalizeMarginPct(numericMargin);

  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { success: false, error: "Category not found" };
  }

  await prisma.category.update({
    where: { id: categoryId },
    data: { marginPct: normalized },
  });

  // Batch recalc live products in this category (past orders remain untouched via immutable snapshots)
  const liveProducts = await prisma.product.findMany({
    where: {
      OR: [{ categoryId }, { categorySlug: category.slug }],
      status: "active",
      approvalStatus: "approved",
      vendorRate: { not: null },
    },
    include: { variants: true },
  });

  let updatedCount = 0;
  let flaggedForReview = 0;

  for (const p of liveProducts) {
    const rate = Number(p.vendorRate);
    if (!rate || rate <= 0) continue;
    // A vendor with their own commission % keeps it; others take the new category margin.
    const productMargin = await getCategoryMarginPct(prisma, p.categoryId, p.categorySlug, p.vendorId, p.commissionPct);
    const newSelling = calcSellingPrice(rate, productMargin);
    const oldSelling = p.sellingPrice ? Number(p.sellingPrice) : null;
    const exceedsMrp = Boolean(p.mrp && newSelling > p.mrp);

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: p.id },
        data: {
          sellingPrice: newSelling,
          pricePerSqft: newSelling,
          pendingReview: exceedsMrp ? true : p.pendingReview,
          reviewReason: exceedsMrp
            ? `Category margin ${normalized}% pushed selling price (₹${newSelling}) above MRP (₹${p.mrp})`
            : p.reviewReason,
        },
      });

      for (const v of p.variants) {
        const vRate = v.vendorRate ? Number(v.vendorRate) : rate;
        const vSell = calcSellingPrice(vRate, productMargin);
        await tx.productVariant.update({
          where: { id: v.id },
          data: {
            sellingPrice: vSell,
            price: vSell,
            pricePerBox: vSell,
            pricePerSqft: vSell,
          },
        });
      }

      await tx.priceAuditLog.create({
        data: {
          productId: p.id,
          changedById: adminId || "admin",
          changedByRole: "admin",
          oldVendorRate: rate,
          newVendorRate: rate,
          oldMrp: p.mrp ?? null,
          newMrp: p.mrp ?? null,
          oldSellingPrice: oldSelling,
          newSellingPrice: newSelling,
          reason: `Category "${category.name}" margin updated to ${normalized}%`,
        },
      });
    });

    updatedCount++;
    if (exceedsMrp) flaggedForReview++;
  }

  safeRevalidate("/shop");
  safeRevalidate(`/shop/${category.slug}`);
  safeRevalidate("/admin/products");

  return {
    success: true,
    marginPct: normalized,
    updatedCount,
    flaggedForReview,
    message: `Updated ${updatedCount} live products (${flaggedForReview} flagged for review).`,
  };
}

export async function resolvePendingReviewProduct(
  productId: string,
  approve: boolean,
  reason?: string,
  authenticatedAdmin?: { adminId?: string }
) {
  if (!authenticatedAdmin) {
    const auth = await requireAdminAction();
    if (!auth.authorized) {
      return { success: false, error: auth.error || "Unauthorized" };
    }
  }

  await prisma.product.update({
    where: { id: productId },
    data: {
      pendingReview: false,
      approvalStatus: approve ? "approved" : "rejected",
      reviewReason: approve ? null : reason || "Rejected in pricing review",
      rejectionReason: approve ? null : reason || "Rejected in pricing review",
    },
  });

  safeRevalidate("/shop");
  safeRevalidate("/admin/products");
  safeRevalidate("/admin/product-approvals");
  return { success: true };
}
