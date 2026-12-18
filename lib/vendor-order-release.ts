import { prisma } from "@/lib/prisma";

const CLOSED_SPLIT_STATUSES = ["rejected", "expired", "cancelled", "Cancelled"];

/**
 * A vendor gave up its part of an order (rejected it or let it time out).
 *
 * Its share is NEVER handed to another vendor: the items belong to this vendor's
 * catalogue, and the customer's name, phone and address must not reach a store the
 * customer did not buy from. Instead the share is closed and, when other vendors in
 * the same order are still fulfilling theirs, IntriHub ops are alerted to refund or
 * re-source the missing items by hand.
 *
 * Returns whether any other vendor still has an open share of this order; when none
 * does, the caller cancels the whole order.
 */
export async function releaseVendorShare(params: {
  orderId: string;
  vendorId: string;
  status: "rejected" | "expired";
  reason: string;
}): Promise<{ otherVendorsActive: boolean }> {
  const { orderId, vendorId, status, reason } = params;

  await prisma.vendorOrderSplit.updateMany({
    where: {
      orderId,
      vendorId,
      fulfillmentStatus: { notIn: ["delivered", "dispatched", ...CLOSED_SPLIT_STATUSES] },
    },
    data: { fulfillmentStatus: status },
  });

  // This vendor's share is closed: stop its ringing alerts right away.
  await prisma.orderAlert
    .updateMany({ where: { orderId, vendorId, acknowledgedAt: null }, data: { acknowledgedAt: new Date() } })
    .catch(() => {});

  const otherOpen = await prisma.vendorOrderSplit.count({
    where: {
      orderId,
      vendorId: { not: vendorId },
      fulfillmentStatus: { notIn: CLOSED_SPLIT_STATUSES },
    },
  });

  await prisma.adminNotification
    .create({
      data: {
        title: otherOpen > 0 ? "Part of an order needs action" : "Order cancelled: vendor did not fulfil",
        message:
          otherOpen > 0
            ? `A vendor ${status === "expired" ? "did not accept in time" : "rejected"} their items in order ${orderId}. Other vendors are still fulfilling theirs; refund or re-source the missing items.`
            : `The only vendor on order ${orderId} ${status === "expired" ? "did not accept in time" : "rejected it"}. The order was cancelled.`,
        type: "vendor_rejected",
        link: `/admin/orders/${orderId}`,
        metadata: { orderId, vendorId, reason, status },
      },
    })
    .catch(() => {});

  return { otherVendorsActive: otherOpen > 0 };
}
