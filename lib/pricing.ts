/**
 * IntriHub Auto-Pricing System — Single Source of Truth
 *
 * Shared across:
 * - Website (Next.js Server Actions, API routes, Client components)
 * - Customer App (intrihub-mobile)
 * - Business App (intrihub-business)
 *
 * All calculations use integer paise / basis points to eliminate IEEE-754
 * floating-point rounding errors. Selling price always rounds UP to the next
 * whole rupee so platform margin never drops below MIN_MARGIN_PCT (10%).
 */

export const MIN_MARGIN_PCT = 10; // Hard floor: never below 10%
export const DEFAULT_MARGIN_PCT = 10;
export const DEFAULT_MIN_MARGIN_AFTER_COUPON_PCT = 5;
export const HIGH_DISCOUNT_REVIEW_THRESHOLD_PCT = 50;
export const LARGE_RATE_JUMP_THRESHOLD_PCT = 30;
export const FREQUENT_RATE_CHANGE_LIMIT_24H = 5;

/**
 * Clamp and validate margin percentage.
 * Never allows margin below MIN_MARGIN_PCT (10%) or >= 100%.
 */
export function normalizeMarginPct(marginPct?: number | null): number {
  if (marginPct === null || marginPct === undefined || !Number.isFinite(Number(marginPct))) {
    return DEFAULT_MARGIN_PCT;
  }
  const n = Number(marginPct);
  if (n < MIN_MARGIN_PCT) return MIN_MARGIN_PCT;
  if (n >= 100) return 99;
  return Math.round(n * 100) / 100;
}

/**
 * Convert rupees to integer paise safely.
 */
export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/**
 * Convert paise back to rupees rounded to 2 decimals.
 */
export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

/**
 * Margin is X% of Selling Price:
 *   sellingPrice = ceil(vendorRate / (1 - marginPct / 100))
 * Always rounds UP to a whole rupee so margin never falls below marginPct.
 */
export function calcSellingPrice(vendorRate: number, marginPct = DEFAULT_MARGIN_PCT): number {
  if (!Number.isFinite(vendorRate) || vendorRate <= 0) return 0;
  const effectiveMargin = normalizeMarginPct(marginPct);
  const ratePaise = toPaise(vendorRate);
  const marginBps = Math.round(effectiveMargin * 100); // 10% -> 1000 bps
  const denom = 10000 - marginBps; // e.g. 9000 for 10%
  if (denom <= 0) return 0;
  // Exact ceiling of (ratePaise * 100) / denom in whole rupees
  const numerator = ratePaise * 100;
  return Math.floor((numerator + denom - 1) / denom);
}

/**
 * Platform commission in rupees (exact to paise).
 */
export function calcCommission(sellingPrice: number, vendorRate: number): number {
  if (!Number.isFinite(sellingPrice) || !Number.isFinite(vendorRate)) return 0;
  return fromPaise(toPaise(sellingPrice) - toPaise(vendorRate));
}

/**
 * Auto-calculated discount percentage from MRP and sellingPrice.
 * Never stored in DB — always derived on display.
 */
export function getDiscountPercent(mrp: number, sellingPrice: number): number {
  if (!Number.isFinite(mrp) || !Number.isFinite(sellingPrice) || mrp <= 0 || sellingPrice <= 0 || sellingPrice >= mrp) {
    return 0;
  }
  const mrpPaise = toPaise(mrp);
  const sellPaise = toPaise(sellingPrice);
  return Math.round(((mrpPaise - sellPaise) * 100) / mrpPaise);
}

/**
 * Maximum vendor rate allowed for a given MRP and marginPct.
 */
export function getMaxVendorRate(mrp: number, marginPct = DEFAULT_MARGIN_PCT): number {
  if (!Number.isFinite(mrp) || mrp <= 0) return 0;
  const effectiveMargin = normalizeMarginPct(marginPct);
  const mrpPaise = toPaise(mrp);
  const marginBps = Math.round(effectiveMargin * 100);
  const maxRate = Math.floor((mrpPaise * (10000 - marginBps)) / (100 * 10000));
  // Ensure calcSellingPrice(maxRate) <= mrp
  return calcSellingPrice(maxRate, effectiveMargin) <= mrp ? maxRate : Math.max(0, maxRate - 1);
}

/**
 * Minimum MRP required for a given vendorRate and marginPct.
 */
export function getMinMrp(vendorRate: number, marginPct = DEFAULT_MARGIN_PCT): number {
  return calcSellingPrice(vendorRate, marginPct);
}

/**
 * Reverse calculator: given a target customer sellingPrice, return the highest
 * whole-rupee vendorRate whose calcSellingPrice(rate) <= target.
 */
