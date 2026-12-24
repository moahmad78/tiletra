"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product, ProductVariant } from "@/lib/data/products";
import { useAuthStore } from "@/lib/auth-store";
import { syncCartToDb } from "@/lib/actions/cart";
import { markChanged, markSaved, savedMeta } from "@/lib/saved-meta";
import { unitPriceForQty } from "@/lib/tier-pricing";

export type CartItem = {
  product: Product;
  variant: ProductVariant;
  quantity: number; // in boxes
};

type CartState = {
  items: CartItem[];
  buyNowItem: CartItem | null;
  isOpen: boolean;

  // Actions
  addItem: (product: Product, variant: ProductVariant, quantity?: number) => void;
  removeItem: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  setBuyNowItem: (item: CartItem | null) => void;
  clearBuyNowItem: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  setItems: (items: CartItem[]) => void;
  /** Puts today's price, photo and stock on saved lines, so the shopper sees what the server will charge. */
  refreshLines: () => Promise<void>;

  // Computed helpers (called as functions)
  getTotalItems: () => number;
  getTotalBoxes: () => number;
  getSubtotal: () => number;
  getTotalSqft: () => number;
  getTotalWeightKg: () => number;
};

/** Base unit price of a cart line (what checkout validates against). */
export function lineBaseUnitPrice(item: Pick<CartItem, "variant">): number {
  return Number(item.variant.pricePerBox ?? item.variant.price ?? 0) || 0;
}

/** Unit price after quantity tiers — the price the server will charge for this line. */
export function lineUnitPrice(item: Pick<CartItem, "variant" | "quantity">): number {
  return unitPriceForQty(lineBaseUnitPrice(item), item.variant.tierPrices, item.quantity);
}

export function lineTotal(item: Pick<CartItem, "variant" | "quantity">): number {
  return lineUnitPrice(item) * item.quantity;
}

let waiting: CartItem[] | null = null;
let sending = false;

/** Saves the cart to the account, one request at a time and always the newest version. Guest carts stay here. */
const triggerDbSync = async (items: CartItem[]) => {
  const { isAuthenticated, user } = useAuthStore.getState();
  if (!isAuthenticated || !user?.id || user.id.startsWith("usr-")) return;
  let token = markChanged("cart");
  if (savedMeta().owner !== user.id) {
    // Not joined with the account yet: saving now would wipe what is kept there.
    void import("@/lib/saved-sync").then((m) => m.syncSavedNow());
    return;
  }
  waiting = items;
  if (sending) return;
  sending = true;
  try {
    while (waiting) {
      const now: CartItem[] = waiting;
      waiting = null;
      token = savedMeta().cart || token;
      const res = await syncCartToDb(user.id, now.map((i) => ({ productId: i.product.id, variantId: i.variant.id, quantity: i.quantity })));
      if (res?.success) markSaved("cart", token);
    }
  } catch (err) {
    console.error("Failed to sync cart with database:", err);
  } finally {
    sending = false;
  }
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      buyNowItem: null,
      isOpen: false,

      addItem: (product, variant, quantity = 1) => {
        set((state) => {
          const existing = state.items.find((i) => i.variant.id === variant.id);
          let newItems: CartItem[];
          if (existing) {
            newItems = state.items.map((i) =>
              i.variant.id === variant.id
                ? { ...i, quantity: i.quantity + quantity }
                : i
            );
          } else {
            newItems = [...state.items, { product, variant, quantity }];
          }
          triggerDbSync(newItems);
          return { items: newItems };
        });
      },

      removeItem: (variantId) => {
        set((state) => {
          const newItems = state.items.filter((i) => i.variant.id !== variantId);
          triggerDbSync(newItems);
          return { items: newItems };
        });
      },

      updateQuantity: (variantId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(variantId);
          return;
        }
        set((state) => {
          const newItems = state.items.map((i) =>
            i.variant.id === variantId ? { ...i, quantity } : i
          );
          triggerDbSync(newItems);
          return { items: newItems };
        });
      },

      clearCart: () => {
        set({ items: [] });
        triggerDbSync([]);
      },

      setBuyNowItem: (item) => {
        set({ buyNowItem: item });
      },

      clearBuyNowItem: () => {
        set({ buyNowItem: null });
      },

      setItems: (items) => {
        set({ items });
        triggerDbSync(items);
      },

      refreshLines: async () => {
        const { items, buyNowItem } = get();
        const ids = [...new Set([...items, ...(buyNowItem ? [buyNowItem] : [])].map((i) => i.product.id))];
        if (!ids.length) return;
        const { getProductById } = await import("@/lib/actions/products");
        const found = await Promise.all(ids.map((id) => getProductById(id).catch(() => null)));
        const fresh = new Map(found.filter((p) => p !== null).map((p) => [p.id, p]));
        const renew = (i: CartItem): CartItem => {
          const product = fresh.get(i.product.id);
          const variant = product?.variants.find((v) => v.id === i.variant.id);
          return product && variant ? { ...i, product, variant } : i;
        };
        set((s) => ({ items: s.items.map(renew), buyNowItem: s.buyNowItem && renew(s.buyNowItem) }));
      },

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),

      getTotalItems: () => get().items.length,
      getTotalBoxes: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
      getSubtotal: () => get().items.reduce((sum, i) => sum + lineTotal(i), 0),
      getTotalSqft: () =>
        get().items.reduce(
          (sum, i) => sum + i.variant.sqftPerBox * i.quantity,
          0
        ),
      getTotalWeightKg: () =>
        get().items.reduce((sum, i) => {
          const vWeight = (i.variant as any)?.weightKg;
          const pWeight = (i.product as any)?.weightKg;
          const defaultWeight =
            i.product.categorySlug?.includes("tile") || i.product.categorySlug?.includes("stone")
              ? 12.0
              : i.product.categorySlug?.includes("plywood") || i.product.categorySlug?.includes("board")
              ? 18.0
              : i.product.categorySlug?.includes("paint")
              ? 4.5
              : 2.0;
          const weight = vWeight ?? pWeight ?? defaultWeight;
          return sum + weight * i.quantity;
        }, 0),
    }),
    {
      name: "intrihub-cart",
      partialize: (state) => ({ items: state.items, buyNowItem: state.buyNowItem }),
    }
  )
);
