import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { whatsappNumber } from "@/lib/whatsapp-service";
import { parseAudience, resolvePeople } from "@/lib/outreach-audience";

export const dynamic = "force-dynamic";
const RESULTS = ["interested", "call_back", "no_answer", "not_interested", "do_not_contact"];
const DAY = 864e5;
/** How long after a call the same person stays off the list. A call back has its own date. */
const REST_DAYS: Record<string, number> = { no_answer: 1, interested: 14, not_interested: 60, do_not_contact: 36500 };

/** Who to call now: due call backs first, then people in this group nobody has called lately. */
export async function POST(req: Request) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const input = await req.json().catch(() => ({}));

  if (input.action === "log") {
    const phone = whatsappNumber(input.phone);
    if (!phone || !RESULTS.includes(input.result)) return NextResponse.json({ success: false, error: "Choose what happened on the call." }, { status: 400 });
    let callBackAt: Date | null = null;
    if (input.result === "call_back") {
      callBackAt = new Date(input.callBackAt);
      if (isNaN(+callBackAt) || +callBackAt < Date.now() - 6e4 || +callBackAt > Date.now() + 365 * DAY) {
        return NextResponse.json({ success: false, error: "Choose when to call back." }, { status: 400 });
      }
    }
    await prisma.callLog.create({
      data: { phone, name: String(input.name || "").slice(0, 100), result: input.result, note: String(input.note || "").trim().slice(0, 1000) || null, callBackAt, calledBy: await getHelpdeskActor(input.staffName) },
    });
    if (input.result === "do_not_contact") {
      await prisma.outreachOptOut.upsert({ where: { address: phone }, create: { address: phone, reason: "Asked on a call" }, update: {} });
    }
    return NextResponse.json({ success: true });
  }

  const [people, stopped, last, recent] = await Promise.all([
    resolvePeople(parseAudience(input.audience)),
    prisma.outreachOptOut.findMany({ select: { address: true } }).then((rows) => new Set(rows.map((o) => o.address))),
    prisma.callLog.findMany({ distinct: ["phone"], orderBy: [{ phone: "asc" }, { createdAt: "desc" }] }),
    prisma.callLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const lastCall = new Map(last.map((c) => [c.phone, c]));
  const now = Date.now();
  const due = last
    .filter((c) => c.result === "call_back" && c.callBackAt && +c.callBackAt <= now && !stopped.has(c.phone))
    .sort((a, b) => +a.callBackAt! - +b.callBackAt!)
    .map((c) => ({ phone: c.phone, name: c.name, due: c.callBackAt, note: c.note, last: c.result }));
  const seen = new Set(due.map((d) => d.phone));
  const fresh = people.flatMap((p) => {
    if (!p.phone || seen.has(p.phone) || stopped.has(p.phone)) return [];
    seen.add(p.phone);
    const c = lastCall.get(p.phone);
    if (c && (c.result === "call_back" || now - +c.createdAt < REST_DAYS[c.result] * DAY)) return [];
    return [{ phone: p.phone, name: p.name, due: null, note: c?.note || null, last: c?.result || null }];
  });
  return NextResponse.json({ success: true, left: due.length + fresh.length, queue: [...due, ...fresh].slice(0, 30), recent });
}
