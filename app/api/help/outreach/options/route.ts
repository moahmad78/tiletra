import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { getApprovedSupportTemplates } from "@/lib/whatsapp-service";
import { smsConfigured, smsTemplates } from "@/lib/sms";
import { vendorCategories } from "@/lib/outreach-audience";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const [active, leads, lists, whatsapp] = await Promise.all([
    vendorCategories("active"),
    vendorCategories("leads"),
    prisma.outreachList.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { _count: { select: { contacts: true } } } }),
    getApprovedSupportTemplates(["MARKETING", "UTILITY"]),
  ]);
  // Offers first: order updates are for one customer at a time.
  whatsapp.templates.sort((a, b) => Number(b.category === "MARKETING") - Number(a.category === "MARKETING"));
  return NextResponse.json({
    success: true,
    categories: { active, leads },
    lists: lists.map((l) => ({ id: l.id, name: l.name, count: l._count.contacts, createdAt: l.createdAt })),
    whatsapp,
    sms: { ready: smsConfigured(), templates: smsTemplates().map((t) => ({ ...t, name: t.id, label: t.name })) },
  });
}
