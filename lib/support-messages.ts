/** WhatsApp and email from the help desk order screen, with the real result of every send. */
import { prisma } from "@/lib/prisma";
import type { OrderSupportMessage } from "@prisma/client";
import { fillTemplate, getApprovedSupportTemplates, getWhatsAppWindow, whatsappNumber } from "@/lib/whatsapp-service";

/** Order.customerEmail falls back to this when the customer gave none: it is our own address. */
const PLACEHOLDER_EMAILS = ["customer@intrihub.com"];

export class SupportMessageError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function usableEmail(email: string | null | undefined): string | null {
  const e = String(email || "").trim().toLowerCase();
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e) && !PLACEHOLDER_EMAILS.includes(e) ? e : null;
}

export async function getOrderMessaging(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { customerPhone: true, customerEmail: true } });
  if (!order) throw new SupportMessageError("Order not found.", 404);
  const phone = whatsappNumber(order.customerPhone);
  const [messages, window] = await Promise.all([
    prisma.orderSupportMessage.findMany({ where: { orderId }, orderBy: { createdAt: "desc" }, take: 100 }),
    phone ? getWhatsAppWindow(phone) : null,
  ]);
  return { messages, whatsapp: { phone, windowOpen: window?.open ?? false, closesAt: window?.closesAt ?? null }, email: usableEmail(order.customerEmail) };
}

export type SendInput = {
  orderId: string;
  channel: unknown;
  body?: unknown;
  subject?: unknown;
  template?: { name?: unknown; language?: unknown; values?: unknown } | null;
  idempotencyKey: unknown;
  sentBy: string;
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function sendOrderMessage(input: SendInput): Promise<OrderSupportMessage> {
  const key = String(input.idempotencyKey || "");
  if (!/^[\w-]{10,64}$/.test(key)) throw new SupportMessageError("Invalid request key.");
  const { channel } = input;
  if (channel !== "whatsapp" && channel !== "email") throw new SupportMessageError("Choose WhatsApp or email.");

  const order = await prisma.order.findUnique({ where: { id: input.orderId } });
  if (!order) throw new SupportMessageError("Order not found.", 404);

  // The recipient always comes from the order, never from the browser.
  const recipient = channel === "whatsapp" ? whatsappNumber(order.customerPhone) : usableEmail(order.customerEmail);
  if (!recipient) {
    throw new SupportMessageError(
      channel === "whatsapp" ? "This order has no valid mobile number." : "The customer has not given an email address."
    );
  }

  let body = String(input.body ?? "").trim();
  let subject: string | null = null;
  let send: () => Promise<{ success: boolean; id?: string; error?: string }>;

  if (channel === "email") {
    subject = String(input.subject ?? "").replace(/\s+/g, " ").trim().slice(0, 150);
    if (!subject) throw new SupportMessageError("Write a subject.");
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;font-size:15px;line-height:1.6">
<p style="white-space:pre-wrap;margin:0 0 24px">${escapeHtml(body)}</p>
<p style="color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:12px;margin:0">IntriHub Pvt Ltd · Order #${escapeHtml(order.id)}</p></div>`;
    send = async () => {
      const { sendEmail } = await import("@/lib/mail");
      const r = await sendEmail({ to: recipient, subject: subject!, html, text: body });
      // Without SMTP settings, development mode reports success although nothing was sent.
      if (r.provider === "dev_fallback") return { success: false, error: "Email is not configured on this server." };
      return { success: r.success, id: r.messageId, error: r.error };
    };
  } else if (input.template?.name) {
    const { templates, error } = await getApprovedSupportTemplates();
    const t = templates.find((x) => x.name === input.template!.name && x.language === input.template!.language);
    if (!t) throw new SupportMessageError(error || "This template is not approved by Meta.");
    const raw = Array.isArray(input.template.values) ? input.template.values : [];
    // Meta refuses line breaks and long runs of spaces inside template values.
    const values = t.params.map((_, i) => String(raw[i] ?? "").replace(/\s+/g, " ").trim().slice(0, 500));
    if (values.some((v) => !v)) throw new SupportMessageError("Fill in every field of the template.");
    body = fillTemplate(t, values);
    send = async () => {
      const { sendWhatsAppTemplateMessage } = await import("@/lib/autobot/whatsapp");
      const parameters = values.map((text, i) => ({ type: "text", text, ...(t.named ? { parameter_name: t.params[i] } : {}) }));
      const r = await sendWhatsAppTemplateMessage(recipient, t.name, t.language, parameters.length ? [{ type: "body", parameters }] : []);
      return { success: r.success, id: r.data?.messages?.[0]?.id, error: r.error };
    };
  } else {
    if (!(await getWhatsAppWindow(recipient)).open) {
      throw new SupportMessageError("The customer has not messaged us on WhatsApp in the last 24 hours, so only an approved template can be sent.", 409);
    }
    send = async () => {
      const { sendWhatsAppMessage } = await import("@/lib/autobot/whatsapp");
      const r = await sendWhatsAppMessage(recipient, body);
      return { success: r.success, id: r.data?.messages?.[0]?.id, error: r.error };
    };
  }
  if (!body) throw new SupportMessageError("Write a message.");
  if (body.length > 4000) throw new SupportMessageError("The message is too long (4000 characters at most).");

  // Saved before sending: the unique key stops a double click from messaging the customer twice.
  let row: OrderSupportMessage;
  try {
    row = await prisma.orderSupportMessage.create({
      data: {
        orderId: order.id,
        idempotencyKey: key,
        channel,
        recipient,
        templateName: channel === "whatsapp" && input.template?.name ? String(input.template.name) : null,
        subject,
        body,
        status: "sending",
        sentBy: input.sentBy,
      },
    });
  } catch (err: any) {
    if (err?.code !== "P2002") throw err;
    const existing = await prisma.orderSupportMessage.findUnique({ where: { idempotencyKey: key } });
    if (!existing || existing.orderId !== order.id) throw new SupportMessageError("Close this window and start again.", 409);
    return existing;
  }

  const result = await send().catch((err: any) => ({ success: false, id: undefined, error: err?.message || "Sending failed" }));
  // WhatsApp only says "accepted" here; sent, delivered, read or failed come later by webhook.
  return prisma.orderSupportMessage.update({
    where: { id: row.id },
    data: result.success
      ? { status: channel === "email" ? "sent" : "accepted", externalMessageId: result.id || null }
      : { status: "failed", error: String(result.error || "Sending failed").slice(0, 500) },
  });
}
