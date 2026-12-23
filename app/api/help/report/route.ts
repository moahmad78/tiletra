import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireHelpdeskApi } from "@/lib/api-guard";

export const dynamic = "force-dynamic";
const DAY = 864e5;
const IST = 5.5 * 36e5;
const dayOf = (d: Date | number) => new Date(+d + IST).toISOString().slice(0, 10);

/** Numbers for the Report screen. Days are Indian days. */
export async function GET(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const days = [7, 30, 90].includes(Number(req.nextUrl.searchParams.get("days"))) ? Number(req.nextUrl.searchParams.get("days")) : 30;
  const today = Math.floor((Date.now() + IST) / DAY) * DAY - IST;
  const from = new Date(today - (days - 1) * DAY);
  const since = { gte: from };

  const [orders, returns, complaints, refunds, messages, single, calls] = await Promise.all([
    prisma.order.findMany({ where: { createdAt: since }, select: { createdAt: true, orderStatus: true, total: true } }),
    prisma.returnRequest.findMany({ where: { createdAt: since }, select: { orderId: true, type: true, reason: true } }),
    prisma.complaintNote.findMany({ where: { createdAt: since }, select: { orderId: true, note: true, status: true } }),
    prisma.orderRefund.findMany({ where: { createdAt: since, status: "processed" }, select: { orderId: true, amountPaise: true } }),
    prisma.outreachRecipient.findMany({ where: { campaign: { createdAt: since, audience: { not: "Test" } } }, select: { status: true, campaign: { select: { channel: true } } } }),
    prisma.orderSupportMessage.groupBy({ by: ["channel", "status"], where: { createdAt: since }, _count: true }),
    prisma.callLog.groupBy({ by: ["result"], where: { createdAt: since }, _count: true }),
  ]);

  const daily = new Map<string, number>();
  for (let i = 0; i < days; i++) daily.set(dayOf(+from + i * DAY), 0);
  for (const o of orders) daily.set(dayOf(o.createdAt), (daily.get(dayOf(o.createdAt)) || 0) + 1);

  // The system writes its own notes next to returns and refunds; those are not complaints.
  const real = complaints.filter((c) => !/^\[(Auto-Logged|Refund)/.test(c.note));
  const reasons = new Map<string, number>();
  for (const r of returns) reasons.set(r.reason, (reasons.get(r.reason) || 0) + 1);

  type Bucket = { read: number; delivered: number; sent: number; failed: number; waiting: number };
  const talk: Record<string, Bucket> = {};
  const add = (channel: string, status: string, n: number) => {
    if (status === "skipped") return;
    const b = (talk[channel] ||= { read: 0, delivered: 0, sent: 0, failed: 0, waiting: 0 });
    b[status === "accepted" ? "sent" : status === "queued" || status === "sending" ? "waiting" : (status as keyof Bucket)] += n;
  };
  for (const m of messages) add(m.campaign.channel, m.status, 1);
  for (const m of single) add(m.channel, m.status, m._count);

  return NextResponse.json({
    success: true,
    days,
    orders: { count: orders.length, daily: [...daily].map(([date, count]) => ({ date, count })), cancelled: orders.filter((o) => /^cancel/i.test(o.orderStatus)).length },
    returns: new Set(returns.filter((r) => r.type !== "exchange").map((r) => r.orderId)).size,
    replacements: new Set(returns.filter((r) => r.type === "exchange").map((r) => r.orderId)).size,
    complaints: { count: new Set(real.map((c) => c.orderId || Math.random())).size, solved: real.filter((c) => c.status === "Resolved").length, total: real.length },
    refunds: { count: new Set(refunds.map((r) => r.orderId)).size, amount: refunds.reduce((t, r) => t + r.amountPaise, 0) / 100 },
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    messages: talk,
    calls: Object.fromEntries(calls.map((c) => [c.result, c._count])),
  });
}
