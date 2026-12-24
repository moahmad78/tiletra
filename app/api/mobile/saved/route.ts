import { NextRequest } from "next/server";
import { getAuthenticatedMobileUser, mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { addToWishlist, removeFromWishlist, syncSaved } from "@/lib/saved-items";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/** After login or on opening the app. Body: { cart, cartMode: "load" | "merge" | "replace", wishlist } */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedMobileUser(req);
    if (!user) return mobileApiResponse({ success: false, error: "Unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    return mobileApiResponse({ success: true, ...(await syncSaved(user.id, body || {})) });
  } catch (err) {
    console.error("Mobile saved sync error:", err);
    return mobileApiResponse({ success: false, error: "Could not load your saved items" }, 500);
  }
}

/** Adds or removes wishlist items. Body: { productIds: string[], saved: boolean } */
export async function PATCH(req: NextRequest) {
  try {
    const user = await getAuthenticatedMobileUser(req);
    if (!user) return mobileApiResponse({ success: false, error: "Unauthorized" }, 401);
    const { productIds, saved } = await req.json().catch(() => ({}));
    await (saved ? addToWishlist(user.id, productIds) : removeFromWishlist(user.id, productIds));
    return mobileApiResponse({ success: true });
  } catch (err) {
    console.error("Mobile wishlist error:", err);
    return mobileApiResponse({ success: false, error: "Could not save the wishlist" }, 500);
  }
}
