import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import { formatProduct } from '../lib/formatters';
import { createProduct, updateProduct } from '../lib/actions/products';
import { createOrder } from '../lib/actions/orders';
import { checkCouponMarginFloor, getDiscountPercent } from '../lib/pricing';

async function main() {
  process.env.ALLOW_SYSTEM_MUTATIONS = 'true';
  console.log('\n=== LIVE E2E AUTO-PRICING TEST START ===\n');

  const vendor = await prisma.vendor.findFirst({
    where: { status: 'approved', isOnline: true },
    select: { id: true, businessName: true },
  });
  if (!vendor) throw new Error('No approved online vendor found in DB');

  // 1. Create multi-variant, multi-color product with different vendorRates
  const prodRes = await createProduct({
    name: `Live Pricing Test Tile ${Date.now()}`,
    categorySlug: 'floor-tiles',
    categoryName: 'Floor Tiles',
    material: 'Vitrified',
    description: 'Live E2E multi-variant auto-pricing verification item',
    images: ['/placeholders/product.svg'],
    unitOfSale: 'box',
    hasVariants: true,
    vendorId: vendor.id,
    vendorRate: 900,
    mrp: 1200,
    variants: [
      {
        variantName: 'Glacier White 600x600',
        size: '600x600mm',
        finish: 'Glossy',
        color: 'Glacier White',
        colorHex: '#F8FAFC',
        vendorRate: 900,
        mrp: 1200,
        stockBoxes: 50,
        isDefault: true,
      },
      {
        variantName: 'Charcoal Grey 600x1200',
        size: '600x1200mm',
        finish: 'Matte',
        color: 'Charcoal Grey',
        colorHex: '#334155',
        vendorRate: 1350,
        mrp: 1800,
        stockBoxes: 40,
        isDefault: false,
      },
      {
        variantName: 'Terracotta Red 800x800',
        size: '800x800mm',
        finish: 'Rustic',
        color: 'Terracotta Red',
        colorHex: '#C2410C',
        vendorRate: 40,
        mrp: 60,
        stockBoxes: 100,
        isDefault: false,
      },
    ] as any,
  });

  if (!prodRes.success || !prodRes.product) {
    throw new Error(`createProduct failed: ${prodRes.error}`);
  }

  const product = prodRes.product;
  console.log('1. Created Multi-Variant Product:', product.id, product.name);

  const vWhite = product.variants.find((v: any) => v.color === 'Glacier White')!;
  const vGrey = product.variants.find((v: any) => v.color === 'Charcoal Grey')!;
  const vRed = product.variants.find((v: any) => v.color === 'Terracotta Red')!;

  assert.equal(Number(vWhite.sellingPrice), 1000);
  assert.equal(Number(vGrey.sellingPrice), 1500);
  assert.equal(Number(vRed.sellingPrice), 45);

  console.log('   Variants Auto-Calculated:');
  console.log(`   - Glacier White: Rate ₹900 -> Selling ₹${vWhite.sellingPrice} (MRP ₹${vWhite.mrp}, ${getDiscountPercent(Number(vWhite.mrp), Number(vWhite.sellingPrice))}% OFF)`);
  console.log(`   - Charcoal Grey: Rate ₹1350 -> Selling ₹${vGrey.sellingPrice} (MRP ₹${vGrey.mrp}, ${getDiscountPercent(Number(vGrey.mrp), Number(vGrey.sellingPrice))}% OFF)`);
  console.log(`   - Terracotta Red: Rate ₹40 -> Selling ₹${vRed.sellingPrice} (MRP ₹${vRed.mrp}, ${getDiscountPercent(Number(vRed.mrp), Number(vRed.sellingPrice))}% OFF)`);

  // 2. Verify Customer API formatter hides vendorRate
  const customerView = formatProduct(product);
  assert.equal((customerView as any).vendorRate, undefined);
  assert.equal((customerView as any).costPrice, undefined);
  assert.equal((customerView as any).vendorCommissionRate, undefined);
  console.log('2. Customer view leak check PASSED (vendorRate/costPrice/commission absent)');

  // 3. Place Live Order across all 3 variants
  const orderRes = await createOrder({
    customerName: 'Pricing E2E Test',
    customerPhone: '9999900001',
    customerEmail: 'info@intrihub.com',
    shippingAddress: {
      fullName: 'Pricing E2E Test',
      phone: '9999900001',
      addressLine1: 'Test Site, Begur',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560114',
    },
    paymentMethod: 'COD',
    items: [
      {
        productId: product.id,
        productName: product.name,
        variantId: vWhite.id,
        variantDetails: 'Glacier White 600x600',
        boxQuantity: 2,
        pricePerBox: 1, // spoofed client price -> server must override to 1000!
        totalPrice: 2,
      },
      {
        productId: product.id,
        productName: product.name,
        variantId: vGrey.id,
        variantDetails: 'Charcoal Grey 600x1200',
        boxQuantity: 1,
        pricePerBox: 1, // spoofed -> server must override to 1500!
        totalPrice: 1,
      },
      {
        productId: product.id,
        productName: product.name,
        variantId: vRed.id,
        variantDetails: 'Terracotta Red 800x800',
        boxQuantity: 3,
        pricePerBox: 1, // spoofed -> server must override to 45!
        totalPrice: 3,
      },
    ],
  });

  if (!orderRes.success || !orderRes.order) {
    throw new Error(`createOrder failed: ${orderRes.error}`);
  }

  const orderId = orderRes.order.id;
  const dbOrder = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  const dbSplit = await prisma.vendorOrderSplit.findFirst({ where: { orderId } });

  assert.equal(dbOrder?.subtotal, 3635); // 2000 + 1500 + 135
  assert.equal(dbSplit?.pricingVersion, 2);
  assert.equal(Number(dbSplit?.vendorPayoutSubtotal), 3270); // 1800 + 1350 + 120
  assert.equal(dbSplit?.vendorPayoutAmount, 3270);
  assert.equal(dbSplit?.commissionAmount, 365); // 200 + 150 + 15

  console.log('3. Live Order & Profit Snapshot Verified:', {
    orderId,
    customerSubtotal: dbOrder?.subtotal,
    vendorPayout: dbSplit?.vendorPayoutAmount,
    platformProfit: dbSplit?.commissionAmount,
    marginPct: `${((365 / 3635) * 100).toFixed(2)}%`,
    pricingVersion: dbSplit?.pricingVersion,
  });

  // 4. Change vendorRate afterwards (900 -> 1000) & verify old order snapshot is untouched
  const updRes = await updateProduct(product.id, { vendorRate: 1000, mrp: 1200 });
  assert.equal(updRes.success, true);
  assert.equal(Number((updRes.product as any)?.sellingPrice), 1112);

  const dbSplitAfter = await prisma.vendorOrderSplit.findFirst({ where: { orderId } });
  assert.equal(dbSplitAfter?.vendorPayoutAmount, 3270);
  assert.equal(dbSplitAfter?.commissionAmount, 365);
  console.log('4. Post-Order Rate Change (900 -> 1000 => Selling 1112): Old order payout still ₹3,270 & profit ₹365!');

  // 5. Verify Immutability Guard throws on snapshot edit
  let threw = false;
  try {
    await prisma.orderItem.update({
      where: { id: dbOrder!.items[0].id },
      data: { vendorRate: 1 },
    });
  } catch (e: any) {
    threw = true;
    console.log('5. Immutability Guard Blocked Update:', e.message);
  }
  assert.equal(threw, true);

  // 6. Coupon margin floor check
  const couponOk = checkCouponMarginFloor({ sellingPrice: 3635, vendorRate: 3270, couponDiscount: 100 });
  const couponBlocked = checkCouponMarginFloor({ sellingPrice: 3635, vendorRate: 3270, couponDiscount: 250 });
  assert.equal(couponOk.allowed, true);
  assert.equal(couponBlocked.allowed, false);
  console.log(`6. Coupon Margin Floor: ₹100 discount allowed=${couponOk.allowed}, ₹250 allowed=${couponBlocked.allowed} (max=₹${couponOk.maxAllowedDiscount})`);

  // Cleanup synthetic test records
  await prisma.vendorOrderSplit.deleteMany({ where: { orderId } });
  await prisma.order.delete({ where: { id: orderId } });
  await prisma.priceAuditLog.deleteMany({ where: { productId: product.id } });
  await prisma.product.delete({ where: { id: product.id } });
  console.log('\nCleanup complete. ALL LIVE E2E PRICING CHECKS PASSED!\n');
}

main()
  .catch((err) => {
    console.error('LIVE E2E TEST FAILED:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
