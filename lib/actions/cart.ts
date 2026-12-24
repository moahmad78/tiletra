"use server";
import { denyUnlessSelf } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { readCart, writeCart } from "@/lib/saved-items";

export async function syncCartToDb(
  userId: string,
  items: { productId: string; variantId: string; quantity: number }[]
) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  try {
    if (!userId) return { success: false, error: "No userId provided" };

    // Verify user exists in DB to prevent foreign key error
    let user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      // Check if userId is a phone number or create a guest user record
      const cleanPhone = userId.replace(/\D/g, "");
      if (cleanPhone.length === 10) {
        user = await prisma.user.upsert({
          where: { phone: cleanPhone },
          update: {},
          create: {
            phone: cleanPhone,
            role: "customer",
          },
        });
      }
    }

    if (!user) {
      return { success: false, error: "Valid user account required to sync cart" };
    }

    const { count } = await writeCart(user.id, items, "replace");

    // Hook into cart reminder ladder (T6)
    try {
      const { recordCartChange } = await import("@/lib/cart-reminder-runner");
      await recordCartChange(user.id, count);
    } catch (reminderErr) {
      console.warn("[syncCartToDb] Error updating cart reminder state:", reminderErr);
    }

    return { success: true };
  } catch (error: any) {
    console.error("Error syncing cart to DB:", error);
    return { success: false, error: error?.message || "Failed to sync cart" };
  }
}

export async function getCartForUser(userId: string) {
  if (await denyUnlessSelf(userId)) return [] as never;
  try {
    if (!userId) return [];

    return await readCart(userId);
  } catch (error) {
    console.error("Error fetching cart for user:", error);
    return [];
  }
}
