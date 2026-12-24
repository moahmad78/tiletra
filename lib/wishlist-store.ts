"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/lib/data/products";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/auth-store";
import { changeMyWishlist } from "@/lib/actions/saved";
import { markChanged, markSaved, savedMeta } from "@/lib/saved-meta";

/** Saves a wishlist change to the account. Guests keep theirs in this browser until they log in. */
const save = async (productIds: string[], saved: boolean) => {
  const { isAuthenticated, user } = useAuthStore.getState();
  if (!productIds.length || !isAuthenticated || !user?.id || user.id.startsWith("usr-")) return;
  const token = markChanged("wish");
  try {
    if (savedMeta().owner !== user.id) return void (await (await import("@/lib/saved-sync")).syncSavedNow());
    const res = await changeMyWishlist(user.id, productIds, saved);
    if (res.ok) markSaved("wish", token);
  } catch (e) {
    console.error("Could not save the wishlist:", e);
  }
};

type WishlistState = {
  items: Product[];
  toggleWishlist: (product: Product) => void;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
};

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      items: [],

      toggleWishlist: (product) => {
        const isIn = get().items.some((p) => p.id === product.id);
        if (isIn) {
          set((s) => ({ items: s.items.filter((p) => p.id !== product.id) }));
          void save([product.id], false);
          toast("Removed from wishlist", { icon: "💔" });
        } else {
          set((s) => ({ items: [...s.items, product] }));
          void save([product.id], true);
          toast.success("Added to wishlist!", { icon: "❤️" });
        }
      },

      isWishlisted: (productId) => get().items.some((p) => p.id === productId),

      clearWishlist: () => {
        const ids = get().items.map((p) => p.id);
        set({ items: [] });
        void save(ids, false);
      },
    }),
    {
      name: "intrihub-wishlist",
    }
  )
);
