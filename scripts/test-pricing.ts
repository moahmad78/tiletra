import assert from 'node:assert/strict';
import {
  MIN_MARGIN_PCT,
  DEFAULT_MARGIN_PCT,
  calcSellingPrice,
  calcCommission,
  getDiscountPercent,
  getMaxVendorRate,
  getMinMrp,
  rateFromTargetPrice,
  validateVendorPricing,
  checkCouponMarginFloor,
  normalizeMarginPct,
} from '../lib/pricing';

// 1. Constants & floor
assert.equal(MIN_MARGIN_PCT, 10);
assert.equal(DEFAULT_MARGIN_PCT, 10);
assert.equal(normalizeMarginPct(5), 10);
assert.equal(normalizeMarginPct(0), 10);
assert.equal(normalizeMarginPct(-3), 10);
assert.equal(normalizeMarginPct(15), 15);

// 2. Acceptance Test 1: Rate ₹900, MRP ₹1,200 -> selling ₹1,000, 17% OFF, commission ₹100
{
  const sell = calcSellingPrice(900);
  assert.equal(sell, 1000);
  assert.equal(getDiscountPercent(1200, sell), 17);
  assert.equal(calcCommission(sell, 900), 100);
}

// 3. Acceptance Test 2: Rate ₹40 -> selling ₹45, margin >= 10%
{
  const sell = calcSellingPrice(40);
  assert.equal(sell, 45);
  const comm = calcCommission(sell, 40);
  assert.ok(comm / sell >= 0.1, `Expected >= 10% margin, got ${comm / sell}`);
}

// 4. Acceptance Test 3: MRP ₹1,200, rate ₹1,100 -> invalid, max ₹1,080
{
  const res = validateVendorPricing({ vendorRate: 1100, mrp: 1200 });
  assert.equal(res.valid, false);
  assert.equal(res.maxVendorRate, 1080);
  assert.ok(res.rateError?.includes('1,080'));
  assert.equal(getMaxVendorRate(1200), 1080);
}

// 5. Acceptance Test 4: MRP ₹800, rate ₹900 -> MRP min ₹1,000
{
  const res = validateVendorPricing({ vendorRate: 900, mrp: 800 });
  assert.equal(res.valid, false);
  assert.equal(res.minMrp, 1000);
  assert.ok(res.mrpError?.includes('1,000'));
  assert.equal(getMinMrp(900), 1000);
}

// 6. Acceptance Test 8: Rate 900 -> 1000 -> selling 1112, margin >= 10%. Rate 800 -> selling 889.
{
  const s1 = calcSellingPrice(1000);
  assert.equal(s1, 1112);
  assert.ok(calcCommission(s1, 1000) / s1 >= 0.1);
  const s2 = calcSellingPrice(800);
  assert.equal(s2, 889);
  assert.ok(calcCommission(s2, 800) / s2 >= 0.1);
}

// 7. Acceptance Test 16: Reverse calculator: target ₹950 -> rate ₹855, selling <= ₹950
{
  const rate = rateFromTargetPrice(950);
  assert.equal(rate, 855);
  assert.ok(calcSellingPrice(rate) <= 950);
}

// 8. Acceptance Test 15: Coupon margin floor
{
  // selling 1000, vendorRate 900, minMarginAfterCoupon 5% -> minRequired = 900 + 50 = 950 -> max discount = 50
  const ok = checkCouponMarginFloor({ sellingPrice: 1000, vendorRate: 900, couponDiscount: 50 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.maxAllowedDiscount, 50);

  const fail = checkCouponMarginFloor({ sellingPrice: 1000, vendorRate: 900, couponDiscount: 60 });
  assert.equal(fail.allowed, false);
}

// 9. Discount > 50% -> requiresAdminReview
{
  const res = validateVendorPricing({ vendorRate: 400, mrp: 1000 });
  assert.equal(res.valid, true);
  assert.equal(res.requiresAdminReview, true);
  assert.ok(res.softHint?.includes('Admin review'));
}

console.log('ALL PRICING TESTS PASSED!');
