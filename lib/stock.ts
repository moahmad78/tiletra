import type { ProductVariant } from "@/lib/data/products";

/** Below this many pieces shoppers see "Hurry up". The number itself is never shown. */
const LOW_STOCK_BELOW = 5;

export const HURRY = "Hurry up, limited stock";

type Stock = Pick<ProductVariant, "stockBoxes" | "inStock" | "allowBackorders">;

export function isSoldOut(v?: Stock | null): boolean {
  return !!v && !v.allowBackorders && Number(v.stockBoxes) <= 0;
}

/** The option a page or card opens with: one that is on sale and in stock, the shop's main one first. */
export function firstChoice(variants?: ProductVariant[]): ProductVariant | undefined {
  const all = variants || [];
  const live = all.filter((v) => v.active !== false);
  const pool = live.length ? live : all;
  const ready = pool.filter((v) => !isSoldOut(v));
  return ready.find((v) => v.isDefault) || ready[0] || pool.find((v) => v.isDefault) || pool[0];
}

export function isLowStock(v?: Stock | null): boolean {
  if (!v) return false;
  const left = Number(v.stockBoxes);
  return left > 0 && left < LOW_STOCK_BELOW;
}
