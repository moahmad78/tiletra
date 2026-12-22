"use server";
import { denyUnlessSelf } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { formatProduct } from "@/lib/formatters";
import { getCategoryMarginPct } from "@/lib/pricing-server";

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

    // Find or create user cart
    let cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    });

    if (!cart) {
      cart = await prisma.cart.create({
        data: { userId: user.id },
      });
    }

    // Delete existing items and insert new items
    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    for (const item of items) {
      // Check if variant exists
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
      });
      if (variant) {
        await prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId: item.productId,
            variantId: item.variantId,
            boxQuantity: item.quantity,
          },
        });
      }
    }

    // Hook into cart reminder ladder (T6)
    try {
      const { recordCartChange } = await import("@/lib/cart-reminder-runner");
      await recordCartChange(user.id, items.length);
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

    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  include: {
                    variants: true,
                    priceTiers: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!cart || !cart.items) return [];

    const marginCache = new Map<string, number>();
    const lines = [];
    for (const item of cart.items) {
      const p = item.variant.product;
      const key = `${p.vendorId || ""}|${p.categoryId || ""}|${p.categorySlug || ""}|${p.commissionPct ?? ""}`;
      if (!marginCache.has(key)) {
        marginCache.set(key, await getCategoryMarginPct(prisma, p.categoryId, p.categorySlug, p.vendorId, p.commissionPct));
      }
      const product = formatProduct(p, { marginPct: marginCache.get(key)! });
      // Use the formatted variant so price = current selling price (same as checkout) and tiers are attached.
      const formattedVariant = product.variants.find((v) => v.id === item.variant.id);
      lines.push({ product, item, formattedVariant });
    }

    return lines.map(({ product, item, formattedVariant }) => ({
      product,
      variant: formattedVariant ?? {
        id: item.variant.id,
        sku: item.variant.sku,
        variantName: (item.variant as any).variantName || item.variant.attributeValue || item.variant.size,
        size: item.variant.size,
        finish: item.variant.finish as any,
        color: item.variant.color,
        colorHex: (item.variant as any).colorHex,
        image: item.variant.image,
        images: (item.variant as any).images,
        attributes: (item.variant as any).attributes,
        price: (item.variant as any).price ?? item.variant.pricePerBox,
        pricePerBox: item.variant.pricePerBox,
        pricePerSqft: item.variant.pricePerSqft,
        sqftPerBox: item.variant.sqftPerBox,
        stockBoxes: item.variant.stockBoxes,
        active: (item.variant as any).active ?? true,
      },
      quantity: item.boxQuantity,
    }));
  } catch (error) {
    console.error("Error fetching cart for user:", error);
    return [];
  }
}
