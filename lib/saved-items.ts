/**
 * What a customer keeps in their account: cart and wishlist.
 * Server only and deliberately not a "use server" file: callers must already know who is signed in.
 */
import { prisma } from "@/lib/prisma";
import { formatProduct } from "@/lib/formatters";
import { getCategoryMarginPct } from "@/lib/pricing-server";

export type SavedLine = { productId: string; variantId: string; quantity: number };
/** load: read only. merge: add this device's lines to the account. replace: this device's cart is the newest. */
export type CartMode = "load" | "merge" | "replace";

const MAX_LINES = 300;

function cleanLines(input: unknown): SavedLine[] {
  if (!Array.isArray(input)) return [];
  const byVariant = new Map<string, SavedLine>();
  for (const l of input.slice(0, MAX_LINES)) {
    const quantity = Math.floor(Number(l?.quantity));
    if (typeof l?.variantId !== "string" || !l.variantId || !(quantity > 0)) continue;
    byVariant.set(l.variantId, { productId: String(l.productId || ""), variantId: l.variantId, quantity: Math.min(quantity, 100000) });
  }
  return [...byVariant.values()];
}

/** Price margins, looked up once per kind of product. */
export function marginLookup() {
  const cache = new Map<string, number>();
  return async (p: { vendorId?: string | null; categoryId?: string | null; categorySlug?: string | null; commissionPct?: unknown }) => {
    const key = `${p.vendorId || ""}|${p.categoryId || ""}|${p.categorySlug || ""}|${p.commissionPct ?? ""}`;
    let margin = cache.get(key);
    if (margin === undefined) {
      margin = await getCategoryMarginPct(prisma, p.categoryId as never, p.categorySlug as never, p.vendorId as never, p.commissionPct as never);
      cache.set(key, margin);
    }
    return margin;
  };
}

/** Writes the cart and returns the option ids that do not exist here, so the device can keep those lines itself. */
export async function writeCart(userId: string, input: unknown, mode: "merge" | "replace"): Promise<{ count: number; unknown: string[] }> {
  const lines = cleanLines(input);
  const found = lines.length
    ? await prisma.productVariant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, select: { id: true, productId: true } })
    : [];
  const productOf = new Map(found.map((v) => [v.id, v.productId]));
  const known = lines.filter((l) => productOf.has(l.variantId));

  const count = await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({ where: { userId }, update: {}, create: { userId }, select: { id: true } });
    // One writer at a time per cart: quick taps on two devices must not mix.
    await tx.$queryRaw`SELECT id FROM "Cart" WHERE id = ${cart.id} FOR UPDATE`;
    const before = await tx.cartItem.findMany({ where: { cartId: cart.id }, select: { variantId: true, boxQuantity: true } });
    const had = new Map(before.map((i) => [i.variantId, i.boxQuantity]));
    if (mode === "replace") {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, variantId: { notIn: known.map((l) => l.variantId) } } });
    }
    const fresh = known.filter((l) => !had.has(l.variantId));
    if (fresh.length) {
      await tx.cartItem.createMany({
        data: fresh.map((l) => ({ cartId: cart.id, productId: productOf.get(l.variantId)!, variantId: l.variantId, boxQuantity: l.quantity })),
        skipDuplicates: true,
      });
    }
    for (const l of known) {
      const old = had.get(l.variantId);
      if (old === undefined) continue;
      // Merging takes the larger number, never the sum: logging in twice must not double the cart.
      const next = mode === "merge" ? Math.max(old, l.quantity) : l.quantity;
      if (next !== old) {
        await tx.cartItem.update({ where: { cartId_variantId: { cartId: cart.id, variantId: l.variantId } }, data: { boxQuantity: next } });
      }
    }
    return tx.cartItem.count({ where: { cartId: cart.id } });
  }, { timeout: 15000 });

  return { count, unknown: lines.filter((l) => !productOf.has(l.variantId)).map((l) => l.variantId) };
}

