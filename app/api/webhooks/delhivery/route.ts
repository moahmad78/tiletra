import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyAdminPush, sendCustomerOrderStatusPush } from "@/lib/push-notifications";
import { emitSocketEvent } from "@/lib/socket-server-emit";
import {
  buildDelhiverySocketRooms,
  computeParentOrderStatus,
  mapDelhiveryStatusToFulfillment,
  shouldAllowSplitTransition,
  verifyDelhiveryWebhook,
} from "@/lib/delivery/delhivery";

export const dynamic = "force-dynamic";

/**
 * Delhivery Shipment Scan Webhook Handler
 *
 * URL: POST /api/webhooks/delhivery?token=<DELHIVERY_WEBHOOK_SECRET>
 * Accepts Delhivery Push API webhook payloads containing Shipment.AWB, ReferenceNo, Status, etc.
 */
interface DelhiveryWebhookPayload {
  Shipment?: {
    AWB?: string;
    awb?: string;
    waybill?: string;
    ReferenceNo?: string;
    reference_no?: string;
    order?: string;
    Status?: {
      Status?: string;
      status?: string;
      StatusType?: string;
      status_type?: string;
    } | string;
    status?: {
      Status?: string;
      status?: string;
      StatusType?: string;
      status_type?: string;
    } | string;
  };
  shipment?: DelhiveryWebhookPayload["Shipment"];
  AWB?: string;
  awb?: string;
  waybill?: string;
  ReferenceNo?: string;
  reference_no?: string;
  order?: string;
  Status?: { Status?: string; status?: string; StatusType?: string; status_type?: string } | string;
  status?: { Status?: string; status?: string; StatusType?: string; status_type?: string } | string;
}

/**
 * Schedules background tasks via Next.js `after()` so the HTTP 200 response
 * flushes before push and Socket.IO dispatches, with safe fallback outside ALS.
 */
function schedulePostResponseWork(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task().catch((err) => {
      console.error("[Delhivery Webhook Async Error]:", err);
    });
  }
}

