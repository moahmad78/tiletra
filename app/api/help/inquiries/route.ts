import { NextRequest, NextResponse } from "next/server";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { countNewInquiries, listInquiries, type InquiryView } from "@/lib/vendor-inquiries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const view = req.nextUrl.searchParams.get("view") || "new";
  if (view === "count") return NextResponse.json({ success: true, count: await countNewInquiries() });
  if (!["new", "kyc", "done", "rejected"].includes(view)) return NextResponse.json({ success: false, error: "Unknown list" }, { status: 400 });
  return NextResponse.json({ success: true, inquiries: await listInquiries(view as InquiryView, req.nextUrl.searchParams.get("q") || "") });
}
