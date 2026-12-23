"use server";

import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sessionUserId } from "@/lib/action-guard";
import { checkRateLimit } from "@/lib/rate-limit";

export interface ContactInput { name: string; phone: string; email?: string; orderId?: string; message: string; about: "help" | "bulk" }

const last10 = (v?: string | null) => (v || "").replace(/\D/g, "").slice(-10);

/** A message from the contact or bulk page. It lands in the helpdesk under Complaints, on the order when it is the sender's own. */
export async function sendToSupport(input: ContactInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = String(input.name || "").trim().slice(0, 80);
  const phone = last10(String(input.phone || ""));
  const email = String(input.email || "").trim().slice(0, 120);
  const asked = String(input.orderId || "").trim().toUpperCase().slice(0, 30);
  const message = String(input.message || "").trim().slice(0, 2000);
  if (!name) return { ok: false, error: "Enter your name." };
  if (!/^[6-9]\d{9}$/.test(phone)) return { ok: false, error: "Enter a 10-digit mobile number." };
  if (message.length < 5) return { ok: false, error: "Write a short message." };

  const h = await headers();
  const from = h.get("cf-connecting-ip") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`contact:${from}`, 5, 15 * 60_000).allowed || !checkRateLimit(`contact:${phone}`, 5, 15 * 60_000).allowed) {
    return { ok: false, error: "Too many messages. Please try again in 15 minutes, or call us." };
  }

  try {
    const userId = await sessionUserId();
    const order = asked ? await prisma.order.findFirst({ where: { id: { equals: asked, mode: "insensitive" } }, select: { id: true, userId: true, customerPhone: true } }) : null;
    // Anyone can type an order number: it is only linked when the order is theirs.
    const own = order && ((userId && order.userId === userId) || last10(order.customerPhone) === phone) ? order : null;
    await prisma.complaintNote.create({
      data: {
        orderId: own?.id ?? null, userId: userId ?? null, customerName: name, customerPhone: phone,
        note: [input.about === "bulk" ? "Bulk price:" : "", message, asked && !own ? `(Order ${asked}, not matched)` : "", email ? `(${email})` : ""].filter(Boolean).join(" "),
        status: "Open", priority: "Medium", category: input.about === "bulk" ? "Bulk" : "General", createdBy: "Website",
      },
    });
    return { ok: true };
  } catch (e) {
    console.error("[contact] message not saved:", e);
    return { ok: false, error: "Could not send. Please WhatsApp us on 70901 20211." };
  }
}
