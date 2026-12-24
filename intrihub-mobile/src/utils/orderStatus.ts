/** Server status in words a customer understands: "PENDING_VENDOR_APPROVAL" is simply a placed order. */
export function orderStatusLabel(status?: string | null): string {
  const text = String(status || "").replace(/_/g, " ").trim().toLowerCase();
  if (!text || text.startsWith("pending") || text.startsWith("awaiting")) return "Order Placed";
  return text.charAt(0).toUpperCase() + text.slice(1);
}
