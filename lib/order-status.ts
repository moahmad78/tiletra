/** Order status names, shared by the server and the pages (no database here). */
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
