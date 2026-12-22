import type { Prisma, PrismaClient } from '@prisma/client';
import {
  FREQUENT_RATE_CHANGE_LIMIT_24H,
  LARGE_RATE_JUMP_THRESHOLD_PCT,
  MIN_MARGIN_PCT,
  calcCommission,
  calcSellingPrice,
  checkCouponMarginFloor,
  getRateChangePercent,
  normalizeMarginPct,
  validateVendorPricing,
} from './pricing';
import { resolveTierVendorRate } from './tier-pricing';

type DbClient = any;

export const IMMUTABLE_ORDER_ITEM_PRICE_FIELDS = [
  'vendorRate',
  'sellingPrice',
  'mrp',
  'commissionAmount',
  'marginPctApplied',
  'pricingVersion',
] as const;

export const IMMUTABLE_SPLIT_PRICE_FIELDS = [
  'vendorPayoutSubtotal',
  'marginPctApplied',
  'pricingVersion',
  'commissionAmount',
  'vendorPayoutAmount',
] as const;

export function assertSnapshotUpdateAllowed(
  model: 'OrderItem' | 'VendorOrderSplit',
  data: Record<string, unknown> | undefined
): void {
  if (!data || typeof data !== 'object') return;
  const blockedFields =
    model === 'OrderItem' ? IMMUTABLE_ORDER_ITEM_PRICE_FIELDS : IMMUTABLE_SPLIT_PRICE_FIELDS;
  for (const field of blockedFields) {
    if (field in data && data[field] !== undefined) {
      throw new Error(
        `Pricing snapshot field "${model}.${field}" is immutable and cannot be updated after order creation.`
      );
    }
  }
}

/**
 * The vendor's own commission % (set by admin), or 0 when none is set.
 */
export async function getVendorMarginPct(db: DbClient, vendorId?: string | null): Promise<number> {
  if (!vendorId) return 0;
  const vendor = await db.vendor.findUnique({ where: { id: vendorId }, select: { commissionRate: true } });
  const rate = Number(vendor?.commissionRate);
  return Number.isFinite(rate) && rate > 0 ? rate : 0;
}

/**
 * Margin used to turn a vendor rate into the customer price.
 * The vendor's commission % wins when admin has set one; otherwise the category margin.
 * Either way it never goes below MIN_MARGIN_PCT.
 */
export async function getCategoryMarginPct(
  db: DbClient,
  categoryId?: string | null,
  categorySlug?: string | null,
  vendorId?: string | null
): Promise<number> {
  const vendorPct = await getVendorMarginPct(db, vendorId);
  if (vendorPct > 0) return normalizeMarginPct(vendorPct);
  if (!categoryId && !categorySlug) return MIN_MARGIN_PCT;
  const cat = await db.category.findFirst({
    where: categoryId ? { id: categoryId } : { slug: categorySlug ?? '' },
    select: { marginPct: true },
  });
  return normalizeMarginPct(cat?.marginPct ? Number(cat.marginPct) : MIN_MARGIN_PCT);
}

export async function resolveAndValidateProductPricing(params: {
  db: DbClient;
  vendorRate: number;
  mrp: number;
  categoryId?: string | null;
  categorySlug?: string | null;
  vendorId?: string | null;
  existingVendorRate?: number | null;
}) {
  const marginPct = await getCategoryMarginPct(params.db, params.categoryId, params.categorySlug, params.vendorId);
  const validation = validateVendorPricing({
    vendorRate: params.vendorRate,
    mrp: params.mrp,
    marginPct,
  });

  if (!validation.valid) {
    throw new Error(validation.rateError || validation.mrpError || 'Your rate exceeds the allowed limit for this MRP.');
  }

  let pendingReview = validation.requiresAdminReview;
  let reviewReason: string | null = validation.requiresAdminReview
    ? `Discount ${validation.discountPercent}% (> 50%) requires admin review`
    : null;

  if (params.existingVendorRate && params.existingVendorRate > 0) {
    const jumpPct = getRateChangePercent(params.existingVendorRate, validation.vendorRate);
    if (jumpPct > LARGE_RATE_JUMP_THRESHOLD_PCT) {
      pendingReview = true;
      reviewReason = `Rate jump ${jumpPct}% (> ±${LARGE_RATE_JUMP_THRESHOLD_PCT}%) requires admin review`;
    }
  }

  return {
    ...validation,
    pendingReview,
    reviewReason,
  };
}

export async function recordPriceAuditAndCheckAbuse(params: {
  tx: any;
  productId: string;
  variantId?: string | null;
  changedById: string;
  changedByRole: 'vendor' | 'admin' | 'system' | 'migration';
  vendorId?: string | null;
  oldVendorRate: number | null;
  newVendorRate: number;
  oldMrp: number | null;
  newMrp: number;
  oldSellingPrice: number | null;
  newSellingPrice: number;
  reason?: string | null;
}) {
  const rateChanged =
    params.oldVendorRate === null ||
    Math.abs(Number(params.oldVendorRate) - params.newVendorRate) > 0.001;
  const mrpChanged =
    params.oldMrp === null || Math.abs(Number(params.oldMrp) - params.newMrp) > 0.001;

  if (!rateChanged && !mrpChanged) {
    return { logged: false, flagged: false };
  }

  await params.tx.priceAuditLog.create({
    data: {
      productId: params.productId,
      variantId: params.variantId ?? null,
      changedById: params.changedById,
      changedByRole: params.changedByRole,
      oldVendorRate: params.oldVendorRate,
      newVendorRate: params.newVendorRate,
      oldMrp: params.oldMrp,
      newMrp: params.newMrp,
      oldSellingPrice: params.oldSellingPrice,
      newSellingPrice: params.newSellingPrice,
      reason: params.reason ?? null,
    },
  });

  let flagged = false;
  if (params.changedByRole === 'vendor' && params.vendorId && rateChanged) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentCount = await params.tx.priceAuditLog.count({
      where: {
        changedById: params.changedById,
        changedByRole: 'vendor',
        createdAt: { gte: since },
      },
    });
    if (recentCount >= FREQUENT_RATE_CHANGE_LIMIT_24H) {
      flagged = true;
      await params.tx.vendor.update({
        where: { id: params.vendorId },
        data: {
          pricingFlagged: true,
          pricingFlagReason: `${recentCount} rate changes in last 24 hours`,
        },
      });
    }
  }

  return { logged: true, flagged };
}

