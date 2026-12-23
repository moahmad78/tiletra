"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import type { Product } from "@/lib/data/products";
import { getProductPriceInfo } from "@/lib/formatters";
import { useWishlistStore } from "@/lib/wishlist-store";
import { isLowStock, isSoldOut } from "@/lib/stock";
import { SafeImage } from "@/components/ui/SafeImage";
import CartControl, { useMounted } from "@/components/fresh/CartControl";
import { cn } from "@/lib/utils";

/** The one product card of the shop. */
export default function CompactProductCard({ product, className, priority = false }: { product: Product; className?: string; priority?: boolean }) {
  const mounted = useMounted();
  const saved = useWishlistStore((s) => s.items.some((p) => p.id === product.id));
  const toggle = useWishlistStore((s) => s.toggleWishlist);
  const variant = product.variants[0];
  const price = getProductPriceInfo(product, null);
  const href = `/product/${product.slug}`;
  const soldOut = product.variants.length > 0 && product.variants.every(isSoldOut);
  const on = mounted && saved;

  return (
    <article className={cn("fx f-p", className)}>
      <Link href={href} className="f-ph1" tabIndex={-1} aria-hidden="true" prefetch={false}>
        <SafeImage src={product.images?.[0]} variantSize={400} alt="" fill priority={priority} className="object-cover" sizes="(max-width: 767px) 33vw, 300px" />
      </Link>
      {soldOut ? <span className="f-hur f-gone1">Sold out</span> : isLowStock(variant) && <span className="f-hur"><i>Hurry up</i><b>Limited stock</b></span>}
      <button type="button" className="f-heart" aria-label={`Save ${product.name}`} aria-pressed={on} onClick={() => toggle(product)}><Heart className="f-i" /></button>
      <div className="f-in">
        <Link href={href} className="f-nm" prefetch={false}><h3>{product.name}</h3></Link>
        <div className="f-row">
          <div>
            <div className="f-pr notranslate" translate="no">{price.formattedPrice} {price.unitSuffix && <small>/{price.unitSuffix}</small>}</div>
            {price.formattedMrp && price.discountPercent > 0 && <div className="f-was"><s>{price.formattedMrp}</s> <b>{price.discountPercent}% off</b></div>}
          </div>
          {variant && !soldOut && <span className="f-ctl"><CartControl product={product} variant={variant} /></span>}
        </div>
      </div>
    </article>
  );
}
