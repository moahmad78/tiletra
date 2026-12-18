import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { releaseVendorShare } from "@/lib/vendor-order-release";
import { cancelOrder } from "@/lib/actions/orders";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { getAuthenticatedVendor } from "@/lib/mobile-auth";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/**
 * Handles vendor rejecting an incoming order (via CallKit Decline or alert Reject button).
 * Executes fallback: re-route to next nearest vendor or auto-cancel + stock restoration + refund.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const { id: orderId } = await params;
    const body = await req.json().catch(() => ({}));
    const { reason = "declined_call", notes } = body;

    // 1. Locate vendor order split
    const split = await prisma.vendorOrderSplit.findFirst({
      where: {
        OR: [{ id: orderId }, { orderId: orderId }],
        vendorId: auth.vendor.id,
      },
    });

    if (!split) {
      return mobileApiResponse({ success: false, error: "Order split not found for this vendor" }, 404);
    }

    if (split.fulfillmentStatus === "confirmed" || split.fulfillmentStatus === "delivered") {
      return mobileApiResponse(
        { success: false, error: `Cannot reject order in ${split.fulfillmentStatus} status` },
        400
      );
    }

    const effectiveOrderId = split.orderId;

    // 2. Close only this vendor's share. It is never handed to another vendor.
    const { otherVendorsActive } = await releaseVendorShare({
      orderId: effectiveOrderId,
      vendorId: auth.vendor.id,
      status: "rejected",
      reason: String(reason),
    });

    let fallbackAction = "partial_rejected";
    const reassignedVendorId: string | null = null;

    if (!otherVendorsActive) {
      // Nobody else is fulfilling this order: cancel it (refund + customer notice handled there).
      const cancelled = await cancelOrder({
        orderId: effectiveOrderId,
        reason: `Rejected by vendor: ${reason}`,
        cancelledBy: "vendor",
        vendorId: auth.vendor.id,
      });
      fallbackAction = cancelled.success ? "auto_cancelled" : "needs_admin";
    }

    // 4. Emit real-time WebSocket event
    try {
      const { emitSocketEvent } = await import("@/lib/socket-server-emit");
      await emitSocketEvent({
        room: `order_${effectiveOrderId}`,
        event: "order-status-updated",
        data: {
          orderId: effectiveOrderId,
          status: fallbackAction === "auto_cancelled" ? "Cancelled" : "Partially Rejected",
          reason,
          notes,
        },
      });
    } catch {}

    return mobileApiResponse({
      success: true,
      message: `Order rejected successfully. Fallback: ${fallbackAction}`,
      fallbackAction,
      reassignedVendorId,
    });
  } catch (error: any) {
    console.error("[Vendor Order Reject Error]", error);
    return mobileApiResponse(
      { success: false, error: error?.message || "Failed to process order rejection" },
      500
    );
  }
}
