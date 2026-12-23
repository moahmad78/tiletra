import { NextRequest, NextResponse } from "next/server";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { createRefund, getRefundSummary, parseAmountToPaise, RefundError, syncRefund } from "@/lib/refunds";

export const dynamic = "force-dynamic";

const HTTP: Record<string, number> = { not_found: 404, busy: 409, over_limit: 409, not_configured: 503, gateway: 502 };

function fail(err: unknown) {
  if (err instanceof RefundError) {
    return NextResponse.json({ success: false, code: err.code, error: err.message }, { status: HTTP[err.code] || 400 });
  }
  console.error("[help/refunds]", err);
  return NextResponse.json(
    { success: false, code: "server", error: "Something went wrong. Check the refund list before you try again." },
    { status: 500 }
  );
}

// GET ?orderId= - refunds of an order and how much can still be refunded
export async function GET(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const orderId = req.nextUrl.searchParams.get("orderId") || "";
    return NextResponse.json({ success: true, ...(await getRefundSummary(orderId)) });
  } catch (err) {
    return fail(err);
  }
}

// POST - make a refund (Razorpay) or record one staff already paid by hand
export async function POST(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const body = await req.json();
    const amountPaise = parseAmountToPaise(body.amount);
    if (!amountPaise) throw new RefundError("invalid", "Enter a valid refund amount (minimum ₹1, at most 2 decimals).");
    if (String(body.staffName || "").trim().length < 2) throw new RefundError("invalid", "Enter your name.");
    const refund = await createRefund({
      orderId: String(body.orderId || ""),
      amountPaise,
      method: body.method,
      reference: body.reference ? String(body.reference) : null,
      notes: body.notes ? String(body.notes) : null,
      returnRequestId: body.returnRequestId ? String(body.returnRequestId) : null,
      idempotencyKey: String(body.idempotencyKey || ""),
      createdBy: await getHelpdeskActor(body.staffName),
    });
    return NextResponse.json({ success: refund.status !== "failed", refund, error: refund.status === "failed" ? refund.error : undefined });
  } catch (err) {
    return fail(err);
  }
}

// PATCH { id } - ask Razorpay for the real status of a refund that is still open
export async function PATCH(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const { id } = await req.json();
    return NextResponse.json({ success: true, refund: await syncRefund(String(id || "")) });
  } catch (err) {
    return fail(err);
  }
}
