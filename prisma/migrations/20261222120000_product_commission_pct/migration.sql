-- Per-product commission override. NULL = use the vendor's commission (or category margin).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "commissionPct" DECIMAL(5,2);
