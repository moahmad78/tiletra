import { canonicalOrderStatus } from "@/lib/order-status";

/** What the shopper reads for each order status, and how far the truck is on its road. */
const STAGES: Record<string, { text: string; note: string; at: number; step: number }> = {
  Confirmed: { text: "Confirmed", note: "The shop is packing your items.", at: 0.25, step: 1 },
  Dispatched: { text: "On the truck", note: "Your items have left the shop.", at: 0.5, step: 2 },
  "Out for Delivery": { text: "Out for delivery", note: "The driver is on the way.", at: 0.75, step: 3 },
  Delivered: { text: "Delivered", note: "Your order has arrived.", at: 1, step: 4 },
  Cancelled: { text: "Cancelled", note: "This order was cancelled.", at: 0, step: -1 },
  Returned: { text: "Returned", note: "This order was returned.", at: 1, step: -1 },
};
export const STEPS = ["Placed", "Confirmed", "On the truck", "Out for delivery", "Delivered"];

export function stageOf(status?: string | null) {
  return STAGES[canonicalOrderStatus(status)] ?? { text: "Placed", note: "We are waiting for the shop to confirm.", at: 0.04, step: 0 };
}

/** On its way: not finished and not called off. */
export const isLive = (status?: string | null) => { const s = stageOf(status).step; return s >= 0 && s < 4; };

/** The same rule the server applies when a customer cancels. */
export const canCancel = (o: { orderStatus: string; cancelWindowExpiresAt?: string | Date | null }) =>
  [0, 1].includes(stageOf(o.orderStatus).step) && (!o.cancelWindowExpiresAt || new Date() <= new Date(o.cancelWindowExpiresAt));

export const shortDate = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const dateTime = (d: string | Date) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
