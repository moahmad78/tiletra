import { NextRequest, NextResponse } from "next/server";
import { submitVendorApplication } from "@/lib/actions/vendor-application";

export const dynamic = "force-dynamic";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** "Become a vendor" form of the business app. Same checks, limits and admin alert as the website form. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return NextResponse.json({ success: false, error: "Please fill in the form." }, { status: 400 });
  const gstin = text(b.gstin, 20).toUpperCase();
  const r = await submitVendorApplication({
    businessName: text(b.businessName, 120),
    ownerName: text(b.ownerName, 120),
    phone: text(b.phone, 20),
    email: text(b.email, 160),
    category: text(b.category, 60),
    address: text(b.address, 240),
    description: ["Sent from the business app.", gstin && `GSTIN: ${gstin}`].filter(Boolean).join(" "),
  });
  if (!r.success) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, applicationId: r.applicationId });
}
