import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { startCampaign } from "@/lib/outreach";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Who did not get it, and why. */
export async function GET(_req: Request, { params }: Ctx) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const failed = await prisma.outreachRecipient.findMany({
    where: { campaignId: (await params).id, status: { in: ["failed", "skipped"] } },
    select: { id: true, address: true, name: true, status: true, error: true },
    take: 200,
  });
  return NextResponse.json({ success: true, failed });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));
  if (action === "pause") {
    await prisma.outreachCampaign.updateMany({ where: { id, status: "sending" }, data: { status: "paused", pauseReason: null } });
  } else if (action === "continue") {
    await prisma.outreachCampaign.updateMany({ where: { id, status: "paused" }, data: { status: "sending", pauseReason: null } });
    startCampaign(id);
  } else return NextResponse.json({ success: false, error: "Unknown action." }, { status: 400 });
  return NextResponse.json({ success: true });
}
