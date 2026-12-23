import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getHelpdeskActor, requireHelpdeskApi } from "@/lib/api-guard";
import { whatsappNumber } from "@/lib/whatsapp-service";
import { usableEmail } from "@/lib/support-messages";

export const dynamic = "force-dynamic";
const MAX = 10000;

/** Saves the rows the browser read from an Excel or CSV file. */
export async function POST(req: Request) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const input = await req.json().catch(() => ({}));
  const fail = (error: string) => NextResponse.json({ success: false, error }, { status: 400 });
  const name = String(input.name || "").trim().slice(0, 80);
  if (!name) return fail("Give the list a name.");
  if (input.consent !== true) return fail("Confirm that these people agreed to get messages.");
  const rows: any[] = Array.isArray(input.contacts) ? input.contacts : [];
  if (rows.length > MAX) return fail(`At most ${MAX} rows in one list.`);
  const seen = new Set<string>();
  const contacts = rows.flatMap((r) => {
    const phone = whatsappNumber(r?.phone);
    const email = usableEmail(r?.email);
    const key = phone || email;
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [{ name: String(r?.name || "").replace(/\s+/g, " ").trim().slice(0, 100), phone, email }];
  });
  if (!contacts.length) return fail("No valid mobile number or email found.");
  const list = await prisma.outreachList.create({ data: { name, createdBy: await getHelpdeskActor(input.staffName), contacts: { createMany: { data: contacts } } } });
  return NextResponse.json({ success: true, id: list.id, saved: contacts.length });
}
