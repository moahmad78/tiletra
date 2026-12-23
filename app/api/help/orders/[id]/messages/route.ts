import { NextRequest, NextResponse } from "next/server";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { getOrderMessaging, sendOrderMessage, SupportMessageError } from "@/lib/support-messages";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function fail(err: unknown) {
  if (err instanceof SupportMessageError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
  console.error("[help/orders/messages]", err);
  return NextResponse.json({ success: false, error: "Something went wrong. Check the message list before you send again." }, { status: 500 });
}

export async function GET(_req: NextRequest, { params }: Context) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    return NextResponse.json({ success: true, ...(await getOrderMessaging((await params).id)) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest, { params }: Context) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const body = await req.json();
    if (String(body.staffName || "").trim().length < 2) throw new SupportMessageError("Enter your name.");
    const message = await sendOrderMessage({
      orderId: (await params).id,
      channel: body.channel,
      body: body.body,
      subject: body.subject,
      template: body.template,
      idempotencyKey: body.idempotencyKey,
      sentBy: await getHelpdeskActor(body.staffName),
    });
    return NextResponse.json({ success: message.status !== "failed", message, error: message.error || undefined });
  } catch (err) {
    return fail(err);
  }
}
