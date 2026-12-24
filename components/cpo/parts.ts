export function vendorPill(v: { status: string; kycStatus: string }): { label: string; tone: string } {
  if (v.status === "pending") return { label: "New", tone: "wait" };
  if (v.status === "rejected") return { label: "Rejected", tone: "bad" };
  if (v.status !== "approved") return { label: "On hold", tone: "bad" };
  return v.kycStatus === "verified" ? { label: "Open", tone: "ok" } : v.kycStatus === "submitted" ? { label: "Check KYC", tone: "wait" } : { label: "KYC due", tone: "wait" };
}

const WORDS: Record<string, string> = {
  CPO_VENDOR_SETTINGS_UPDATED: "Changed vendor settings",
  CPO_VENDOR_CREATED: "Added a vendor",
  CPO_VENDOR_ON_HOLD: "Put the shop on hold",
  CPO_VENDOR_OPENED: "Opened the shop again",
  CPO_WORKSPACE_SESSION_STARTED: "Started working for the vendor",
  CPO_BULK_STATUS_ACTIVE: "Put items on sale",
  CPO_BULK_STATUS_PAUSED: "Paused items",
  CPO_BULK_MOVE_TO_RECYCLE_BIN: "Moved items to the bin",
  CPO_BULK_PERMANENT_DELETE: "Deleted items for good",
  CPO_EMPTY_RECYCLE_BIN: "Emptied the bin",
  CPO_PRODUCT_RESTORED: "Restored an item",
  CPO_BULK_RESTORE_PRODUCTS: "Restored items",
  ITEM_APPROVED: "Approved an item",
  ITEM_REJECTED: "Sent an item back",
  ITEM_CREATED: "Added an item",
  ITEM_UPDATED: "Changed an item",
  ITEM_DELETED: "Deleted an item",
};
/** An activity record in plain words. */
export const actionWords = (action: string) => {
  if (WORDS[action]) return WORDS[action];
  const s = action.replace(/^CPO_/, "").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const FIELDS: Record<string, string> = {
  autoAcceptOrders: "Auto orders", autoPublishEnabled: "Items go live at once", isOnline: "Shop open", commissionRate: "Commission", businessName: "Shop name", ownerName: "Owner",
  businessAddress: "Address", gstNumber: "GST", category: "Category", description: "About", serviceAreaRadiusKm: "Delivery distance", internalNotes: "Notes", latitude: "Map place", reason: "Reason", name: "Item", status: "State",
};
/** "Commission: 15 → 12", for the few fields a person can read. */
export function changeWords(before: any, after: any): string {
  if (!after || typeof after !== "object") return "";
  const show = (v: any) => (v === true ? "on" : v === false ? "off" : v === null || v === undefined || v === "" ? "empty" : String(v).slice(0, 60));
  return Object.keys(FIELDS).filter((k) => k in after && typeof after[k] !== "object").map((k) =>
    k === "latitude" ? "Map place changed" : before && k in before && show(before[k]) !== show(after[k]) ? `${FIELDS[k]}: ${show(before[k])} → ${show(after[k])}` : `${FIELDS[k]}: ${show(after[k])}`,
  ).join(" · ");
}
