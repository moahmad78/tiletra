"use server";

import { sessionUserId } from "@/lib/action-guard";
import { addToWishlist, removeFromWishlist, syncSaved, type CartMode, type SavedLine } from "@/lib/saved-items";

/** ok is false when nobody (or somebody else) is signed in, so the page never mistakes that for an empty cart. */
export async function syncMySaved(userId: string, input: { cart: SavedLine[]; cartMode: CartMode; wishlist: string[] }) {
  const me = await sessionUserId();
  if (!me || me !== userId) return { ok: false as const };
  try {
    return { ok: true as const, ...(await syncSaved(me, input)) };
  } catch (e) {
    console.error("Could not sync the saved cart and wishlist:", e);
    return { ok: false as const };
  }
}

export async function changeMyWishlist(userId: string, productIds: string[], saved: boolean) {
  const me = await sessionUserId();
  if (!me || me !== userId) return { ok: false };
  try {
    await (saved ? addToWishlist(me, productIds) : removeFromWishlist(me, productIds));
    return { ok: true };
  } catch (e) {
    console.error("Could not save the wishlist:", e);
    return { ok: false };
  }
}
