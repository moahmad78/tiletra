/**
 * Bulk WhatsApp, email and SMS from the help desk.
 *
 * Every person is a saved row before anything is sent. The server sends in small batches while
 * holding a lease on the campaign, so it goes on after the browser is closed, two server processes
 * never send the same campaign together, and a restart never messages anyone twice.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import type { OutreachCampaign, OutreachRecipient } from "@prisma/client";
import { fillTemplate, getApprovedSupportTemplates, whatsappNumber } from "@/lib/whatsapp-service";
import { usableEmail } from "@/lib/support-messages";
import { describeAudience, optedOut, parseAudience, recipientsFor, type Channel } from "@/lib/outreach-audience";
import { fillSms, sendSms, smsConfigured, smsTemplates } from "@/lib/sms";

export const MAX_RECIPIENTS = 5000;
const LEASE_MS = 90_000;
const FAILS_BEFORE_PAUSE = 8;
/** How many go out together, and the shortest time each group takes. */
const PACE: Record<Channel, { batch: number; ms: number }> = { whatsapp: { batch: 5, ms: 700 }, sms: { batch: 5, ms: 700 }, email: { batch: 1, ms: 600 } };

export class OutreachError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const isChannel = (c: unknown): c is Channel => c === "whatsapp" || c === "email" || c === "sms";
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Customer";
const personal = (text: string, name: string) => text.replace(/\{name\}/gi, () => firstName(name));
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ── Unsubscribe links ───────────────────────────────────────────────────────

function unsubscribeSignature(recipientId: string) {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Session secret is not configured");
  return crypto.createHmac("sha256", secret).update(`unsubscribe.${recipientId}`).digest("base64url");
}

export async function unsubscribe(token: string): Promise<boolean> {
  const [id, sig] = token.split(".");
  const expected = Buffer.from(unsubscribeSignature(id || ""));
  const got = Buffer.from(sig || "");
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return false;
  const row = await prisma.outreachRecipient.findUnique({ where: { id }, select: { address: true } });
  if (!row) return false;
  await prisma.outreachOptOut.upsert({ where: { address: row.address }, create: { address: row.address, reason: "Email unsubscribe" }, update: {} });
  return true;
}

// ── Creating a campaign ─────────────────────────────────────────────────────

export async function createCampaign(input: any, createdBy: string) {
  const key = String(input?.idempotencyKey || "");
  if (!/^[\w-]{10,64}$/.test(key)) throw new OutreachError("Invalid request key.");
  const existing = await prisma.outreachCampaign.findUnique({ where: { idempotencyKey: key } });
  if (existing) return existing;

  const channel = input?.channel;
  if (!isChannel(channel)) throw new OutreachError("Choose WhatsApp, email or SMS.");

  let body = "";
  let subject: string | null = null;
  let templateName: string | null = null;
  let language: string | null = null;
  let values: string[] = [];
  const clean = (params: string[]) => {
    const raw = Array.isArray(input.template?.values) ? input.template.values : [];
    const v = params.map((_, i) => String(raw[i] ?? "").replace(/\s+/g, " ").trim().slice(0, 500));
    if (v.some((x) => !x)) throw new OutreachError("Fill in every blank.");
    return v;
  };
  if (channel === "email") {
    subject = String(input.subject ?? "").replace(/\s+/g, " ").trim().slice(0, 150);
    body = String(input.body ?? "").trim();
    if (!subject) throw new OutreachError("Write a subject.");
    if (!body) throw new OutreachError("Write a message.");
    if (body.length > 10000) throw new OutreachError("The message is too long.");
  } else if (channel === "whatsapp") {
    // Meta allows bulk messages only through approved templates.
    const { templates, error } = await getApprovedSupportTemplates(["MARKETING", "UTILITY"]);
    const t = templates.find((x) => x.name === input.template?.name && x.language === input.template?.language);
    if (!t) throw new OutreachError(error || "This template is not approved by Meta.");
    values = clean(t.params);
    [templateName, language, body] = [t.name, t.language, fillTemplate(t, values)];
  } else {
    if (!smsConfigured()) throw new OutreachError("SMS is not set up yet.");
    const t = smsTemplates().find((x) => x.id === input.template?.name);
    if (!t) throw new OutreachError("Choose an approved SMS.");
    values = clean(t.params);
    [templateName, body] = [t.id, fillSms(t, values)];
  }

  let audienceText: string;
  let recipients: { address: string; name: string }[];
  if (input.testTo) {
    const address = channel === "email" ? usableEmail(input.testTo) : whatsappNumber(input.testTo);
    if (!address) throw new OutreachError(channel === "email" ? "Enter a valid email." : "Enter a valid mobile number.");
    recipients = [{ address, name: "Test" }];
    audienceText = "Test";
  } else {
    const audience = parseAudience(input.audience);
    const found = await recipientsFor(audience, channel);
    recipients = found.recipients;
    audienceText = await describeAudience(audience);
    if (!recipients.length) throw new OutreachError("Nobody in this group can get this message.");
    if (recipients.length > MAX_RECIPIENTS) throw new OutreachError(`At most ${MAX_RECIPIENTS} people at a time. This group has ${recipients.length}.`);
    // Staff agreed to a number on screen; a group that has grown well past it is not what they agreed to.
    if (recipients.length > Number(input.expected || 0) + 20) throw new OutreachError("This group has changed. Check the number again.", 409);
  }

  try {
    return await prisma.outreachCampaign.create({
      data: { idempotencyKey: key, channel, audience: audienceText, templateName, language, values, subject, body, createdBy, recipients: { createMany: { data: recipients } } },
    });
  } catch (err: any) {
    if (err?.code !== "P2002") throw err;
    return (await prisma.outreachCampaign.findUnique({ where: { idempotencyKey: key } }))!;
  }
}