/** The account's cart with today's prices. Throws when it cannot be read: an empty answer must mean an empty cart. */
export async function readCart(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: { variant: { include: { product: { include: { variants: true, priceTiers: true } } } } },
      },
    },
  });
  const marginOf = marginLookup();
  const out = [];
  for (const item of cart?.items || []) {
    const product = formatProduct(item.variant.product, { marginPct: await marginOf(item.variant.product) });
    // The formatted option carries the current selling price (same as checkout) and the bulk prices.
    const v = item.variant as any;
    out.push({
      product,
      variant: product.variants.find((x) => x.id === item.variant.id) ?? {
        id: v.id,
        sku: v.sku,
        variantName: v.variantName || v.attributeValue || v.size,
        size: v.size,
        finish: v.finish,
        color: v.color,
        colorHex: v.colorHex,
        image: v.image,
        images: v.images,
        attributes: v.attributes,
        price: v.price ?? v.pricePerBox,
        pricePerBox: v.pricePerBox,
        pricePerSqft: v.pricePerSqft,
        sqftPerBox: v.sqftPerBox,
        stockBoxes: v.stockBoxes,
        active: v.active ?? true,
      },
      quantity: item.boxQuantity,
    });
  }
  return out;
}

/** Saved items that can be shown today, oldest first. Hidden ones stay saved and come back with the item. */
export async function readWishlist(userId: string) {
  const rows = await prisma.wishlistItem.findMany({
    where: {
      userId,
      product: { status: "active", approvalStatus: "approved", OR: [{ vendorId: null }, { vendor: { isOnline: true } }] },
    },
    orderBy: { createdAt: "asc" },
    take: MAX_LINES,
    include: {
      product: {
        include: {
          variants: true,
          attributes: true,
          priceTiers: true,
          vendor: { select: { id: true, businessName: true, status: true, isOnline: true } },
        },
      },
    },
  });
  const marginOf = marginLookup();
  const out = [];
  for (const r of rows) out.push(formatProduct(r.product, { marginPct: await marginOf(r.product) }));
  return out;
}

export async function addToWishlist(userId: string, input: unknown) {
  const ids = Array.isArray(input) ? [...new Set(input.filter((x): x is string => typeof x === "string" && !!x))].slice(0, MAX_LINES) : [];
  if (!ids.length) return;
  const real = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const exists = new Set(real.map((p) => p.id));
  const now = Date.now();
  // Keep the order they were saved in.
  await prisma.wishlistItem.createMany({
    data: ids.filter((id) => exists.has(id)).map((productId, i) => ({ userId, productId, createdAt: new Date(now + i) })),
    skipDuplicates: true,
  });
}

export async function removeFromWishlist(userId: string, input: unknown) {
  const ids = Array.isArray(input) ? input.filter((x): x is string => typeof x === "string").slice(0, MAX_LINES) : [];
  if (ids.length) await prisma.wishlistItem.deleteMany({ where: { userId, productId: { in: ids } } });
}

/** One call after login: puts this device's cart and wishlist into the account and gives back what the account holds. */
export async function syncSaved(userId: string, input: { cart?: unknown; cartMode?: unknown; wishlist?: unknown }) {
  let unknown: string[] = [];
  if (input.cartMode === "merge" || input.cartMode === "replace") {
    const sent = Array.isArray(input.cart) ? input.cart.length : 0;
    if (sent || input.cartMode === "replace") {
      const res = await writeCart(userId, input.cart, input.cartMode);
      unknown = res.unknown;
      const { recordCartChange } = await import("@/lib/cart-reminder-runner");
      await recordCartChange(userId, res.count).catch(() => {});
    }
  }
  await addToWishlist(userId, input.wishlist);
  const [cart, wishlist] = await Promise.all([readCart(userId), readWishlist(userId)]);
  return { cart, wishlist, unknown };
}
