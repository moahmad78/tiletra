/**
 * Shared order status helpers for Vendor Dashboard, Orders list, and Tab badge.
 */

export function isAcceptPendingOrder(status?: string | null): boolean {
  const s = (status || "").toLowerCase().trim();
  return (
    s === "pending_approval" ||
    s === "pending_vendor_approval" ||
    s === "awaiting_vendor" ||
    s === "awaiting_vendor_approval" ||
    s === "pending"
  );
}

export function isConfirmedNewOrder(status?: string | null): boolean {
  const s = (status || "").toLowerCase().trim();
  return s === "confirmed" || s === "accepted" || s === "processing" || s === "packing";
}

export function isNewOrderForVendor(status?: string | null): boolean {
  return isAcceptPendingOrder(status) || isConfirmedNewOrder(status);
}

export function getNewOrderBadge(status?: string | null): {
  label: string;
  bg: string;
  textColor: string;
  border: string;
  actionLabel: string;
  nextStatus: string;
  needsAcceptance: boolean;
} {
  if (isAcceptPendingOrder(status)) {
    return {
      label: "ACCEPT PENDING",
      bg: "#FFF7ED",
      textColor: "#C2410C",
      border: "#FDBA74",
      actionLabel: "Accept Order",
      nextStatus: "confirmed",
      needsAcceptance: true,
    };
  }

  return {
    label: "NEW • PACK NOW",
    bg: "#EFF6FF",
    textColor: "#1D4ED8",
    border: "#93C5FD",
    actionLabel: "Mark Ready",
    nextStatus: "ready_for_pickup",
    needsAcceptance: false,
  };
}
