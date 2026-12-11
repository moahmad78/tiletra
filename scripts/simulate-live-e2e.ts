import assert from 'node:assert/strict';
import {
  calcCommission,
  calcSellingPrice,
  checkCouponMarginFloor,
  getDiscountPercent,
  validateVendorPricing,
} from '../lib/pricing';
import { buildOrderItemPricingSnapshot } from '../lib/pricing-server';

// Simulate Multi-Variant, Multi-Color Product with different rates
const variants = [
  { color: 'Glacier White', size: '600x600mm', vendorRate: 900, mrp: 1200, qty: 2 },
  { color: 'Charcoal Grey', size: '600x1200mm', vendorRate: 1350, mrp: 1800, qty: 1 },
  { color: 'Terracotta Red', size: '800x800mm', vendorRate: 40, mrp: 60, qty: 3 },
];

console.log('=== MULTI-VARIANT, MULTI-COLOR AUTO-PRICING SIMULATION ===');
let totalCustomer = 0;
let totalVendorPayout = 0;
let totalProfit = 0;

for (const v of variants) {
  const check = validateVendorPricing({ vendorRate: v.vendorRate, mrp: v.mrp, marginPct: 10 });
  assert.equal(check.valid, true);
  const snap = buildOrderItemPricingSnapshot({
    vendorRate: v.vendorRate,
    mrp: v.mrp,
    marginPct: 10,
    qty: v.qty,
  });
  const lineCustomer = snap.sellingPrice * v.qty;
  const lineVendor = snap.vendorRate * v.qty;
  const lineProfit = snap.commissionAmount;
  totalCustomer += lineCustomer;
  totalVendorPayout += lineVendor;
  totalProfit += lineProfit;

  console.log(
    `- ${v.color} (${v.size}): Vendor Rate ₹${v.vendorRate}, MRP ₹${v.mrp} -> Customer Price ₹${snap.sellingPrice} (${getDiscountPercent(v.mrp, snap.sellingPrice)}% OFF) | Qty ${v.qty} => Customer ₹${lineCustomer}, Vendor Payout ₹${lineVendor}, Profit ₹${lineProfit}`
  );
}

console.log(`\nOrder Totals: Customer=₹${totalCustomer}, Vendor Payout=₹${totalVendorPayout}, Platform Profit=₹${totalProfit} (${((totalProfit / totalCustomer) * 100).toFixed(2)}%)`);

// Post-order rate change simulation
const newSelling = calcSellingPrice(1000, 10);
assert.equal(newSelling, 1112);
assert.equal(calcCommission(newSelling, 1000), 112);
console.log(`Post-Order Rate Update (₹900 -> ₹1000): New Customer Price=₹${newSelling}, New Unit Profit=₹112 (Existing order payout remains ₹${totalVendorPayout})`);

// Coupon margin floor simulation
const c1 = checkCouponMarginFloor({ sellingPrice: totalCustomer, vendorRate: totalVendorPayout, couponDiscount: 100 });
const c2 = checkCouponMarginFloor({ sellingPrice: totalCustomer, vendorRate: totalVendorPayout, couponDiscount: 250 });
console.log(`Coupon Check: ₹100 discount allowed=${c1.allowed}, ₹250 allowed=${c2.allowed} (Max Allowed Discount=₹${c1.maxAllowedDiscount})`);
