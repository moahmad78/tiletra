import { create } from "zustand";

/** What happened; the strip picks its words and its button from this. */
export type ToastKind = "cart" | "cartLess" | "cartRemoved" | "wishlist" | "wishlistRemoved";

interface CartToastState {
  kind: ToastKind;
  visible: boolean;
  name: string;
  image: string | null;
  /** How many are in the cart now. */
  quantity: number;
}

export const useCartToastStore = create<CartToastState>(() => ({ kind: "cart", visible: false, name: "", image: null, quantity: 0 }));

let timer: ReturnType<typeof setTimeout> | null = null;

export function hideCartToast() {
  if (timer) clearTimeout(timer);
  timer = null;
  useCartToastStore.setState({ visible: false });
}

/** Same as the website: slides up for 3 seconds with the item's picture and a way to the cart. */
export function showCartToast(name: string, image?: string | null, kind: ToastKind = "cart", quantity = 0) {
  if (timer) clearTimeout(timer);
  useCartToastStore.setState({ kind, visible: true, name, image: image || null, quantity });
  timer = setTimeout(hideCartToast, 3000);
}

/** Strip for a plus or minus on something already in the cart. */
export function showQuantityToast(name: string, image: string | null | undefined, before: number, after: number) {
  showCartToast(name, image, after <= 0 ? "cartRemoved" : after < before ? "cartLess" : "cart", Math.max(after, 0));
}
