/**
 * IntriHub Quantity (Tier) Pricing — shared by server and client.
 *
 * How a PriceTier row is read (no schema change; uses the existing PriceTier table):
 *   - `price` is the VENDOR RATE per selling unit once the order reaches `minQuantity`.
 *     The customer price is always derived from it with calcSellingPrice(), so the
 *     platform margin floor (MIN_MARGIN_PCT) is kept and the vendor payout follows the
 *     discounted rate.
 *   - `variantId` set  -> the rate is for that exact variant.
 *   - `variantId` null -> a product-level tier. It is stated against the product's own
 *     vendor rate (the rate entered on the listing), and the same % reduction is applied
 *     to every variant, so one tier table works for products with many sizes/colours.
 *   - Only `customerType: "all"` tiers are applied; B2B/contractor types are not live yet.
 *
 * A tier can only lower the rate, never raise it, and never by more than
 * MAX_TIER_DISCOUNT_PCT of the base rate.
 */
import { calcSellingPrice } from "./pricing";

export const MAX_TIER_DISCOUNT_PCT = 50;
export const LIVE_TIER_CUSTOMER_TYPE = "all";

export type TierRow = {
  minQuantity: number;
  maxQuantity?: number | null;
  price: number;
  customerType?: string | null;
  variantId?: string | null;
};

