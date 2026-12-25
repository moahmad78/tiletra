import { NextRequest } from "next/server";
import { handleMobileCorsOptions, mobileApiResponse } from "@/lib/mobile-auth";
import { getCpoSession } from "@/lib/cpo/auth";
import * as cpo from "@/lib/actions/cpo";
import { commitInvoiceSerial, getOrderInvoiceData, getRecentOrdersForInvoicing } from "@/lib/actions/invoices";

export const dynamic = "force-dynamic";
export const OPTIONS = async () => handleMobileCorsOptions();

/** What the CPO screens of the Business app may ask for. Each one checks the CPO's rights itself, as on the web. */
const ACTIONS: Record<string, (b: any) => Promise<unknown>> = {
  stats: () => cpo.getCpoDashboardStats(),
  counts: () => cpo.getCpoCounts(),
  vendors: (b) => cpo.getCpoVendors({ search: b.search, status: b.status }),
  vendor: (b) => cpo.getCpoVendor(String(b.id)),
  saveVendor: (b) => cpo.updateCpoVendorSettings({ ...b.change, vendorId: String(b.id) }),
  holdVendor: (b) => cpo.setCpoVendorHold(String(b.id), b.hold === true, b.reason),
  addVendor: ({ data: d = {} }) =>
    cpo.createCpoVendor({
      businessName: String(d.businessName || ""), ownerName: String(d.ownerName || ""), contactEmail: String(d.contactEmail || ""), contactPhone: String(d.contactPhone || ""),
      category: d.category, businessAddress: d.businessAddress, gstNumber: d.gstNumber, commissionRate: Number(d.commissionRate),
    }),
  items: (b) => cpo.getCpoCatalog({ search: b.search, vendorId: b.vendorId, status: b.status, imageFilter: b.noPhoto ? "missing" : "all", page: Number(b.page) || 1, limit: 25 }),
  itemStatus: (b) => cpo.cpoBulkUpdateProductStatus(ids(b), b.status === "active" ? "active" : "paused"),
  binItems: (b) => cpo.cpoBulkDeleteProducts({ productIds: ids(b), permanent: b.permanent === true }),
  restoreItems: (b) => cpo.cpoBulkRestoreProducts(ids(b)),
  emptyBin: (b) => cpo.cpoEmptyRecycleBin(b.vendorId),
  activity: (b) => cpo.getCpoActivityLogs({ vendorId: b.vendorId, limit: 100 }),
  billOrders: () => getRecentOrdersForInvoicing(50),
  bill: (b) => getOrderInvoiceData(String(b.orderId)),
  billDone: (b) => commitInvoiceSerial({ invoiceNumber: String(b.invoiceNumber), orderId: String(b.orderId), customerName: b.customerName, total: Number(b.total) || 0 }),
};
const ids = (b: any): string[] => (Array.isArray(b.ids) ? b.ids.slice(0, 200).map(String) : []);

export async function POST(req: NextRequest) {
  if (!(await getCpoSession())) return mobileApiResponse({ success: false, error: "Please log in again." }, 401);
  const body = await req.json().catch(() => ({}));
  const run = Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
  if (!run) return mobileApiResponse({ success: false, error: "Unknown request" }, 400);
  try {
    const data: any = await run(body);
    if (data && data.success === false) return mobileApiResponse({ success: false, error: data.error || "Could not save. Please try again." }, 400);
    return mobileApiResponse({ success: true, data });
  } catch (e) {
    console.error(`[mobile cpo] ${body.action}`, e);
    return mobileApiResponse({ success: false, error: "Something went wrong. Please try again." }, 500);
  }
}
