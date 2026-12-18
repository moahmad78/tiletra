/**
 * One place that moves an order's customer-facing status forward and tells the customer.
 *
 * Every status change (admin web, admin app, vendor web, vendor app, courier webhook, cancel)
 * goes through advanceOrderStatus(), which:
 *   - writes one canonical status string (Processing | Confirmed | Dispatched | Out for Delivery | Delivered | Cancelled),
 *   - uses a compare-and-set update, so two parallel requests cannot both send the same alert,
 *   - notifies the customer (push + in-app + email + WhatsApp) only when the stage really advances,
 *   - pushes a live socket update to the customer, the admin panel and the order's vendors.
 *
 * For multi-vendor orders syncParentOrderFromSplits() derives the order status from the slowest
 * active vendor share, so one fast vendor can no longer mark the whole order "Delivered".
 */
import { prisma } from "@/lib/prisma";
import type { CustomerOrderStage } from "@/lib/push-notifications";

const CANONICAL: Record<string, string> = {
  pending_vendor_approval: "PENDING_VENDOR_APPROVAL",
  awaiting_vendor: "Awaiting Vendor",
  "awaiting vendor": "Awaiting Vendor",
  pending: "Pending",
  processing: "Processing",
  confirmed: "Confirmed",
  accepted: "Confirmed",
  packing: "Confirmed",
  packed: "Confirmed",
  ready_for_pickup: "Confirmed",
  shipped: "Dispatched",
  dispatched: "Dispatched",
  picked_up: "Dispatched",
  "in transit": "Dispatched",
  in_transit: "Dispatched",
  "out for delivery": "Out for Delivery",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  canceled: "Cancelled",
  returned: "Returned",
};

/** Normalises any casing/alias ("dispatched", "Shipped", "out_for_delivery") to the canonical value. */
export function canonicalOrderStatus(raw: string | null | undefined): string {
  const key = String(raw || "").trim().toLowerCase();
  return CANONICAL[key] || String(raw || "").trim();
}

const TERMINAL = new Set(["Cancelled", "Returned"]);

/** Progress rank of a canonical order status. Cancelled/Returned are terminal and handled apart. */
export function orderStatusRank(status: string | null | undefined): number {
  switch (canonicalOrderStatus(status)) {
    case "Confirmed":
      return 1;
    case "Dispatched":
      return 3;
    case "Out for Delivery":
      return 4;
    case "Delivered":
      return 5;
    default:
      return 0; // PENDING_VENDOR_APPROVAL, Awaiting Vendor, Pending, Processing, unknown
  }
}

/** Progress rank of a vendor share (VendorOrderSplit.fulfillmentStatus). -1 = closed share. */
export function splitStatusRank(status: string | null | undefined): number {
  const s = String(status || "").trim().toLowerCase();
  if (["rejected", "expired", "cancelled", "returned"].includes(s)) return -1;
  if (["confirmed", "accepted", "packing"].includes(s)) return 1;
  if (s === "ready_for_pickup") return 2;
  if (["picked_up", "dispatched", "shipped", "in_transit"].includes(s)) return 3;
  if (s === "out_for_delivery") return 4;
  if (s === "delivered") return 5;
  return 0;
}

const SPLIT_RANK_TO_ORDER_STATUS: Record<number, string> = {
  1: "Confirmed",
  2: "Confirmed",
  3: "Dispatched",
  4: "Out for Delivery",
  5: "Delivered",
};

/** The customer alert a move from `previous` to `next` deserves, or null when nothing new happened. */
export function stageForTransition(previous: string, next: string): CustomerOrderStage | null {
  const prev = canonicalOrderStatus(previous);
  const nxt = canonicalOrderStatus(next);
  if (prev === nxt) return null;
  if (nxt === "Cancelled") return TERMINAL.has(prev) ? null : "CANCELLED";
  if (TERMINAL.has(nxt)) return null;
  const from = TERMINAL.has(prev) ? -1 : orderStatusRank(prev);
  const to = orderStatusRank(nxt);
  if (to <= from) return null;
  if (to >= 5) return "DELIVERED";
  if (to >= 3 && from < 3) return "DISPATCHED";
  if (to >= 1 && from < 1) return "CONFIRMED";
  return null;
}

