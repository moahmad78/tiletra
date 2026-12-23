import { requireStaffApi } from "@/lib/api-guard";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

async function deliverReply(
  conversation: { channel: string; subject: string | null; customer: { phone: string | null; email: string | null } },
  text: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  if (conversation.channel === "WHATSAPP") {
    const { getWhatsAppWindow, whatsappNumber } = await import("@/lib/whatsapp-service");
    const phone = whatsappNumber(conversation.customer.phone);
    if (!phone) return { success: false, error: "This customer has no valid mobile number." };
    if (!(await getWhatsAppWindow(phone)).open) {
      return { success: false, error: "Not sent: the customer has not messaged us on WhatsApp in the last 24 hours." };
    }
    const { sendWhatsAppMessage } = await import("@/lib/autobot/whatsapp");
    const r = await sendWhatsAppMessage(phone, text);
    return { success: r.success, id: r.data?.messages?.[0]?.id, error: r.error };
  }
  if (conversation.channel === "EMAIL") {
    const { usableEmail } = await import("@/lib/support-messages");
    const to = usableEmail(conversation.customer.email);
    if (!to) return { success: false, error: "This customer has no email address." };
    const { sendEmail } = await import("@/lib/mail");
    const html = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
    const r = await sendEmail({ to, subject: conversation.subject || "IntriHub support", html, text });
    if (r.provider === "dev_fallback") return { success: false, error: "Email is not configured on this server." };
    return { success: r.success, id: r.messageId, error: r.error };
  }
  return { success: false, error: `Cannot send on ${conversation.channel}.` };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireStaffApi();
  if (denied) return denied;
  try {
    const { id } = await context.params;

    const conversation = await prisma.connectConversation.findUnique({
      where: { id },
      include: {
        customer: true,
        messages: {
          orderBy: { createdAt: "asc" },
        },
        tickets: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!conversation) {
      return NextResponse.json({ success: false, error: "Conversation not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      conversation,
      messages: conversation.messages,
      customer: conversation.customer,
      tickets: conversation.tickets,
    });
  } catch (err) {
    console.error("Failed to fetch messages:", err);
    return NextResponse.json({ success: false, error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireStaffApi();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = await req.json();
    const {
      body: messageText,
      sender = "Amit (Support Lead)",
      translatedBody,
      detectedLanguage,
    } = body;

    if (!messageText?.trim()) {
      return NextResponse.json({ success: false, error: "Message body is required" }, { status: 400 });
    }

    const conversation = await prisma.connectConversation.findUnique({
      where: { id },
      include: { customer: { select: { phone: true, email: true } } },
    });

    if (!conversation) {
      return NextResponse.json({ success: false, error: "Conversation not found" }, { status: 404 });
    }

    // Really send it first: only a message that went out is saved as SENT.
    const sent = await deliverReply(conversation, messageText);
    if (!sent.success) {
      return NextResponse.json({ success: false, error: sent.error || "Message not sent" }, { status: 502 });
    }

    // Create outbound message
    const message = await prisma.connectMessage.create({
      data: {
        conversationId: id,
        channel: conversation.channel,
        externalMessageId: sent.id || null,
        sender,
        direction: "OUTBOUND",
        body: messageText,
        translatedBody,
        detectedLanguage: detectedLanguage || "English",
        status: "SENT",
      },
    });

    // Update conversation timestamp and set status to WAITING_CUSTOMER
    await prisma.connectConversation.update({
      where: { id },
      data: {
        lastMessageAt: new Date(),
        status: "WAITING_CUSTOMER",
      },
    });

    // Log in Audit Log
    await prisma.connectAuditLog.create({
      data: {
        agentName: sender,
        action: "SENT_MESSAGE",
        details: `Sent ${conversation.channel} message to conversation #${id}`,
        entityType: "Conversation",
        entityId: id,
      },
    });

    return NextResponse.json({ success: true, message });
  } catch (err) {
    console.error("Failed to send message:", err);
    return NextResponse.json({ success: false, error: "Failed to send message" }, { status: 500 });
  }
}
