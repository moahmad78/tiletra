"use client";

import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import { lineTotal, lineUnitPrice, type CartItem } from "@/lib/cart-store";
import { CartStepper, photoOf } from "@/components/fresh/CartControl";
import { HURRY, isLowStock } from "@/lib/stock";
import { rs } from "@/lib/money";
import { getProductPriceInfo } from "@/lib/formatters";

/** "box", "bag" and so on. */
export const unitOf = (i: CartItem) => getProductPriceInfo(i.product, i.variant).unitSuffix || "";

/** The chosen size, colour and finish, without the "Standard" and "Default" placeholders. */
export function choiceOf({ variant: v }: Pick<CartItem, "variant">): string {
  return [v.attributeValue || v.size, v.color, v.finish].filter((x) => x && !/^(standard|default)$/i.test(x)).filter((x, i, a) => a.indexOf(x) === i).join(", ");
}

/** One cart line. `edit` shows the quantity control, otherwise the quantity is plain text (for the bill). */
export function CartLine({ item, edit = false }: { item: CartItem; edit?: boolean }) {
  const { product, variant, quantity } = item;
  const photo = photoOf(product, variant);
  const unit = unitOf(item);
  const each = rs(lineUnitPrice(item)) + (unit ? ` /${unit}` : "");
  return (
    <div className="f-ln">
      <Link href={`/product/${product.slug}`} className="f-th2" tabIndex={-1} aria-hidden="true">
        <SafeImage src={photo || ""} variantSize={400} alt="" width={76} height={76} />
      </Link>
      <div className="f-g">
        {edit ? <Link href={`/product/${product.slug}`}><b>{product.name}</b></Link> : <b>{product.name}</b>}
        <small>
          {edit ? [choiceOf(item), each].filter(Boolean).join(", ") : `${quantity} × ${each}`}
          {edit && isLowStock(variant) && <span className="f-hurry">{HURRY}</span>}
        </small>
      </div>
      {edit && <span className="f-ctl"><CartStepper product={product} variant={variant} /></span>}
      <b className="f-num">{rs(lineTotal(item))}</b>
    </div>
  );
}
