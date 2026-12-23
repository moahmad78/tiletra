/**
 * Vendor inquiries for the help desk: people who filled the "sell with us" form, vendors waiting for
 * approval, and vendors whose KYC is not done. One list, one detail view, one way to give access.
 *
 * Ids carry their table: "a_<id>" is a form (VendorApplication), "v_<id>" is a vendor account.
 */
import { prisma } from "@/lib/prisma";

export type InquiryView = "new" | "kyc" | "done" | "rejected";
export const DOCUMENTS = ["aadharDocUrl", "panDocUrl", "shopPhotoUrl", "gstDocUrl"] as const;
export type DocumentField = (typeof DOCUMENTS)[number];

export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

/** Links come from a public form, so only our own uploads and plain https links are ever shown. */
export const safeDocument = (url?: string | null) =>
  url && (/^\/api\/uploads\/[\w.-]+$/.test(url) || /^https:\/\//i.test(url)) ? url : null;

const VENDOR_WHERE = {
  new: { OR: [{ status: "pending" }, { status: "approved", kycStatus: "submitted" }] },
  kyc: { status: "approved", kycStatus: { in: ["pending", "rejected"] } },
  done: { status: "approved", kycStatus: "verified" },
  rejected: { status: "rejected" },
};
const FORM_WHERE = {
  new: { status: { in: ["new_inquiry", "contacted"] } },
  kyc: null,
  done: null, // an approved form is shown as its vendor account
  rejected: { status: "rejected" },
};

export async function countNewInquiries() {
  const [forms, vendors] = await Promise.all([
    prisma.vendorApplication.count({ where: FORM_WHERE.new }),
    prisma.vendor.count({ where: VENDOR_WHERE.new }),
  ]);
  return forms + vendors;
}

export async function listInquiries(view: InquiryView, q: string) {
  const term = q.trim();
  const has = { contains: term, mode: "insensitive" as const };
  const digits = term.replace(/\D/g, "").slice(-10);
  const formWhere = FORM_WHERE[view];
  const [forms, vendors] = await Promise.all([
    formWhere
      ? prisma.vendorApplication.findMany({
          where: { AND: [formWhere, term ? { OR: [{ businessName: has }, { ownerName: has }, { email: has }, ...(digits ? [{ phone: { contains: digits } }] : [])] } : {}] },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : [],
    prisma.vendor.findMany({
      where: { AND: [VENDOR_WHERE[view], term ? { OR: [{ businessName: has }, { contactEmail: has }, { owner: { name: has } }, ...(digits ? [{ contactPhone: { contains: digits } }] : [])] } : {}] },
      select: { id: true, businessName: true, contactPhone: true, category: true, status: true, kycStatus: true, createdAt: true, owner: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return [
    ...forms.map((f) => ({ id: `a_${f.id}`, shop: f.businessName, owner: f.ownerName, phone: f.phone, category: f.category, state: f.status === "new_inquiry" ? "New" : f.status === "contacted" ? "Contacted" : "Rejected", createdAt: f.createdAt })),
    ...vendors.map((v) => ({ id: `v_${v.id}`, shop: v.businessName, owner: v.owner?.name || "", phone: v.contactPhone, category: v.category, state: vendorState(v), createdAt: v.createdAt })),
  ].sort((a, b) => +b.createdAt - +a.createdAt);
}

function vendorState(v: { status: string; kycStatus: string }) {
  if (v.status === "rejected") return "Rejected";
  if (v.status === "pending") return "New";
  return v.kycStatus === "verified" ? "Done" : v.kycStatus === "submitted" ? "Check KYC" : "KYC due";
}

export async function getInquiry(id: string) {
  const key = id.slice(2);
  if (id.startsWith("a_")) {
    const f = await prisma.vendorApplication.findUnique({ where: { id: key } });
    if (!f) return null;
    // Already turned into an account: show that account.
    if (f.vendorId) return getInquiry(`v_${f.vendorId}`);
    return {
      id, kind: "form" as const, shop: f.businessName, owner: f.ownerName, phone: f.phone, email: f.email, category: f.category, address: f.address, about: f.description,
      state: f.status === "new_inquiry" ? "New" : f.status === "contacted" ? "Contacted" : "Rejected",
      hasAccess: false, pan: "", gst: "", commission: 10, reason: f.rejectionReason, notes: f.internalNotes, createdAt: f.createdAt,
      documents: { aadharDocUrl: safeDocument(f.aadharDocUrl), panDocUrl: safeDocument(f.panDocUrl), shopPhotoUrl: safeDocument(f.shopPhotoUrl) } as Partial<Record<DocumentField, string | null>>,
    };
  }
  if (!id.startsWith("v_")) return null;
  const v = await prisma.vendor.findUnique({ where: { id: key }, include: { owner: { select: { name: true } } } });
  if (!v) return null;
  return {
    id, kind: "vendor" as const, shop: v.businessName, owner: v.owner?.name || "", phone: v.contactPhone, email: v.contactEmail, category: v.category, address: v.businessAddress, about: v.description,
    state: vendorState(v), hasAccess: v.status === "approved", pan: v.panNumber || "", gst: v.gstNumber || "", commission: v.commissionRate,
    reason: v.status === "rejected" ? v.rejectionReason : v.kycStatus === "rejected" ? v.kycNotes : null, notes: v.internalNotes, createdAt: v.createdAt,
    documents: { aadharDocUrl: safeDocument(v.aadharDocUrl), panDocUrl: safeDocument(v.panDocUrl), shopPhotoUrl: safeDocument(v.shopPhotoUrl), gstDocUrl: safeDocument(v.gstDocUrl) } as Partial<Record<DocumentField, string | null>>,
  };
}

const addNote = (old: string | null | undefined, line: string) => [old, `${new Date().toISOString().slice(0, 16).replace("T", " ")} ${line}`].filter(Boolean).join("\n").slice(-4000);

export async function markContacted(id: string, actor: string) {
  if (!id.startsWith("a_")) return;
  const f = await prisma.vendorApplication.findUnique({ where: { id: id.slice(2) } });
  if (f?.status === "new_inquiry") await prisma.vendorApplication.update({ where: { id: f.id }, data: { status: "contacted", internalNotes: addNote(f.internalNotes, `Contacted by ${actor}`) } });
}

/** A document the vendor sent by WhatsApp or email, added by staff. */
export async function saveDocument(id: string, field: string, url: string) {
  const isForm = id.startsWith("a_");
  if (!DOCUMENTS.includes(field as DocumentField) || (isForm && field === "gstDocUrl") || !/^\/api\/uploads\/[\w.-]+$/.test(url)) return false;
  const data = { [field]: url };
  if (isForm) await prisma.vendorApplication.update({ where: { id: id.slice(2) }, data });
  else await prisma.vendor.update({ where: { id: id.slice(2) }, data });
  return true;
}

type Result = { success: boolean; error?: string; sent?: string[]; id?: string };

/** KYC checked: marks it done and, when the vendor has no access yet, gives it and tells them. */
export async function approveInquiry(id: string, input: { pan?: unknown; gst?: unknown; commission?: unknown }, actor: string): Promise<Result> {
  const q = await getInquiry(id);
  if (!q) return { success: false, error: "Not found." };
  if (q.state === "Done") return { success: false, error: "Already done." };
  if (q.state === "Rejected") return { success: false, error: "This one was rejected." };
  const pan = String(input.pan || q.pan || "").replace(/\s/g, "").toUpperCase();
  const gst = String(input.gst || q.gst || "").replace(/\s/g, "").toUpperCase();
  if (!q.documents.aadharDocUrl || !q.documents.panDocUrl) return { success: false, error: "Add Aadhaar and PAN first." };
  if (!PAN.test(pan)) return { success: false, error: "PAN number is not right." };
  if (gst && !GSTIN.test(gst)) return { success: false, error: "GST number is not right." };
  const { vendorCommissionError } = await import("@/lib/pricing-server");
  const commission = q.hasAccess ? q.commission : Number(input.commission ?? 10);
  const badCommission = q.hasAccess ? null : vendorCommissionError(commission);
  if (badCommission) return { success: false, error: badCommission };
  const note = `KYC checked by ${actor}`;

  if (q.kind === "form") {
    const { createVendorFromApplication } = await import("@/lib/actions/vendor-application");
    const r: any = await createVendorFromApplication(q.id.slice(2), { commissionRate: commission, gstNumber: gst || undefined, kyc: { panNumber: pan, note: addNote(q.notes, note) } });
    if (!r.success) return { success: false, error: r.error };
    return { success: true, id: `v_${r.vendor.id}`, sent: [r.whatsappSent && "WhatsApp", r.emailSent && "email"].filter(Boolean) };
  }

  const vendorId = q.id.slice(2);
  // Only one click wins, so the welcome message goes out once.
  const done = await prisma.vendor.updateMany({
    where: { id: vendorId, status: q.hasAccess ? "approved" : "pending", kycStatus: { not: "verified" } },
    data: { status: "approved", kycStatus: "verified", kycNotes: null, rejectionReason: null, panNumber: pan, gstNumber: gst || undefined, commissionRate: commission, internalNotes: addNote(q.notes, note) },
  });
  if (!done.count) return { success: false, error: "Someone already changed this one. Open it again." };
  if (q.hasAccess) return { success: true, id: q.id, sent: [] };
  const { sendVendorWelcome } = await import("@/lib/vendor-welcome");
  const sent = await sendVendorWelcome({ businessName: q.shop, phone: q.phone, email: q.email });
  return { success: true, id: q.id, sent: [sent.whatsappSent && "WhatsApp", sent.emailSent && "email"].filter(Boolean) as string[] };
}

/** Says no to a new vendor. For a vendor who already sells, only the KYC goes back to them. */
export async function rejectInquiry(id: string, reasonInput: unknown, actor: string): Promise<Result> {
  const reason = String(reasonInput || "").trim().slice(0, 500);
  if (reason.length < 3) return { success: false, error: "Write the reason." };
  const q = await getInquiry(id);
  if (!q) return { success: false, error: "Not found." };
  if (q.state === "Done" || q.state === "Rejected") return { success: false, error: "Already closed." };
  const internalNotes = addNote(q.notes, `Rejected by ${actor}: ${reason}`);
  const key = q.id.slice(2);
  if (q.kind === "form") await prisma.vendorApplication.update({ where: { id: key }, data: { status: "rejected", rejectionReason: reason, internalNotes } });
  else if (q.hasAccess) await prisma.vendor.update({ where: { id: key }, data: { kycStatus: "rejected", kycNotes: reason, internalNotes } });
  else await prisma.vendor.update({ where: { id: key }, data: { status: "rejected", rejectionReason: reason, internalNotes } });
  return { success: true, id: q.id };
}
