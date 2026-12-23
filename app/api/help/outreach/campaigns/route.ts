import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { campaignCounts, createCampaign, OutreachError, startCampaign } from "@/lib/outreach";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const campaigns = await prisma.outreachCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 40 });
  // One whose server process stopped (deploy, crash) goes on from here.
  for (const c of campaigns) if (c.status === "sending" && (!c.leaseUntil || c.leaseUntil < new Date())) startCampaign(c.id);
  const counts = await campaignCounts(campaigns.map((c) => c.id));
  return NextResponse.json({
    success: true,
    campaigns: campaigns.map(({ id, channel, audience, subject, body, status, pauseReason, createdBy, createdAt }) => ({
      id, channel, audience, subject, body, status, pauseReason, createdBy, createdAt, counts: counts[id] || {},
    })),
  });
}

export async function POST(req: Request) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const input = await req.json().catch(() => ({}));
    const campaign = await createCampaign(input, await getHelpdeskActor(input?.staffName));
    startCampaign(campaign.id);
    return NextResponse.json({ success: true, id: campaign.id });
  } catch (err) {
    if (err instanceof OutreachError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error("[outreach] create failed:", err);
    return NextResponse.json({ success: false, error: "Could not start. Try again." }, { status: 500 });
  }
}
