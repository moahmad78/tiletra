import { NextRequest, NextResponse } from "next/server";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { approveInquiry, getInquiry, markContacted, rejectInquiry, saveDocument } from "@/lib/vendor-inquiries";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const inquiry = await getInquiry((await params).id);
  return inquiry ? NextResponse.json({ success: true, inquiry }) : NextResponse.json({ success: false, error: "Not found." }, { status: 404 });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const actor = await getHelpdeskActor(body.staffName);
  try {
    if (body.action === "approve" || body.action === "reject") {
      const r = body.action === "approve" ? await approveInquiry(id, body, actor) : await rejectInquiry(id, body.reason, actor);
      return NextResponse.json(r, { status: r.success ? 200 : 400 });
    }
    if (body.action === "contacted") await markContacted(id, actor);
    else if (body.action !== "document" || !(await saveDocument(id, String(body.field), String(body.url)))) {
      return NextResponse.json({ success: false, error: "Could not save." }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[helpdesk inquiry]", e);
    return NextResponse.json({ success: false, error: "Something went wrong. Try again." }, { status: 500 });
  }
}
