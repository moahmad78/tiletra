"use client";

/** Keeps the cart and wishlist in the customer's account, so they come back after login on any device. */
import { useCartStore, type CartItem } from "@/lib/cart-store";
import { useWishlistStore } from "@/lib/wishlist-store";
import { useAuthStore } from "@/lib/auth-store";
import { syncMySaved } from "@/lib/actions/saved";
import { markSaved, resetSavedMeta, savedMeta, setSavedMeta } from "@/lib/saved-meta";

const FRESH_MS = 60 * 1000;
let running: Promise<void> | null = null;

const lines = (items: CartItem[]) => items.map((i) => ({ productId: i.product.id, variantId: i.variant.id, quantity: i.quantity }));

/** Brings this browser and the account together. Does nothing for guests, or when it just ran. */
export function syncSavedNow(): Promise<void> {
  running ??= run().catch((e) => console.error("Could not sync cart and wishlist:", e)).finally(() => { running = null; });
  return running;
}

async function run() {
  for (let round = 0; round < 3; round++) {
    const { user, isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated || !user?.id || user.id.startsWith("usr-")) return;
    const me = user.id;
    const meta = savedMeta();
    const mine = meta.owner === me;
    if (mine && !meta.cart && !meta.wish && Date.now() - (meta.at || 0) < FRESH_MS) return;

    if (meta.owner && !mine) {
      // Somebody else's things from this browser: never add them to this account.
      useCartStore.setState({ items: [], buyNowItem: null });
      useWishlistStore.setState({ items: [] });
      resetSavedMeta();
    }
    const cart = useCartStore.getState().items;
    const wish = useWishlistStore.getState().items;
    const res = await syncMySaved(me, {
      cart: lines(cart),
      cartMode: !mine ? "merge" : meta.cart ? "replace" : "load",
      wishlist: !mine || meta.wish ? wish.map((p) => p.id) : [],
    });
    if (!res.ok || useAuthStore.getState().user?.id !== me) return;
    // Something changed here while we were asking: go again with the newer version.
    if (useCartStore.getState().items !== cart || useWishlistStore.getState().items !== wish) {
      if (mine) setSavedMeta({ cart: savedMeta().cart || "again" });
      continue;
    }
    const kept = cart.filter((i) => res.unknown.includes(i.variant.id));
    useCartStore.setState({ items: [...(res.cart as CartItem[]), ...kept] });
    useWishlistStore.setState({ items: res.wishlist });
    setSavedMeta({ owner: me, at: Date.now() });
    markSaved("cart", meta.cart);
    markSaved("wish", meta.wish);
    return;
  }
}

/** Logging out empties this browser only; the account keeps everything. */
export function forgetSavedHere() {
  useCartStore.setState({ items: [], buyNowItem: null });
  useWishlistStore.setState({ items: [] });
  resetSavedMeta();
}