// ── Sending ─────────────────────────────────────────────────────────────────

type Sender = (r: OutreachRecipient) => Promise<{ success: boolean; id?: string | null; error?: string }>;

async function makeSender(c: OutreachCampaign): Promise<Sender | string> {
  const values = (Array.isArray(c.values) ? c.values : []).map(String);
  if (c.channel === "whatsapp") {
    const { templates, error } = await getApprovedSupportTemplates(["MARKETING", "UTILITY"]);
    const t = templates.find((x) => x.name === c.templateName && x.language === c.language);
    if (!t) return error || "Meta no longer approves this template.";
    const { sendWhatsAppTemplateMessage } = await import("@/lib/autobot/whatsapp");
    return async (r) => {
      const parameters = values.map((v, i) => ({ type: "text", text: personal(v, r.name), ...(t.named ? { parameter_name: t.params[i] } : {}) }));
      const res = await sendWhatsAppTemplateMessage(r.address, t.name, t.language, parameters.length ? [{ type: "body", parameters }] : []);
      return { success: res.success, id: res.data?.messages?.[0]?.id, error: res.error };
    };
  }
  if (c.channel === "sms") {
    const t = smsTemplates().find((x) => x.id === c.templateName);
    if (!t || !smsConfigured()) return "SMS is not set up.";
    return (r) => sendSms(r.address, t, values.map((v) => personal(v, r.name)));
  }
  const { sendEmail } = await import("@/lib/mail");
  const site = (process.env.NEXT_PUBLIC_APP_URL || "https://www.intrihub.com").replace(/\/$/, "");
  return async (r) => {
    const text = personal(c.body, r.name);
    const link = `${site}/api/unsubscribe?t=${r.id}.${unsubscribeSignature(r.id)}`;
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;font-size:15px;line-height:1.6">
<p style="white-space:pre-wrap;margin:0 0 24px">${escapeHtml(text)}</p>
<p style="color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:12px;margin:0">IntriHub Pvt Ltd · <a href="${link}" style="color:#64748b">Unsubscribe</a></p></div>`;
    const res = await sendEmail({
      to: r.address,
      subject: personal(c.subject || "IntriHub", r.name),
      html,
      text: `${text}\n\nUnsubscribe: ${link}`,
      headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    if (res.provider === "dev_fallback") return { success: false, error: "Email is not configured on this server." };
    return { success: res.success, error: res.error };
  };
}

/** Promotional SMS may reach people only between 10 am and 9 pm Indian time. */
function smsHourOpen() {
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }));
  return hour >= 10 && hour < 21;
}

const pause = (id: string, reason: string) =>
  prisma.outreachCampaign.updateMany({ where: { id, status: "sending" }, data: { status: "paused", pauseReason: reason.slice(0, 300), leaseUntil: null } });

/** Sends a campaign until it is done or paused. Safe to call any number of times. */
export async function runCampaign(id: string): Promise<void> {
  const now = new Date();
  const claimed = await prisma.outreachCampaign.updateMany({
    where: { id, status: "sending", OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
    data: { leaseUntil: new Date(+now + LEASE_MS) },
  });
  if (!claimed.count) return;
  try {
    // Left over from a server that stopped mid-send: it may have gone out, so it is not sent again.
    await prisma.outreachRecipient.updateMany({
      where: { campaignId: id, status: "sending" },
      data: { status: "failed", error: "The server restarted while sending. Not sent again." },
    });
    const campaign = await prisma.outreachCampaign.findUniqueOrThrow({ where: { id } });
    const channel = campaign.channel as Channel;
    const sender = await makeSender(campaign);
    if (typeof sender === "string") return void (await pause(id, sender));
    const { batch, ms } = PACE[channel];
    let failsInARow = 0;

    for (;;) {
      if (channel === "sms" && !smsHourOpen()) return void (await pause(id, "SMS can go only from 10 am to 9 pm."));
      const alive = await prisma.outreachCampaign.updateMany({ where: { id, status: "sending" }, data: { leaseUntil: new Date(Date.now() + LEASE_MS) } });
      if (!alive.count) return; // paused by staff
      const rows = await prisma.outreachRecipient.findMany({ where: { campaignId: id, status: "queued" }, orderBy: { id: "asc" }, take: batch });
      if (!rows.length) {
        await prisma.outreachCampaign.updateMany({ where: { id, status: "sending" }, data: { status: "done", leaseUntil: null } });
        return;
      }
      const started = Date.now();
      const stopped = campaign.audience === "Test" ? new Set<string>() : await optedOut(channel);
      const results = await Promise.all(
        rows.map(async (r) => {
          if (stopped.has(r.address)) {
            await prisma.outreachRecipient.update({ where: { id: r.id }, data: { status: "skipped", error: "Asked to stop" } });
            return null;
          }
          await prisma.outreachRecipient.update({ where: { id: r.id }, data: { status: "sending" } });
          const res = await sender(r).catch((e: any) => ({ success: false, id: null, error: String(e?.message || "Sending failed") }));
          await prisma.outreachRecipient.update({
            where: { id: r.id },
            data: res.success
              ? { status: channel === "whatsapp" ? "accepted" : "sent", externalMessageId: ("id" in res && res.id) || null }
              : { status: "failed", error: String(res.error || "Sending failed").slice(0, 500) },
          });
          return res;
        })
      );
      for (const res of results) if (res) failsInARow = res.success ? 0 : failsInARow + 1;
      if (failsInARow >= FAILS_BEFORE_PAUSE) {
        return void (await pause(id, `${failsInARow} failed in a row: ${results.findLast((r) => r?.error)?.error || "unknown reason"}`));
      }
      await new Promise((r) => setTimeout(r, Math.max(0, ms - (Date.now() - started))));
    }
  } catch (err: any) {
    console.error("[outreach] stopped:", err?.message || err);
    await pause(id, "Stopped by a server error. Press Continue to go on.").catch(() => {});
  }
}

/** Starts in the background; the request does not wait for it. */
export function startCampaign(id: string) {
  void runCampaign(id);
}

export async function campaignCounts(ids: string[]) {
  const rows = await prisma.outreachRecipient.groupBy({ by: ["campaignId", "status"], where: { campaignId: { in: ids } }, _count: true });
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows) (out[r.campaignId] ||= {})[r.status] = r._count;
  return out;
}
