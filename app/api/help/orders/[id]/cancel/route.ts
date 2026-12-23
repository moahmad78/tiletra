import { NextResponse } from "next/server";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { cancelOrder } from "@/lib/actions/orders";

export const dynamic = "force-dynamic";

/** Cancels an order that has not left yet. A paid online order is refunded by cancelOrder itself. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const input = await req.json().catch(() => ({}));
  const reason = String(input.reason || "").trim().slice(0, 300);
  if (!reason) return NextResponse.json({ success: false, error: "Choose a reason." }, { status: 400 });
  const res: any = await cancelOrder({ orderId: (await params).id, reason: `${reason} (help desk: ${await getHelpdeskActor(input.staffName)})`, cancelledBy: "cpo" });
  return NextResponse.json({ success: Boolean(res?.success), error: res?.error, refundStatus: res?.refundStatus }, { status: res?.success ? 200 : 400 });
}
