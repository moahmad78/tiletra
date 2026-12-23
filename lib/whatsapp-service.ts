/**
 * WhatsApp facts that come from Meta itself: signed webhook events (who wrote to us and when,
 * delivery status of our messages) and the list of approved templates.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

const WINDOW_MS = 24 * 60 * 60 * 1000;

/** Digits with country code; 10-digit Indian numbers get 91. Null when it cannot be a mobile number. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  let d = String(phone || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10) d = `91${d}`;
  if (d.startsWith("91")) return /^91[6-9]\d{9}$/.test(d) ? d : null;
  return /^\d{11,15}$/.test(d) ? d : null;
}

export function isSignedByMeta(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret || !header) return false;
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex"));
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

/** A status event can arrive late or twice; it only ever moves a message forward. */
const FROM: Record<string, string[]> = {
  sent: ["sending", "accepted"],
  delivered: ["sending", "accepted", "sent"],
  read: ["sending", "accepted", "sent", "delivered"],
  failed: ["sending", "accepted", "sent"],
};

/** Saves what a signed webhook call tells us. Unsigned calls must not reach this. */
export async function recordWhatsAppEvents(payload: any) {
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      for (const msg of change?.value?.messages || []) {
        const phone = whatsappNumber(msg?.from);
        const at = new Date(Number(msg?.timestamp) * 1000);
        if (!phone || isNaN(at.getTime())) continue;
        await prisma.$executeRaw`
          INSERT INTO "WhatsAppInbound" ("phone", "lastInboundAt") VALUES (${phone}, ${at})
          ON CONFLICT ("phone") DO UPDATE SET "lastInboundAt" = GREATEST("WhatsAppInbound"."lastInboundAt", EXCLUDED."lastInboundAt")`;
        // "STOP" (typed, or the template's stop button) ends bulk messages; "START" allows them again.
        const said = String(msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || "").trim();
        if (/^(stop|unsubscribe|stop promotions?)[.!]?$/i.test(said)) {
          await prisma.outreachOptOut.upsert({ where: { address: phone }, create: { address: phone, reason: "WhatsApp STOP" }, update: {} });
        } else if (/^start[.!]?$/i.test(said)) {
          await prisma.outreachOptOut.deleteMany({ where: { address: phone, reason: "WhatsApp STOP" } });
        }
      }
      for (const st of change?.value?.statuses || []) {
        const from = FROM[st?.status];
        if (!st?.id || !from) continue;
        const error = st.errors?.[0]?.error_data?.details || st.errors?.[0]?.title;
        const change = {
          where: { externalMessageId: String(st.id), status: { in: from } },
          data: { status: String(st.status), ...(st.status === "failed" ? { error: String(error || "WhatsApp could not deliver it").slice(0, 500) } : {}) },
        };
        const { count } = await prisma.orderSupportMessage.updateMany(change);
        if (!count) await prisma.outreachRecipient.updateMany(change);
      }
    }
  }
}

/** Free text is allowed only within 24 hours of the customer's last message to us. */
export async function getWhatsAppWindow(phone: string): Promise<{ open: boolean; closesAt: Date | null }> {
  const row = await prisma.whatsAppInbound.findUnique({ where: { phone } });
  if (!row) return { open: false, closesAt: null };
  const closesAt = new Date(row.lastInboundAt.getTime() + WINDOW_MS);
  return { open: closesAt.getTime() > Date.now(), closesAt };
}

export type SupportTemplate = { name: string; language: string; category: string; body: string; params: string[]; named: boolean };

/**
 * Templates Meta has really approved and this screen can fill in: a text body, and no media
 * header or button that needs its own value. Unlike fetchWhatsAppTemplates() there is no built-in
 * sample list, so staff never see a template that does not exist.
 */
export async function getApprovedSupportTemplates(categories: string[] = ["UTILITY"]): Promise<{ templates: SupportTemplate[]; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "1891979858847338"; // IntriHub Pvt Ltd (an id, not a secret)
  if (!token || !waba) return { templates: [], error: "WhatsApp is not configured on the server." };
  try {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${waba}/message_templates?status=APPROVED&limit=200&fields=name,language,status,category,parameter_format,components`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(15000) }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) return { templates: [], error: json?.error?.message || "Could not load templates from Meta." };
    const templates = (json?.data || []).flatMap((t: any): SupportTemplate[] => {
      const parts: any[] = t.components || [];
      const body = parts.find((c) => c.type === "BODY")?.text;
      const header = parts.find((c) => c.type === "HEADER");
      const buttons: any[] = parts.find((c) => c.type === "BUTTONS")?.buttons || [];
      const needsMore =
        (header && (header.format !== "TEXT" || /\{\{/.test(header.text || ""))) ||
        buttons.some((b) => /\{\{/.test(b.url || "") || ["OTP", "COPY_CODE", "FLOW"].includes(b.type));
      if (t.status !== "APPROVED" || !categories.includes(t.category) || !body || needsMore || t.name === "hello_world") return [];
      const found: string[] = [...String(body).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
      const params = [...new Set(found)];
      const named = t.parameter_format === "NAMED";
      if (!named) params.sort((a, b) => Number(a) - Number(b));
      return [{ name: t.name, language: t.language, category: t.category, body, params, named }];
    });
    return { templates };
  } catch {
    return { templates: [], error: "Could not reach Meta to load templates." };
  }
}

export function fillTemplate(t: SupportTemplate, values: string[]) {
  return t.body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => values[t.params.indexOf(key)] ?? "");
}