async function emitOrderStatusSocket(params: {
  orderId: string;
  userId?: string | null;
  customerPhone?: string | null;
  vendorIds: string[];
  vendorOwnerIds?: string[];
  previousStatus: string;
  status: string;
  updatedBy?: string;
}) {
  try {
    const { emitSocketEvent } = await import("@/lib/socket-server-emit");
    const rooms = new Set<string>(["admin"]);
    if (params.userId) {
      rooms.add(`user:${params.userId}`);
      rooms.add(`user_${params.userId}`);
    }
    const phoneDigits = String(params.customerPhone || "").replace(/\D/g, "").slice(-10);
    if (phoneDigits.length === 10) rooms.add(`phone:${phoneDigits}`);
    for (const vendorId of params.vendorIds) {
      rooms.add(`vendor:${vendorId}`);
      rooms.add(`vendor_${vendorId}`);
    }
    // The vendor app joins rooms by the owner's user id.
    for (const ownerId of params.vendorOwnerIds || []) {
      rooms.add(`vendor:${ownerId}`);
      rooms.add(`user:${ownerId}`);
    }
    await emitSocketEvent({
      event: "order-status-updated",
      rooms: Array.from(rooms),
      data: {
        id: params.orderId,
        orderId: params.orderId,
        status: params.status,
        newStatus: params.status,
        orderStatus: params.status,
        previousStatus: params.previousStatus,
        updatedBy: params.updatedBy || "system",
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.warn("[order-status-notify] Socket emit failed:", err);
  }
}

export interface AdvanceOrderStatusResult {
  changed: boolean;
  previousStatus: string;
  status: string;
  notifiedStage: CustomerOrderStage | null;
}

/**
 * Moves Order.orderStatus to `nextStatus` and alerts the customer once per real stage change.
 * A move backwards (e.g. Delivered -> Dispatched) is only written when `allowRegression` is set
 * (admin correction) and never re-sends an alert the customer already got.
 */
export async function advanceOrderStatus(params: {
  orderId: string;
  nextStatus: string;
  allowRegression?: boolean;
  updatedBy?: string;
  extra?: { courierName?: string; trackingNumber?: string; reason?: string };
  /** Extra columns to write together with the status (tracking number, deliveredAt...). */
  data?: Record<string, any>;
}): Promise<AdvanceOrderStatusResult> {
  const next = canonicalOrderStatus(params.nextStatus);

  for (let attempt = 0; attempt < 3; attempt++) {
    const order = await prisma.order.findUnique({
      where: { id: params.orderId },
      select: { orderStatus: true, userId: true, customerPhone: true, total: true, confirmedAt: true, deliveredAt: true },
    });
    if (!order) return { changed: false, previousStatus: "", status: next, notifiedStage: null };

    const previous = order.orderStatus;
    const prevCanon = canonicalOrderStatus(previous);
    const isForward =
      next === "Cancelled"
        ? !TERMINAL.has(prevCanon)
        : !TERMINAL.has(prevCanon) && orderStatusRank(next) > orderStatusRank(prevCanon);

    const sameStatus = prevCanon === next && previous === next;
    if (sameStatus || (!isForward && !params.allowRegression)) {
      if (params.data && Object.keys(params.data).length > 0) {
        await prisma.order.update({ where: { id: params.orderId }, data: params.data }).catch(() => {});
      }
      return { changed: false, previousStatus: previous, status: previous, notifiedStage: null };
    }

    const now = new Date();
    const updated = await prisma.order.updateMany({
      where: { id: params.orderId, orderStatus: previous },
      data: {
        ...(params.data || {}),
        orderStatus: next,
        ...(next === "Confirmed" && !order.confirmedAt ? { confirmedAt: now } : {}),
        ...(next === "Delivered" && !order.deliveredAt ? { deliveredAt: now } : {}),
      },
    });
    if (updated.count === 0) continue; // someone else changed it meanwhile: re-read and decide again

    const stage = stageForTransition(previous, next);
    const splits = await prisma.vendorOrderSplit
      .findMany({ where: { orderId: params.orderId }, select: { vendorId: true, vendor: { select: { ownerId: true } } } })
      .catch(() => [] as { vendorId: string; vendor: { ownerId: string | null } | null }[]);

    await emitOrderStatusSocket({
      orderId: params.orderId,
      userId: order.userId,
      customerPhone: order.customerPhone,
      vendorIds: Array.from(new Set(splits.map((s) => s.vendorId))),
      vendorOwnerIds: Array.from(new Set(splits.map((s) => s.vendor?.ownerId).filter((x): x is string => Boolean(x)))),
      previousStatus: previous,
      status: next,
      updatedBy: params.updatedBy,
    });

    if (stage === "CANCELLED") {
      // Vendors still holding this order must stop packing it.
      try {
        const { notify } = await import("@/lib/notifications/service");
        for (const vendorId of Array.from(new Set(splits.map((s) => s.vendorId)))) {
          await notify({
            type: "ORDER_CANCELLED_BY_CUSTOMER",
            vendorId,
            title: "Order Cancelled ❌",
            body: `Order #${params.orderId} was cancelled. Please do not pack or dispatch it.`,
            dedupeKey: `order_${params.orderId}_${vendorId}_CANCELLED`.slice(0, 120),
            data: { orderId: params.orderId, reason: params.extra?.reason },
          }).catch(() => {});
        }
      } catch (err) {
        console.warn("[order-status-notify] Vendor cancel alert failed:", err);
      }
    }

    if (stage) {
      try {
        const { sendCustomerOrderStatusPush } = await import("@/lib/push-notifications");
        await sendCustomerOrderStatusPush(order.userId, params.orderId, stage, {
          total: order.total,
          courierName: params.extra?.courierName,
          trackingNumber: params.extra?.trackingNumber,
          reason: params.extra?.reason,
        });
      } catch (err) {
        console.warn("[order-status-notify] Customer alert failed:", err);
      }
    }

    return { changed: true, previousStatus: previous, status: next, notifiedStage: stage };
  }

  const latest = await prisma.order.findUnique({ where: { id: params.orderId }, select: { orderStatus: true } });
  return { changed: false, previousStatus: latest?.orderStatus || "", status: latest?.orderStatus || "", notifiedStage: null };
}

/**
 * Recomputes the order status from its vendor shares: the order is only as far as its slowest
 * active share. Called after any vendor-side status change.
 *
 * `packedSplit` is set when the caller just moved one share to ready_for_pickup; if that made the
 * whole order packed, the customer gets the single "Order Packed" alert.
 */
export async function syncParentOrderFromSplits(
  orderId: string,
  opts?: { updatedBy?: string; packedSplit?: boolean; extra?: { courierName?: string; trackingNumber?: string } }
): Promise<AdvanceOrderStatusResult | null> {
  const splits = await prisma.vendorOrderSplit.findMany({
    where: { orderId },
    select: { fulfillmentStatus: true },
  });
  const ranks = splits.map((s) => splitStatusRank(s.fulfillmentStatus)).filter((r) => r >= 0);
  if (ranks.length === 0) return null; // every share closed: the cancel/release path owns the order status

  const slowest = Math.min(...ranks);
  const target = SPLIT_RANK_TO_ORDER_STATUS[slowest];
  if (!target) return null; // some share still waiting for the vendor

  const result = await advanceOrderStatus({ orderId, nextStatus: target, updatedBy: opts?.updatedBy, extra: opts?.extra });

  if (opts?.packedSplit && slowest === 2) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { userId: true, orderStatus: true, total: true } });
    if (order && orderStatusRank(order.orderStatus) < 3 && !TERMINAL.has(canonicalOrderStatus(order.orderStatus))) {
      try {
        const { sendCustomerOrderStatusPush } = await import("@/lib/push-notifications");
        await sendCustomerOrderStatusPush(order.userId, orderId, "PACKED", { total: order.total });
      } catch (err) {
        console.warn("[order-status-notify] Packed alert failed:", err);
      }
    }
  }

  return result;
}