/** Customer-facing tier: what one unit costs once the cart line reaches minQuantity. */
export type CustomerTierPrice = {
  minQuantity: number;
  maxQuantity: number | null;
  unitPrice: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function isLive(t: TierRow): boolean {
  const type = (t.customerType || LIVE_TIER_CUSTOMER_TYPE).toLowerCase();
  return (
    type === LIVE_TIER_CUSTOMER_TYPE &&
    Number.isFinite(Number(t.minQuantity)) &&
    Number(t.minQuantity) > 0 &&
    Number.isFinite(Number(t.price)) &&
    Number(t.price) > 0
  );
}

function matchesQty(t: { minQuantity: number; maxQuantity?: number | null }, qty: number): boolean {
  const min = Number(t.minQuantity);
  const max = t.maxQuantity === null || t.maxQuantity === undefined ? null : Number(t.maxQuantity);
  return qty >= min && (max === null || !Number.isFinite(max) || qty <= max);
}

/**
 * The tiers that govern one variant (or a product without variants):
 * its own variant tiers when it has any, otherwise the product-level tiers.
 */
function tiersFor(tiers: TierRow[] | null | undefined, variantId?: string | null): TierRow[] {
  const live = (tiers || []).filter(isLive);
  if (variantId) {
    const own = live.filter((t) => t.variantId === variantId);
    if (own.length > 0) return own;
  }
  return live.filter((t) => !t.variantId);
}

/** Vendor rate this tier gives for an item whose undiscounted vendor rate is baseVendorRate. */
function tierRateFor(
  t: TierRow,
  baseVendorRate: number,
  productRefRate: number | null | undefined
): number | null {
  let rate: number;
  if (t.variantId) {
    rate = Number(t.price);
  } else {
    const ref = Number(productRefRate || 0);
    if (!(ref > 0)) return null;
    rate = baseVendorRate * (Number(t.price) / ref);
  }
  const floor = baseVendorRate * (1 - MAX_TIER_DISCOUNT_PCT / 100);
  rate = Math.max(rate, floor);
  if (!(rate < baseVendorRate)) return null;
  return round2(rate);
}

/**
 * Effective vendor rate for a cart line of `qty` units.
 * Returns the base rate unchanged when no tier applies.
 */
export function resolveTierVendorRate(params: {
  baseVendorRate: number;
  productRefRate?: number | null;
  qty: number;
  tiers?: TierRow[] | null;
  variantId?: string | null;
}): { vendorRate: number; tier: TierRow | null } {
  const base = Number(params.baseVendorRate);
  if (!(base > 0)) return { vendorRate: base, tier: null };
  let best: { vendorRate: number; tier: TierRow | null } = { vendorRate: base, tier: null };
  for (const t of tiersFor(params.tiers, params.variantId)) {
    if (!matchesQty(t, params.qty)) continue;
    const rate = tierRateFor(t, base, params.productRefRate);
    if (rate !== null && rate < best.vendorRate) best = { vendorRate: rate, tier: t };
  }
  return best;
}

/**
 * Customer-facing tier table for one variant, priced exactly as checkout will price it.
 * Only tiers that actually lower the unit price are returned, sorted by minQuantity.
 */
export function buildCustomerTierPrices(params: {
  baseVendorRate: number;
  productRefRate?: number | null;
  tiers?: TierRow[] | null;
  variantId?: string | null;
  marginPct: number;
}): CustomerTierPrice[] {
  const base = Number(params.baseVendorRate);
  if (!(base > 0)) return [];
  const basePrice = calcSellingPrice(base, params.marginPct);
  const out: CustomerTierPrice[] = [];
  for (const t of tiersFor(params.tiers, params.variantId)) {
    const rate = tierRateFor(t, base, params.productRefRate);
    if (rate === null) continue;
    const unitPrice = calcSellingPrice(rate, params.marginPct);
    if (!(unitPrice < basePrice)) continue;
    out.push({
      minQuantity: Number(t.minQuantity),
      maxQuantity:
        t.maxQuantity === null || t.maxQuantity === undefined ? null : Number(t.maxQuantity),
      unitPrice,
    });
  }
  return out.sort((a, b) => a.minQuantity - b.minQuantity || a.unitPrice - b.unitPrice);
}

/** Client helper: the unit price for `qty`, given the base price and the customer tier table. */
export function unitPriceForQty(
  basePrice: number,
  tierPrices: CustomerTierPrice[] | null | undefined,
  qty: number
): number {
  let price = Number(basePrice) || 0;
  for (const t of tierPrices || []) {
    if (matchesQty(t, qty) && t.unitPrice < price) price = t.unitPrice;
  }
  return price;
}

/** Client helper: the next tier the buyer can unlock from the current quantity, if any. */
export function nextTierFor(
  basePrice: number,
  tierPrices: CustomerTierPrice[] | null | undefined,
  qty: number
): CustomerTierPrice | null {
  const current = unitPriceForQty(basePrice, tierPrices, qty);
  const next = (tierPrices || [])
    .filter((t) => t.minQuantity > qty && t.unitPrice < current)
    .sort((a, b) => a.minQuantity - b.minQuantity);
  return next[0] || null;
}

/**
 * Validation for tiers entered on a listing (vendor rates).
 * Returns an error message, or null when the set is valid.
 */
export function validateTierInput(
  tiers: Array<{ minQuantity: number; price: number }>,
  baseVendorRate: number | null | undefined
): string | null {
  const base = Number(baseVendorRate || 0);
  const seen = new Set<number>();
  for (const t of tiers) {
    const min = Number(t.minQuantity);
    const price = Number(t.price);
    if (!Number.isFinite(min) || min < 2) return "Tier quantity must be 2 or more.";
    if (seen.has(min)) return `Two tiers start at the same quantity (${min}).`;
    seen.add(min);
    if (!Number.isFinite(price) || price <= 0) return "Tier rate must be more than ₹0.";
    if (base > 0) {
      if (price >= base) return `Tier rate for ${min}+ must be lower than your base rate ₹${base}.`;
      if (price < base * (1 - MAX_TIER_DISCOUNT_PCT / 100)) {
        return `Tier rate for ${min}+ cannot be more than ${MAX_TIER_DISCOUNT_PCT}% below your base rate.`;
      }
    }
  }
  const sorted = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
  for (let i = 1; i < sorted.length; i++) {
    if (Number(sorted[i].price) >= Number(sorted[i - 1].price)) {
      return "Each higher quantity tier must have a lower rate than the one before it.";
    }
  }
  return null;
}

/** "box" -> "boxes", "piece" -> "pieces" for tier labels like "10+ boxes". */
export function pluralUnit(unit: string, qty: number): string {
  const u = (unit || "unit").trim();
  if (qty === 1) return u;
  if (/(s|x|z|ch|sh)$/i.test(u)) return `${u}es`;
  if (/[^aeiou]y$/i.test(u)) return `${u.slice(0, -1)}ies`;
  return `${u}s`;
}
