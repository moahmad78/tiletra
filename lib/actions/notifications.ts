"use server";
import { denyUnlessSelf, denyUnlessStaff } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { safeRevalidate } from "@/lib/formatters";

// =========================================================================
// 1. ADMIN NOTIFICATIONS
// =========================================================================

export async function getAdminNotifications(limit = 15) {
  if (await denyUnlessStaff()) return [] as never;
  try {
    const notifications = await prisma.adminNotification.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return notifications;
  } catch (error) {
    console.error("Error fetching admin notifications:", error);
    return [];
  }
}

export async function getUnreadAdminNotificationCount() {
  if (await denyUnlessStaff()) return 0 as never;
  try {
    const count = await prisma.adminNotification.count({
      where: { isRead: false },
    });
    return count;
  } catch (error) {
    console.error("Error counting unread notifications:", error);
    return 0;
  }
}

export async function markAdminNotificationAsRead(id: string) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    await prisma.adminNotification.update({
      where: { id },
      data: { isRead: true },
    });
    safeRevalidate("/admin");
    return { success: true };
  } catch (error: any) {
    console.error("Error marking notification as read:", error);
    return { success: false, error: error?.message };
  }
}

export async function markAllAdminNotificationsAsRead() {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    await prisma.adminNotification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    safeRevalidate("/admin");
    return { success: true };
  } catch (error: any) {
    console.error("Error marking all notifications as read:", error);
    return { success: false, error: error?.message };
  }
}

// =========================================================================
// 2. CUSTOMER NOTIFICATIONS (Strictly Scoped by userId)
// =========================================================================

/** Order number written in an alert, for example "Order #IH-1234 Confirmed!". */
function orderIdIn(n: { title: string; message: string; link: string | null }): string | null {
  const inLink = n.link?.match(/\/account\/orders\/([\w-]+)|[?&](?:order|orderId|id)=([\w-]+)/);
  return inLink?.[1] || inLink?.[2] || `${n.title} ${n.message}`.match(/#([\w-]{4,})/)?.[1] || null;
}

const productSlugIn = (link: string | null) => link?.match(/\/product\/([^/?#]+)/)?.[1] || null;

/** Photos of the ordered items (or of the product) each alert is about. */
async function photosForAlerts(userId: string, alerts: { id: string; title: string; message: string; link: string | null }[]) {
  const orderIds = [...new Set(alerts.map(orderIdIn).filter((x): x is string => !!x))];
  const slugs = [...new Set(alerts.map((n) => productSlugIn(n.link)).filter((x): x is string => !!x))];
  const [orders, products] = await Promise.all([
    orderIds.length
      ? prisma.order.findMany({
          where: { id: { in: orderIds }, userId },
          select: { id: true, items: { select: { image: true, product: { select: { images: true } } }, take: 5 } },
        })
      : [],
    slugs.length ? prisma.product.findMany({ where: { slug: { in: slugs } }, select: { slug: true, images: true } }) : [],
  ]);
  const byOrder = new Map(orders.map((o) => [o.id, [...new Set(o.items.map((i) => i.image || i.product?.images?.[0] || "").filter(Boolean))]]));
  const bySlug = new Map(products.map((p) => [p.slug, p.images.slice(0, 1)]));
  return new Map(alerts.map((n) => [n.id, byOrder.get(orderIdIn(n) || "") || bySlug.get(productSlugIn(n.link) || "") || []]));
}

export async function getCustomerNotifications(userId: string, limit = 20) {
  if (await denyUnlessSelf(userId)) return [] as never;
  if (!userId || typeof userId !== "string") return [];
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    // The alerts matter more than their photos: without photos the list still shows.
    const photos = await photosForAlerts(userId, notifications).catch(() => new Map<string, string[]>());
    return notifications.map((n) => ({
      images: photos.get(n.id) || [],
      id: n.id,
      userId: n.userId,
      type: (n.type as any) || "info",
      title: n.title,
      body: n.message,
      link: n.link || "/account",
      read: n.isRead,
      createdAt: n.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error("Error fetching customer notifications for user", userId, error);
    return [];
  }
}

export async function getUnreadCustomerNotificationCount(userId: string) {
  if (await denyUnlessSelf(userId)) return 0 as never;
  if (!userId || typeof userId !== "string") return 0;
  try {
    const count = await prisma.notification.count({
      where: { userId, isRead: false },
    });
    return count;
  } catch (error) {
    console.error("Error counting unread customer notifications:", error);
    return 0;
  }
}

export async function markCustomerNotificationAsRead(id: string, userId: string) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  if (!id || !userId) return { success: false, error: "Missing parameters" };
  try {
    await prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error marking customer notification as read:", error);
    return { success: false, error: error?.message };
  }
}

export async function markAllCustomerNotificationsAsRead(userId: string) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  if (!userId) return { success: false, error: "Missing userId" };
  try {
    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error marking all customer notifications as read:", error);
    return { success: false, error: error?.message };
  }
}

export async function deleteCustomerNotification(id: string, userId: string) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  if (!id || !userId) return { success: false, error: "Missing parameters" };
  try {
    await prisma.notification.deleteMany({
      where: { id, userId },
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting customer notification:", error);
    return { success: false, error: error?.message };
  }
}

export async function createCustomerNotification(data: {
  userId: string;
  title: string;
  message: string;
  type?: string;
  link?: string;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  if (!data.userId || !data.title || !data.message) {
    return { success: false, error: "Missing required notification fields" };
  }
  try {
    const created = await prisma.notification.create({
      data: {
        userId: data.userId,
        title: data.title,
        message: data.message,
        type: data.type || "info",
        link: data.link || null,
        isRead: false,
      },
    });
    return { success: true, notification: created };
  } catch (error: any) {
    console.error("Error creating customer notification:", error);
    return { success: false, error: error?.message };
  }
}
