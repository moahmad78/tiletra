"use server";

import { prisma } from "@/lib/prisma";
import { sessionUserId } from "@/lib/action-guard";
import { cancelCartReminder } from "@/lib/cart-reminder-runner";

export interface MyReview { id: string; productId: string; name: string; image: string; rating: number; body: string; date: string; hidden: boolean }
export interface ToReview { productId: string; orderId: string; name: string; image: string; date: string }

/** The signed-in customer's own reviews, and delivered items still without one. */
export async function getMyReviews(): Promise<{ posted: MyReview[]; waiting: ToReview[] }> {
  const userId = await sessionUserId();
  if (!userId) return { posted: [], waiting: [] };
  const [reviews, orders] = await Promise.all([
    prisma.review.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { product: { select: { name: true, images: true } } } }),
    prisma.order.findMany({
      where: { userId, orderStatus: { in: ["Delivered", "DELIVERED", "delivered"] } },
      orderBy: { createdAt: "desc" }, take: 30,
      select: { id: true, createdAt: true, deliveredAt: true, items: { select: { productId: true, productName: true, image: true } } },
    }),
  ]);
  const done = new Set(reviews.map((r) => r.productId));
  const waiting: ToReview[] = [];
  for (const o of orders) for (const i of o.items) {
    if (!i.productId || done.has(i.productId)) continue;
    done.add(i.productId);
    waiting.push({ productId: i.productId, orderId: o.id, name: i.productName, image: i.image, date: (o.deliveredAt ?? o.createdAt).toISOString() });
  }
  return {
    waiting,
    posted: reviews.map((r) => ({
      id: r.id, productId: r.productId, name: r.product.name, image: Array.isArray(r.product.images) ? String(r.product.images[0] ?? "") : "",
      rating: r.rating, body: r.body || r.title || "", date: r.createdAt.toISOString(), hidden: r.status !== "PUBLISHED",
    })),
  };
}

export interface AlertChoices { offers: boolean; cart: boolean }

export async function getAlertChoices(): Promise<AlertChoices> {
  const userId = await sessionUserId();
  const p = userId ? await prisma.notificationPreference.findUnique({ where: { userId } }) : null;
  return { offers: p?.offersEnabled ?? true, cart: p?.cartRemindersEnabled ?? true };
}

export async function saveAlertChoices(c: AlertChoices): Promise<boolean> {
  const userId = await sessionUserId();
  if (!userId) return false;
  const data = { offersEnabled: !!c.offers, cartRemindersEnabled: !!c.cart };
  await prisma.notificationPreference.upsert({ where: { userId }, update: data, create: { userId, ...data } });
  if (!data.cartRemindersEnabled) await cancelCartReminder(userId);
  return true;
}
