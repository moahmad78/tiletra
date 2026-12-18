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

export async function getCategoryMarginPct(
  db: DbClient,
  categoryId?: string | null,
  categorySlug?: string | null
): Promise<number> {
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
  existingVendorRate?: number | null;
}) {
  const marginPct = await getCategoryMarginPct(params.db, params.categoryId, params.categorySlug);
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
