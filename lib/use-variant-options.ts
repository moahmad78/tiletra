"use client";

import { useMemo } from "react";
import type { Product, ProductVariant } from "@/lib/data/products";
import { resolveColour } from "@/lib/colours";
import { resolveColorHex } from "@/lib/catalog";
import { isSoldOut } from "@/lib/stock";

const same = (a?: string | null, b?: string | null) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
const real = (x?: string | null) => (x && !/^(standard|default|none)$/i.test(x.trim()) ? x.trim() : "");
const once = (list: string[]) => list.filter((x, i) => x && list.findIndex((y) => same(x, y)) === i);
// An item sold only by colour keeps the colour's name here too: that is not a second choice.
const sizeOf = (v: ProductVariant) => (v.attributeValue && !same(v.attributeValue, v.color) ? v.attributeValue : v.size);

export interface Option {
  label: string;
  /** What choosing it leads to; missing when that combination is not sold. */
  target?: ProductVariant;
  on: boolean;
  soldOut: boolean;
  hex?: string;
}

/** Heading above the size choices, from what the product is sold by. */
function sizeHeading(product: Product): string {
  const own = product.variants.find((v) => v.attributeLabel && !/^colou?r$/i.test(v.attributeLabel))?.attributeLabel;
  if (own) return own;
  const unit = product.unitOfSale?.toLowerCase() || "";
  const cat = product.categorySlug?.toLowerCase() || "";
  if (["litre", "liter", "can"].includes(unit) || cat.includes("paint")) return "Volume";
  if (["kg", "gram"].includes(unit) || /adhesive|cement|putty|grout/.test(cat)) return "Weight";
  if (unit === "pack") return "Pack";
  return "Size";
}

/** Colour and size choices of a product, each knowing which variant it selects. */
export function useVariantOptions(product: Product, chosen: ProductVariant) {
  return useMemo(() => {
    const all = product.variants || [];
    const live = all.filter((v) => v.active !== false);
    const colours = once(all.map((v) => real(v.color)));
    const sizes = once(all.map((v) => real(sizeOf(v))));
    const both = colours.length > 1 && sizes.length > 1;

    const colour: Option[] = colours.length > 1 || (colours.length === 1 && sizes.length > 1)
      ? colours.map((label) => {
          const mine = live.filter((v) => same(v.color, label));
          const target = mine.find((v) => same(sizeOf(v), sizeOf(chosen))) || mine[0];
          const any = all.find((v) => same(v.color, label));
          return { label, target, on: same(chosen.color, label), soldOut: isSoldOut(target), hex: any?.colorHex || resolveColour(label).hexCode || resolveColorHex(label) || "#808080" };
        })
      : [];

    let size: Option[] = [];
    if (both || sizes.length > 1) {
      size = sizes.map((label) => {
        const mine = live.filter((v) => same(sizeOf(v), label));
        const target = both ? mine.find((v) => same(v.color, chosen.color)) : mine[0];
        return { label, target, on: same(sizeOf(chosen), label), soldOut: isSoldOut(target) };
      });
    } else if (all.length > 1 && colours.length <= 1) {
      // Neither colour nor size tells these apart: list the variants by name.
      size = all.map((v) => ({ label: v.variantName || sizeOf(v) || v.finish, target: v.active === false ? undefined : v, on: v.id === chosen.id, soldOut: isSoldOut(v) }));
    }
    return { colour, size, heading: sizeHeading(product) };
  }, [product, chosen]);
}
