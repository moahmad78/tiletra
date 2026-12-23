"use client";

import { useSyncExternalStore } from "react";
import { Plus } from "lucide-react";
import type { Product, ProductVariant } from "@/lib/data/products";
import { useCartStore } from "@/lib/cart-store";
import { showCartToast } from "@/lib/cart-toast-store";
import { HURRY, isLowStock } from "@/lib/stock";

const never = () => () => {};
/** False while the server's page is taking over, so the saved cart cannot clash with it. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

export const photoOf = (product: Product, variant?: ProductVariant | null) => variant?.image || variant?.images?.[0] || product.images?.[0] || null;

/** Quantity of one cart line. Going below one takes it out of the cart. */
export function CartStepper({ product, variant }: { product: Product; variant: ProductVariant }) {
  const count = useCartStore((s) => s.items.find((i) => i.variant.id === variant.id)?.quantity ?? 0);
  const set = useCartStore((s) => s.updateQuantity);
  return (
    <div className="f-qty" role="group" aria-label={`${product.name} in cart`}>
      <button type="button" onClick={() => set(variant.id, count - 1)} aria-label={count > 1 ? "One less" : "Remove"}>−</button>
      <output>{count}</output>
      <button
        type="button"
        aria-label="One more"
        onClick={() => { set(variant.id, count + 1); showCartToast(product.name, count + 1, isLowStock(variant) ? HURRY : `${count + 1} in cart`, photoOf(product, variant)); }}
      >+</button>
    </div>
  );
}

/** Plus button that turns into the quantity control once the item is in the cart. */
export default function CartControl({ product, variant }: { product: Product; variant: ProductVariant }) {
  const mounted = useMounted();
  const inCart = useCartStore((s) => s.items.some((i) => i.variant.id === variant.id));
  const add = useCartStore((s) => s.addItem);
  if (mounted && inCart) return <CartStepper product={product} variant={variant} />;
  return (
    <button
      type="button"
      className="f-add"
      aria-label={`Add ${product.name} to cart`}
      onClick={() => { add(product, variant, 1); showCartToast(product.name, 1, isLowStock(variant) ? HURRY : undefined, photoOf(product, variant)); }}
    >
      <Plus className="f-i" />
    </button>
  );
}