/**
 * Applies the product's quantity tiers (see lib/tier-pricing.ts) to a cart line.
 * `baseVendorRate` is the line's undiscounted vendor rate (variant rate, else product rate).
 * Returns the vendor rate to price and pay out this line at.
 */
export async function resolveLineVendorRate(
  db: DbClient,
  params: {
    productId?: string | null;
    variantId?: string | null;
    baseVendorRate: number;
    productRefRate?: number | null;
    qty: number;
  }
): Promise<{ vendorRate: number; tierApplied: boolean }> {
  const base = Number(params.baseVendorRate);
  if (!params.productId || !(base > 0)) return { vendorRate: base, tierApplied: false };
  const tiers = await db.priceTier.findMany({
    where: { productId: params.productId },
    select: { minQuantity: true, maxQuantity: true, price: true, customerType: true, variantId: true },
  });
  if (!tiers || tiers.length === 0) return { vendorRate: base, tierApplied: false };
  const { vendorRate, tier } = resolveTierVendorRate({
    baseVendorRate: base,
    productRefRate: params.productRefRate,
    qty: params.qty,
    tiers,
    variantId: params.variantId && params.variantId !== 'default' ? params.variantId : null,
  });
  return { vendorRate, tierApplied: Boolean(tier) };
}

export function buildOrderItemPricingSnapshot(params: {
  vendorRate: number;
  mrp: number;
  marginPct: number;
  qty: number;
}) {
  const marginPct = normalizeMarginPct(params.marginPct);
  const sellingPrice = calcSellingPrice(params.vendorRate, marginPct);
  const unitCommission = calcCommission(sellingPrice, params.vendorRate);
  return {
    vendorRate: params.vendorRate,
    sellingPrice,
    mrp: params.mrp,
    commissionAmount: Math.round(unitCommission * params.qty * 100) / 100,
    marginPctApplied: marginPct,
    pricingVersion: 2 as const,
  };
}

export { checkCouponMarginFloor };

/**
 * Admin-entered vendor commission: 0 means "use the category margin"; otherwise
 * it must be at least MIN_MARGIN_PCT and below 100. Returns an error message or null.
 */
export function vendorCommissionError(value: unknown): string | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'Commission must be a number';
  if (n === 0) return null;
  if (n < MIN_MARGIN_PCT) return `Commission cannot be less than ${MIN_MARGIN_PCT}% (use 0 for the category default)`;
  if (n >= 100) return 'Commission must be below 100%';
  return null;
}

/**
 * Re-prices one vendor's live products after their commission % changes.
 * Past orders keep their own price snapshots and are not touched.
 */
export async function recalcVendorLivePrices(
  db: DbClient,
  vendorId: string,
  changedById: string
): Promise<{ updatedCount: number; flaggedForReview: number }> {
  const liveProducts = await db.product.findMany({
    where: { vendorId, status: 'active', vendorRate: { not: null } },
    include: { variants: true },
  });
  let updatedCount = 0;
  let flaggedForReview = 0;
  for (const p of liveProducts) {
    const rate = Number(p.vendorRate);
    if (!rate || rate <= 0) continue;
    const marginPct = await getCategoryMarginPct(db, p.categoryId, p.categorySlug, vendorId);
    const newSelling = calcSellingPrice(rate, marginPct);
    const oldSelling = p.sellingPrice ? Number(p.sellingPrice) : null;
    const exceedsMrp = Boolean(p.mrp && newSelling > p.mrp);
    await db.$transaction(async (tx: any) => {
      await tx.product.update({
        where: { id: p.id },
        data: {
          sellingPrice: newSelling,
          pricePerSqft: newSelling,
          pendingReview: exceedsMrp ? true : p.pendingReview,
          reviewReason: exceedsMrp
            ? `Vendor commission ${marginPct}% pushed selling price (₹${newSelling}) above MRP (₹${p.mrp})`
            : p.reviewReason,
        },
      });
      for (const v of p.variants) {
        const vSell = calcSellingPrice(v.vendorRate ? Number(v.vendorRate) : rate, marginPct);
        await tx.productVariant.update({
          where: { id: v.id },
          data: { sellingPrice: vSell, price: vSell, pricePerBox: vSell, pricePerSqft: vSell },
        });
      }
      if (oldSelling !== newSelling) {
        await tx.priceAuditLog.create({
          data: {
            productId: p.id,
            changedById,
            changedByRole: 'admin',
            oldVendorRate: rate,
            newVendorRate: rate,
            oldMrp: p.mrp ?? null,
            newMrp: p.mrp ?? null,
            oldSellingPrice: oldSelling,
            newSellingPrice: newSelling,
            reason: `Vendor commission updated to ${marginPct}%`,
          },
        });
      }
    });
    updatedCount++;
    if (exceedsMrp) flaggedForReview++;
  }
  return { updatedCount, flaggedForReview };
}
