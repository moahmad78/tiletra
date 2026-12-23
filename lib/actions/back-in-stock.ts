"use server";

import { prisma } from "@/lib/prisma";
import { sessionUserId } from "@/lib/action-guard";

/**
 * "Notify me" on a sold-out item. The stock automation (lib/product-automation-triggers.ts) alerts everyone
 * who has the product in WishlistItem, so that is where the request is kept.
 */
export async function notifyWhenBack(productId: string): Promise<{ ok: boolean; needsLogin?: boolean }> {
  const userId = await sessionUserId();
  if (!userId) return { ok: false, needsLogin: true };
  if (typeof productId !== "string" || !productId) return { ok: false };
  try {
    const waiting = await prisma.wishlistItem.findFirst({ where: { userId, productId }, select: { id: true } });
    if (!waiting) await prisma.wishlistItem.create({ data: { userId, productId } });
    return { ok: true };
  } catch (e) {
    console.error("Could not save the back-in-stock request:", e);
    return { ok: false };
  }
}
