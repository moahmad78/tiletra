import { getDiscountPercent } from "./pricing";
import { Product, ProductVariant } from "../types";

/** Price of one unit, by the same rule the server uses for the order. Every screen takes it from here. */
export function unitPrice(product?: Partial<Product> | null, variant?: ProductVariant | null): number {
  const v = variant as any;
  const fromVariant =
    Number(v?.price || v?.pricePerBox || 0) ||
    (v?.pricePerSqft ? Number(v.pricePerSqft) * (Number(v.sqftPerBox) || 1) : 0);
  return fromVariant || Number(product?.pricePerSqft) || 0;
}

/** The option shown before the customer picks one: the lowest priced, so the list, item page and cart agree. */
export function firstVariant(product?: Partial<Product> | null): ProductVariant | null {
  const all = (product?.variants || []) as ProductVariant[];
  return all.reduce<ProductVariant | null>(
    (best, v) => (!best || unitPrice(product, v) < unitPrice(product, best) ? v : best),
    null
  );
}

/** Discount % on the price shown for the item, from its MRP. 0 when there is no real MRP above the price. */
export function discountOf(product: Partial<Product>): number {
  const variant = firstVariant(product);
  return getDiscountPercent(Number((variant as any)?.mrp ?? product.mrp ?? 0), unitPrice(product, variant));
}
