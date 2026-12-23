import { NextResponse } from "next/server";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { parseAudience, recipientsFor } from "@/lib/outreach-audience";
import { isChannel } from "@/lib/outreach";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const { audience, channel } = await req.json().catch(() => ({}));
  if (!isChannel(channel)) return NextResponse.json({ success: false, error: "Choose a channel." }, { status: 400 });
  const { recipients, total, missing, stopped } = await recipientsFor(parseAudience(audience), channel);
  return NextResponse.json({ success: true, count: recipients.length, total, missing, stopped, sample: recipients.slice(0, 4).map((r) => r.name || r.address) });
}