export function rateFromTargetPrice(target: number, marginPct = DEFAULT_MARGIN_PCT): number {
  if (!Number.isFinite(target) || target <= 0) return 0;
  const effectiveMargin = normalizeMarginPct(marginPct);
  const targetPaise = toPaise(target);
  const marginBps = Math.round(effectiveMargin * 100);
  const rate = Math.floor((targetPaise * (10000 - marginBps)) / (100 * 10000));
  if (rate <= 0) return 0;
  return calcSellingPrice(rate, effectiveMargin) <= target ? rate : Math.max(0, rate - 1);
}

export interface PricingValidationResult {
  valid: boolean;
  vendorRate: number;
  mrp: number;
  sellingPrice: number;
  discountPercent: number;
  maxVendorRate: number;
  minMrp: number;
  marginPct: number;
  rateError: string | null;
  mrpError: string | null;
  softHint: string | null;
  requiresAdminReview: boolean;
}

/**
 * Shared validation for Vendor Rate + MRP (used by server & vendor UIs).
 */
export function validateVendorPricing(input: {
  vendorRate: number | string | null | undefined;
  mrp: number | string | null | undefined;
  marginPct?: number | null;
}): PricingValidationResult {
  const marginPct = normalizeMarginPct(input.marginPct);
  const rateNum = Number(input.vendorRate);
  const mrpNum = Number(input.mrp);
  const hasRate = Number.isFinite(rateNum) && rateNum > 0;
  const hasMrp = Number.isFinite(mrpNum) && mrpNum > 0;

  const sellingPrice = hasRate ? calcSellingPrice(rateNum, marginPct) : 0;
  const minMrp = hasRate ? getMinMrp(rateNum, marginPct) : 0;
  const maxVendorRate = hasMrp ? getMaxVendorRate(mrpNum, marginPct) : 0;
  const discountPercent = hasRate && hasMrp ? getDiscountPercent(mrpNum, sellingPrice) : 0;

  let rateError: string | null = null;
  let mrpError: string | null = null;
  let softHint: string | null = null;
  let requiresAdminReview = false;

  if (!hasRate) {
    rateError = 'Rate daalna zaroori hai';
  }
  if (!hasMrp) {
    mrpError = hasRate ? 'Pehle MRP daalo' : 'MRP daalna zaroori hai';
  }

  if (hasRate && hasMrp) {
    if (sellingPrice > mrpNum) {
      rateError = `Is MRP pe max rate ₹${maxVendorRate.toLocaleString('en-IN')} ho sakta hai`;
      mrpError = `MRP kam se kam ₹${minMrp.toLocaleString('en-IN')} hona chahiye`;
    } else if (discountPercent > HIGH_DISCOUNT_REVIEW_THRESHOLD_PCT) {
      requiresAdminReview = true;
      softHint = 'Admin review ke baad live hoga';
    } else if (discountPercent < 2) {
      softHint = 'Customer ko bahut kam discount dikhega';
    }
  }

  return {
    valid: !rateError && !mrpError,
    vendorRate: hasRate ? rateNum : 0,
    mrp: hasMrp ? mrpNum : 0,
    sellingPrice,
    discountPercent,
    maxVendorRate,
    minMrp,
    marginPct,
    rateError,
    mrpError,
    softHint,
    requiresAdminReview,
  };
}

/**
 * Validate coupon discount against platform margin floor:
 *   sellingPrice - couponDiscount >= vendorRate + minMarginAfterCoupon
 * Coupon cost comes out of platform commission; vendor payout is untouched.
 */
export function checkCouponMarginFloor(params: {
  sellingPrice: number;
  vendorRate: number;
  couponDiscount: number;
  minMarginAfterCouponPct?: number;
}): { allowed: boolean; maxAllowedDiscount: number; minRequiredPrice: number } {
  const pct = Number.isFinite(params.minMarginAfterCouponPct)
    ? Math.max(0, Number(params.minMarginAfterCouponPct))
    : DEFAULT_MIN_MARGIN_AFTER_COUPON_PCT;

  const minMarginAmount = Math.ceil((params.sellingPrice * pct) / 100);
  const minRequiredPrice = params.vendorRate + minMarginAmount;
  const maxAllowedDiscount = Math.max(0, fromPaise(toPaise(params.sellingPrice) - toPaise(minRequiredPrice)));
  const netPrice = fromPaise(toPaise(params.sellingPrice) - toPaise(params.couponDiscount));

  return {
    allowed: netPrice >= minRequiredPrice && netPrice >= params.vendorRate,
    maxAllowedDiscount,
    minRequiredPrice,
  };
}

/**
 * Compute % change between old and new vendorRate (for ±30% abuse guard).
 */
export function getRateChangePercent(oldRate: number | null | undefined, newRate: number): number {
  if (!oldRate || oldRate <= 0 || !Number.isFinite(oldRate)) return 0;
  return Math.round((Math.abs(newRate - oldRate) / oldRate) * 10000) / 100;
}
