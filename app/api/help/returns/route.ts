import { requireHelpdeskApi } from "@/lib/api-guard";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// GET /api/help/returns - List returns with filters
export async function GET(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const orderId = searchParams.get("orderId");
    const type = searchParams.get("type");

    const where: any = {};
    if (status && status !== "ALL") {
      where.status = { in: status.split(",") };
    }
    if (orderId) {
      where.orderId = orderId;
    }
    if (type) {
      where.type = type;
    }

    const returns = await prisma.returnRequest.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            customerName: true,
            customerPhone: true,
            customerEmail: true,
            total: true,
            paymentMethod: true,
            paymentStatus: true,
            orderStatus: true,
            createdAt: true,
          },
        },
        orderItem: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ success: true, returns });
  } catch (error: any) {
    console.error("Fetch returns API error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch returns" },
      { status: 500 }
    );
  }
}

// POST /api/help/returns - Create Return or Exchange
export async function POST(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const body = await req.json();
    const {
      orderId,
      orderItemId,
      items,
      reason,
      type = "return",
      photos = [],
      photoUrls = [],
      notes,
      exchangeItemId,
      exchangeVariant,
      exchangeNotes,
      userId,
    } = body;

    if (!orderId || !reason) {
      return NextResponse.json(
        { success: false, error: "Order ID and Reason are required" },
        { status: 400 }
      );
    }

    // Verify order exists
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    const combinedPhotos = Array.from(
      new Set([...(Array.isArray(photos) ? photos : []), ...(Array.isArray(photoUrls) ? photoUrls : [])])
    );

    const newReturn = await prisma.returnRequest.create({
      data: {
        orderId,
        orderItemId: orderItemId || null,
        userId: userId || order.userId || null,
        items: items ? items : order.items.map((it) => ({
          orderItemId: it.id,
          productName: it.productName,
          boxQuantity: it.boxQuantity,
          pricePerBox: it.pricePerBox,
          totalPrice: it.totalPrice,
        })),
        reason,
        type: type === "exchange" ? "exchange" : "return",
        status: "Requested",
        photos: combinedPhotos,
        photoUrls: combinedPhotos,
        notes: notes || null,
        exchangeItemId: exchangeItemId || null,
        exchangeVariant: exchangeVariant || null,
        exchangeNotes: exchangeNotes || null,
      },
      include: {
        order: {
          select: {
            id: true,
            customerName: true,
            customerPhone: true,
            total: true,
          },
        },
      },
    });

    // Also auto-log an internal complaint/note for staff audit
    await prisma.complaintNote.create({
      data: {
        orderId,
        customerPhone: order.customerPhone,
        customerName: order.customerName,
        note: `[Auto-Logged] ${type.toUpperCase()} raised. Reason: ${reason}. ${notes ? `Notes: ${notes}` : ""}`,
        status: "In Progress",
        priority: type === "exchange" ? "High" : "Medium",
        category: "Return",
        createdBy: "System (Staff Desk)",
      },
    });

    // Notify Vendor (V08: RETURN_REQUEST)
    try {
      const { notify } = await import("@/lib/notifications/service");
      const splits = await prisma.vendorOrderSplit.findMany({
        where: { orderId },
        select: { vendorId: true },
      });
      for (const sp of splits) {
        await notify({
          type: "RETURN_REQUEST",
          vendorId: sp.vendorId,
          data: { orderId, returnId: newReturn.id, reason },
        }).catch(() => {});
      }
    } catch (notifErr) {
      console.warn("[returns/POST] Push notify error:", notifErr);
    }

    return NextResponse.json({ success: true, returnRequest: newReturn });
  } catch (error: any) {
    console.error("Create return API error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to create return request" },
      { status: 500 }
    );
  }
}

const RETURN_STATUSES = ["Requested", "Approved", "Pickup Scheduled", "Received", "Rejected", "Completed"];

// PATCH /api/help/returns - Update a return's status or notes.
// Money never moves here: "Refunded" is set only by lib/refunds.ts, once the refund is really done.
export async function PATCH(req: NextRequest) {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  try {
    const { id, status, notes, refundAmount, refundMethod } = await req.json();

    if (!id) {
      return NextResponse.json({ success: false, error: "Return Request ID is required" }, { status: 400 });
    }
    if (status === "Refunded" || refundAmount || refundMethod) {
      return NextResponse.json({ success: false, error: "Use Process Refund to refund a customer." }, { status: 400 });
    }
    if (status && !RETURN_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: "Unknown return status" }, { status: 400 });
    }

    const current = await prisma.returnRequest.findUnique({ where: { id }, select: { status: true } });
    if (!current) {
      return NextResponse.json({ success: false, error: "Return request not found" }, { status: 404 });
    }
    if (status && current.status === "Refunded") {
      return NextResponse.json({ success: false, error: "This return is already refunded." }, { status: 409 });
    }

    const updated = await prisma.returnRequest.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(status === "Completed" || status === "Rejected" ? { resolvedAt: new Date() } : {}),
      },
      include: { order: true },
    });

    // Notify Customer of Return Status Update (U11)
    if (status && status !== current.status && updated.order?.userId) {
      try {
        const { notify } = await import("@/lib/notifications/service");
        const { getUserNotifyLang, returnStatusCopy } = await import("@/lib/notifications/customer-i18n");
        const copy = returnStatusCopy(await getUserNotifyLang(updated.order.userId), updated.orderId, updated.status);
        await notify({
          type: "RETURN_STATUS",
          userId: updated.order.userId,
          title: copy.title,
          body: copy.body,
          data: { orderId: updated.orderId, status: updated.status },
        });
      } catch (pushErr) {
        console.warn("[returns/PATCH] Customer push error:", pushErr);
      }
    }

    return NextResponse.json({ success: true, returnRequest: updated });
  } catch (error: any) {
    console.error("Update return API error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to update return request" },
      { status: 500 }
    );
  }
}
