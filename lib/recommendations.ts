"use client";

import { products, type Product } from "@/lib/data/products";

const RECENTLY_VIEWED_KEY = "intrihub-recently-viewed";

const MAX_RECENT = 12;

/** Remembers a viewed product, card data included, so rows can show it without another request. */
export function trackProductView(product: Product) {
  if (typeof window === "undefined") return;
  try {
    const { id, name, slug, categorySlug, categoryName, description, material, unitOfSale, mrp } = product;
    const card = { id, name, slug, categorySlug, categoryName, description: description?.slice(0, 80) || "", material, unitOfSale, mrp, hasVariants: product.hasVariants, images: product.images?.slice(0, 1) || [], variants: product.variants } as Product;
    const rest = getRecentlyViewed(id, MAX_RECENT);
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify([card, ...rest].slice(0, MAX_RECENT)));
  } catch (e) {
    console.error("Failed to track product view", e);
  }
}

/** Products this browser looked at last, newest first. Older saves held only ids: those are skipped. */
export function getRecentlyViewed(currentProductId?: string, limit = 6): Product[] {
  if (typeof window === "undefined") return [];
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((p): p is Product => !!p && typeof p === "object" && !!p.id && Array.isArray(p.variants) && p.id !== currentProductId).slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * "You May Also Like" recommendation logic:
 * Same category + similar finish/material, excluding current product
 */
export function getYouMayAlsoLike(product: Product, limit = 4, productCatalog: Product[] = products): Product[] {
  // First match same category
  const sameCategory = productCatalog.filter(
    (p) => p.categorySlug === product.categorySlug && p.id !== product.id
  );

  if (sameCategory.length >= limit) {
    return sameCategory.slice(0, limit);
  }

  // Fallback to same material
  const sameMaterial = productCatalog.filter(
    (p) => p.material === product.material && p.id !== product.id && !sameCategory.includes(p)
  );

  return [...sameCategory, ...sameMaterial, ...productCatalog.filter((p) => p.id !== product.id)].slice(
    0,
    limit
  );
}


/** What goes with what: goods of the first kind are laid, fixed or finished with goods of the second. */
const GOES_WITH: [RegExp, RegExp][] = [
  [/tile|granite|marble|stone/i, /adhesive|grout/i],
  [/adhesive|grout/i, /tile|granite/i],
  [/ply|laminate|board|door/i, /hinge|channel|handle|screw|fevicol|hardware/i],
  [/paint/i, /putty|primer|roller|brush/i],
  [/cement/i, /sand|aggregate/i],
];

/** One product people need along with this one, or null when the catalogue has no real match. */
export function getFrequentlyBoughtTogether(product: Product, catalog: Product[]): Product | null {
  const kind = `${product.name} ${product.categoryName}`;
  const want = GOES_WITH.find(([a]) => a.test(kind))?.[1];
  if (!want) return null;
  return catalog.find((p) => p.id !== product.id && want.test(p.name) && p.categorySlug !== product.categorySlug && p.variants.some((v) => v.stockBoxes > 0)) || null;
}

/**
 * Cart cross-sells: Products not yet in the cart
 */
export function getCartAddons(cartProductIds: string[], limit = 4, productCatalog: Product[] = products): Product[] {
  return productCatalog.filter((p) => !cartProductIds.includes(p.id)).slice(0, limit);
}
