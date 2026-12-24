export type OrderStep = "new" | "accepted" | "sent" | "done" | "closed";

/** One order share in the shop's words. "ready" is packed and waiting for a rider or for the shop's own van. */
export function orderState(raw?: string | null): { step: OrderStep; label: string; tone: string; ready?: boolean; out?: boolean } {
  const s = String(raw || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (s === "delivered") return { step: "done", label: "Delivered", tone: "ok" };
  if (s === "out_for_delivery") return { step: "sent", label: "Out for delivery", tone: "wait", out: true };
  if (["dispatched", "shipped", "in_transit", "picked_up"].includes(s)) return { step: "sent", label: "On the way", tone: "wait" };
  if (s === "ready_for_pickup" || s === "packed") return { step: "accepted", label: "Packed", tone: "wait", ready: true };
  if (["confirmed", "accepted", "packing"].includes(s)) return { step: "accepted", label: "Accepted", tone: "wait" };
  if (s === "rejected") return { step: "closed", label: "Rejected", tone: "bad" };
  if (s === "expired") return { step: "closed", label: "Not accepted in time", tone: "bad" };
  if (s === "cancelled") return { step: "closed", label: "Cancelled", tone: "bad" };
  if (s === "returned") return { step: "closed", label: "Returned", tone: "bad" };
  return { step: "new", label: "New", tone: "bad" };
}
