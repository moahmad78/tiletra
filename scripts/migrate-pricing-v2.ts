/**
 * IntriHub Auto-Pricing v2 Migration Script (Dry-Run & Apply)
 *
 * Usage:
 *   npx tsx scripts/migrate-pricing-v2.ts           # Dry-run (default, no DB writes)
 *   npx tsx scripts/migrate-pricing-v2.ts --apply   # Real migration
 */
import { PrismaClient } from '@prisma/client';
import { MIN_MARGIN_PCT, calcCommission, fromPaise, toPaise } from '../lib/pricing';

const prisma = new PrismaClient();
const isApply = process.argv.includes('--apply');

async function main() {
  console.log(`\n=== IntriHub Auto-Pricing v2 Migration (${isApply ? 'APPLY MODE' : 'DRY-RUN MODE'}) ===\n`);

  const products = await prisma.product.findMany({
    include: {
      vendor: { select: { id: true, businessName: true, commissionRate: true, ownerId: true } },
      variants: true,
    },
  });

  let alreadyMigrated = 0;
  let toMigrate = 0;
  let lowMarginFlagged = 0;
  let missingMrpCount = 0;
  let variantUpdates = 0;
  const vendorMissingMrpMap = new Map<string, { ownerId: string; count: number }>();

  for (const p of products) {
    if (p.vendorRate !== null && p.sellingPrice !== null) {
      alreadyMigrated++;
      continue;
    }

    const commissionRate = p.vendor?.commissionRate ?? 15.0;
    const defaultVariant = p.variants.find((v) => v.isDefault) ?? p.variants[0];
    const baseSelling = Number(
      p.sellingPrice ??
        defaultVariant?.pricePerBox ??
        defaultVariant?.price ??
        p.pricePerSqft ??
        0
    );

    if (baseSelling <= 0) {
      continue;
    }

    const derivedVendorRate = fromPaise(
      Math.round(toPaise(baseSelling) * (1 - commissionRate / 100))
    );
    const effectiveMarginPct =
      baseSelling > 0 ? ((baseSelling - derivedVendorRate) / baseSelling) * 100 : 0;
    const isLowMargin = effectiveMarginPct < MIN_MARGIN_PCT;

    const currentMrp = p.mrp && p.mrp > 0 ? p.mrp : baseSelling;
    const isMissingMrp = !p.mrp || p.mrp <= 0;

    toMigrate++;
    if (isLowMargin) lowMarginFlagged++;
    if (isMissingMrp) {
      missingMrpCount++;
      if (p.vendor?.id && p.vendor.ownerId) {
        const prev = vendorMissingMrpMap.get(p.vendor.id) ?? { ownerId: p.vendor.ownerId, count: 0 };
        prev.count += 1;
        vendorMissingMrpMap.set(p.vendor.id, prev);
      }
    }

    const variantOps = p.variants
      .filter((v) => v.vendorRate === null || v.sellingPrice === null)
      .map((v) => {
        const vSell = Number(v.sellingPrice ?? v.pricePerBox ?? v.price ?? baseSelling);
        const vRate = fromPaise(Math.round(toPaise(vSell) * (1 - commissionRate / 100)));
        const vMrp = v.mrp && v.mrp > 0 ? v.mrp : vSell;
        variantUpdates++;
        return { id: v.id, vSell, vRate, vMrp };
      });

    if (isApply) {
      await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: p.id },
          data: {
            vendorRate: derivedVendorRate,
            sellingPrice: baseSelling,
            mrp: currentMrp,
            pendingReview: isLowMargin ? true : p.pendingReview,
            reviewReason: isLowMargin
              ? `Migrated margin (${effectiveMarginPct.toFixed(1)}%) < ${MIN_MARGIN_PCT}%`
              : p.reviewReason,
          },
        });

        for (const vOp of variantOps) {
          await tx.productVariant.update({
            where: { id: vOp.id },
            data: {
              vendorRate: vOp.vRate,
              sellingPrice: vOp.vSell,
              mrp: vOp.vMrp,
            },
          });
        }

        await tx.priceAuditLog.create({
          data: {
            productId: p.id,
            changedById: 'system-migration',
            changedByRole: 'migration',
            oldVendorRate: null,
            newVendorRate: derivedVendorRate,
            oldMrp: p.mrp ?? null,
            newMrp: currentMrp,
            oldSellingPrice: null,
            newSellingPrice: baseSelling,
            reason: `v2 migration (commission=${commissionRate}%, lowMargin=${isLowMargin}, missingMrp=${isMissingMrp})`,
          },
        });
      });
    }
  }

  // Legacy orders & splits stay untouched with pricingVersion = 1
  const legacyOrderItems = await prisma.orderItem.count({ where: { pricingVersion: 1 } });
  const legacySplits = await prisma.vendorOrderSplit.count({ where: { pricingVersion: 1 } });

  console.log('--- Migration Report ---');
  console.log(`Total products scanned     : ${products.length}`);
  console.log(`Already migrated (skipped) : ${alreadyMigrated}`);
  console.log(`Products to migrate        : ${toMigrate}`);
  console.log(`Variants to backfill       : ${variantUpdates}`);
  console.log(`Low-margin (<10%) flagged  : ${lowMarginFlagged}`);
  console.log(`Missing MRP (set=selling)  : ${missingMrpCount}`);
  console.log(`Vendors with missing MRP   : ${vendorMissingMrpMap.size}`);
  console.log(`Legacy OrderItems (v1)     : ${legacyOrderItems} (untouched)`);
  console.log(`Legacy VendorSplits (v1)   : ${legacySplits} (untouched)`);
  console.log('------------------------\n');

  if (!isApply) {
    console.log('Dry-run complete. Re-run with --apply to write changes to DB.\n');
  } else {
    console.log('Real migration applied successfully!\n');
  }
}

main()
  .catch((err) => {
    console.error('Migration error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