export async function POST(req: NextRequest) {
  let payload: DelhiveryWebhookPayload;
  try {
    const rawBody = await req.text();
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  if (!verifyDelhiveryWebhook(req.headers, searchParams)) {
    console.warn("[Delhivery Webhook] Unauthorized webhook request rejected.");
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const shipment = payload?.Shipment || payload?.shipment || payload || {};
  const awb = String(shipment.AWB || shipment.awb || shipment.waybill || "").trim();
  const refNo = String(
    shipment.ReferenceNo || shipment.reference_no || shipment.order || ""
  ).trim();
  const statusObj = shipment.Status || shipment.status || {};
  const rawStatus = String(
    (typeof statusObj === "object" ? statusObj.Status || statusObj.status : statusObj) ||
      payload.status ||
      ""
  ).trim();
  const statusType = String(
    (typeof statusObj === "object" ? statusObj.StatusType || statusObj.status_type : "") || ""
  ).trim();

  if (!awb && !refNo) {
    return NextResponse.json(
      { success: false, error: "Missing AWB or ReferenceNo" },
      { status: 400 }
    );
  }

  try {
    const split = await prisma.vendorOrderSplit.findFirst({
      where: {
        OR: [
          ...(awb ? [{ trackingNumber: awb }, { thirdPartyRef: awb }] : []),
          ...(refNo ? [{ thirdPartyRef: refNo }] : []),
        ],
      },
    });

    if (!split) {
      console.warn(`[Delhivery Webhook] Split not found for AWB=${awb}, Ref=${refNo}`);
      return NextResponse.json({
        success: true,
        message: "Shipment acknowledged (not linked to a local split).",
      });
    }

    const mapped = mapDelhiveryStatusToFulfillment(rawStatus, statusType);
    const transition = shouldAllowSplitTransition(split.fulfillmentStatus, mapped.fulfillmentStatus);

    if (!transition.allowed) {
      if (transition.reason === "terminal") {
        return NextResponse.json({
          success: true,
          duplicate: true,
          splitId: split.id,
          fulfillmentStatus: (split.fulfillmentStatus || "").toLowerCase(),
          message: "Split is already in a terminal state.",
        });
      }
      if (transition.reason === "regression") {
        console.warn(
          `[Delhivery Webhook] Out-of-order scan ignored for split ${split.id}: ${split.fulfillmentStatus} -> ${mapped.fulfillmentStatus}`
        );
        return NextResponse.json({
          success: true,
          duplicate: true,
          ignoredOutOfOrder: true,
          splitId: split.id,
          fulfillmentStatus: (split.fulfillmentStatus || "").toLowerCase(),
          message: "Out-of-order status event ignored to prevent regression.",
        });
      }
      return NextResponse.json({
        success: true,
        duplicate: true,
        splitId: split.id,
        fulfillmentStatus: (split.fulfillmentStatus || "").toLowerCase(),
        message: "Duplicate status event ignored.",
      });
    }

    const isDelivered = mapped.fulfillmentStatus === "delivered";
    const isCancelled = mapped.fulfillmentStatus === "cancelled";
    const isReturned = mapped.fulfillmentStatus === "returned";
    const resolvedTracking = split.trackingNumber || awb || null;
    const resolvedCourier = split.courierName || "Delhivery";

    const updateData: {
      fulfillmentStatus: string;
      thirdPartyProvider: string;
      trackingNumber?: string;
      courierName?: string;
      commissionAmount?: number;
      vendorPayoutAmount?: number;
      deliveredAt?: Date;
      paymentCollected?: boolean;
    } = {
      fulfillmentStatus: mapped.fulfillmentStatus,
      thirdPartyProvider: "delhivery",
      ...(awb && !split.trackingNumber ? { trackingNumber: awb, courierName: "Delhivery" } : {}),
    };

    if (isDelivered) {
      // v2 shares keep the exact payout fixed at checkout; only legacy shares are recomputed.
      if ((split as any).pricingVersion !== 2) {
        const commissionAmount = Number(
          ((split.subtotal * split.commissionRate) / 100).toFixed(2)
        );
        updateData.commissionAmount = commissionAmount;
        updateData.vendorPayoutAmount = Number((split.subtotal - commissionAmount).toFixed(2));
      }
      updateData.deliveredAt = new Date();
      updateData.paymentCollected = true;
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const claim = await tx.vendorOrderSplit.updateMany({
        where: {
          id: split.id,
          fulfillmentStatus: split.fulfillmentStatus,
        },
        data: updateData,
      });

      if (claim.count === 0) {
        const latest = await tx.vendorOrderSplit.findUnique({
          where: { id: split.id },
          select: { fulfillmentStatus: true },
        });
        return {
          raced: true as const,
          latestFulfillmentStatus: (latest?.fulfillmentStatus || split.fulfillmentStatus).toLowerCase(),
        };
      }

      const [siblingSplits, existingOrder] = await Promise.all([
        tx.vendorOrderSplit.findMany({
          where: { orderId: split.orderId },
          select: { fulfillmentStatus: true },
        }),
        tx.order.findUnique({
          where: { id: split.orderId },
          select: {
            id: true,
            userId: true,
            customerPhone: true,
            deliveryPhone: true,
            orderStatus: true,
            trackingNumber: true,
            courierName: true,
            deliveredAt: true,
          },
        }),
      ]);

      const nextStatus = computeParentOrderStatus(
        siblingSplits.map((s) => s.fulfillmentStatus),
        existingOrder?.orderStatus
      );

      if (existingOrder) {
        const shouldUpdateStatus = nextStatus !== existingOrder.orderStatus;
        const shouldBackfillTracking = Boolean(!existingOrder.trackingNumber && resolvedTracking);
        const shouldSetDeliveredAt = nextStatus === "Delivered" && !existingOrder.deliveredAt;

        if (shouldUpdateStatus || shouldBackfillTracking || shouldSetDeliveredAt) {
          await tx.order.update({
            where: { id: split.orderId },
            data: {
              ...(shouldUpdateStatus ? { orderStatus: nextStatus } : {}),
              ...(shouldBackfillTracking
                ? { trackingNumber: resolvedTracking, courierName: resolvedCourier }
                : {}),
              ...(shouldSetDeliveredAt ? { deliveredAt: new Date() } : {}),
            },
          });
        }
      }

      return {
        raced: false as const,
        latestFulfillmentStatus: mapped.fulfillmentStatus,
        nextParentOrderStatus: nextStatus,
        parentOrder: existingOrder,
      };
    });

    if (txResult.raced) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        splitId: split.id,
        fulfillmentStatus: txResult.latestFulfillmentStatus,
        message: "Concurrent status transition already processed.",
      });
    }

    const { nextParentOrderStatus, parentOrder } = txResult;
    const targetRooms = buildDelhiverySocketRooms({
      orderId: split.orderId,
      userId: parentOrder?.userId,
      vendorId: split.vendorId,
      customerPhone: parentOrder?.customerPhone,
      deliveryPhone: parentOrder?.deliveryPhone,
    });
    const notifyTimestamp = new Date();

    schedulePostResponseWork(async () => {
      const tasks: Array<{ name: string; run: () => Promise<unknown> }> = [];

      // Alert the customer from the ORDER's change (slowest vendor share), not this one share:
      // a multi-vendor order is only "Delivered" when every share is delivered. Guests included.
      const { stageForTransition } = await import("@/lib/order-status-notify");
      const customerStage =
        parentOrder && nextParentOrderStatus
          ? stageForTransition(parentOrder.orderStatus, nextParentOrderStatus)
          : null;
      if (parentOrder && customerStage) {
        tasks.push({
          name: "customer_push",
          run: async () => {
            await sendCustomerOrderStatusPush(
              parentOrder.userId,
              split.orderId,
              customerStage,
              {
                courierName: resolvedCourier,
                trackingNumber: resolvedTracking || undefined,
              }
            );
          },
        });
      }

      if (isDelivered || isCancelled || isReturned) {
        tasks.push({
          name: "admin_push",
          run: async () => {
            await notifyAdminPush({
              title: `🚚 Delhivery Order ${split.orderId.slice(-6)} ${mapped.fulfillmentStatus.toUpperCase()}`,
              body: `Waybill ${awb || refNo}: ${rawStatus || mapped.orderStatus}`,
              data: { orderId: split.orderId, splitId: split.id, type: "delivery_update", awb },
            });
          },
        });
      }

      tasks.push({
        name: "socket_order_status",
        run: async () => {
          const ok = await emitSocketEvent({
            rooms: targetRooms,
            event: "order-status-updated",
            data: {
              orderId: split.orderId,
              splitId: split.id,
              fulfillmentStatus: mapped.fulfillmentStatus,
              orderStatus: nextParentOrderStatus,
              splitOrderStatus: mapped.orderStatus,
              trackingNumber: resolvedTracking,
              courierName: resolvedCourier,
              deliveryProvider: "delhivery",
              rawStatus,
              updatedAt: notifyTimestamp,
            },
          });
          if (!ok) {
            throw new Error(
              `Socket order-status-updated emission returned false for order=${split.orderId}`
            );
          }
        },
      });

      tasks.push({
        name: "socket_vendor_order",
        run: async () => {
          const ok = await emitSocketEvent({
            rooms: ["admin", "admin-room", `vendor:${split.vendorId}`, `vendor_${split.vendorId}`],
            event: "vendor-order-updated",
            data: {
              orderId: split.orderId,
              splitId: split.id,
              vendorId: split.vendorId,
              fulfillmentStatus: mapped.fulfillmentStatus,
              trackingNumber: resolvedTracking,
              courierName: resolvedCourier,
              updatedAt: notifyTimestamp,
            },
          });
          if (!ok) {
            throw new Error(
              `Socket vendor-order-updated emission returned false for split=${split.id}`
            );
          }
        },
      });

      const settled = await Promise.allSettled(tasks.map((t) => t.run()));
      settled.forEach((res, idx) => {
        if (res.status === "rejected") {
          console.error(
            `[Delhivery Webhook Async Error] task=${tasks[idx].name} orderId=${split.orderId} splitId=${split.id}:`,
            res.reason
          );
        }
      });
    });

    console.info(
      `[Delhivery Webhook] Order ${split.orderId} (Split ${split.id}): ${rawStatus} -> ${mapped.fulfillmentStatus} (Parent: ${nextParentOrderStatus})`
    );

    return NextResponse.json({
      success: true,
      splitId: split.id,
      fulfillmentStatus: mapped.fulfillmentStatus,
      orderStatus: nextParentOrderStatus,
      isTerminal: mapped.isTerminal,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error";
    console.error("[Delhivery Webhook Error]:", msg);
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500 }
    );
  }
}
