import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { trackDelhiveryShipment } from "@/lib/delivery/delhivery";

/**
 * Real-time Order & Shipment Tracking API (Delhivery Exclusive + Legacy Preservation)
 *
 * GET /api/shipping/track?awb=...
 * GET /api/shipping/track?orderId=...
 * GET /api/shipping/track?splitId=...
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const awb = searchParams.get("awb")?.trim();
    const orderId = searchParams.get("orderId")?.trim();
    const splitId = searchParams.get("splitId")?.trim();

    let targetAwb = awb;
    let targetShipmentId: string | undefined;
    let localSplit: {
      id: string;
      fulfillmentStatus: string | null;
      courierName: string | null;
      trackingNumber: string | null;
      thirdPartyRef: string | null;
      thirdPartyProvider: string | null;
    } | null = null;
    let parentOrder: { orderStatus: string | null; courierName: string | null; trackingNumber: string | null } | null = null;

    if (splitId) {
      localSplit = await prisma.vendorOrderSplit.findUnique({
        where: { id: splitId },
      });
      if (localSplit) {
        targetAwb = targetAwb || localSplit.trackingNumber || undefined;
        targetShipmentId = localSplit.thirdPartyRef || undefined;
      }
    } else if (orderId) {
      parentOrder = await prisma.order.findUnique({
        where: { id: orderId },
        select: { orderStatus: true, courierName: true, trackingNumber: true },
      });
      if (!targetAwb && parentOrder?.trackingNumber) {
        targetAwb = parentOrder.trackingNumber;
      }
      localSplit = await prisma.vendorOrderSplit.findFirst({
        where: { orderId },
      });
      if (localSplit) {
        targetAwb = targetAwb || localSplit.trackingNumber || undefined;
        targetShipmentId = localSplit.thirdPartyRef || undefined;
      }
    } else if (targetAwb) {
      localSplit = await prisma.vendorOrderSplit.findFirst({
        where: {
          OR: [{ trackingNumber: targetAwb }, { thirdPartyRef: targetAwb }],
        },
      });
      if (!localSplit) {
        parentOrder = await prisma.order.findFirst({
          where: { trackingNumber: targetAwb },
          select: { orderStatus: true, courierName: true, trackingNumber: true },
        });
      }
    }

    if (!targetAwb && !targetShipmentId) {
      return NextResponse.json(
        {
          success: false,
          error: "No tracking reference or AWB found for this order.",
        },
        { status: 404 }
      );
    }

    const provider = (localSplit?.thirdPartyProvider || "").toLowerCase();
    const isLegacyNonDelhivery =
      Boolean(provider) && provider !== "delhivery" && provider !== "in_house";

    // Preserve historical orders already shipped under legacy couriers without calling removed APIs
    if (isLegacyNonDelhivery) {
      return NextResponse.json({
        success: true,
        historical: true,
        provider,
        awb: targetAwb || targetShipmentId,
        courierName: localSplit?.courierName || parentOrder?.courierName || "Historical Courier",
        currentStatus: localSplit?.fulfillmentStatus || parentOrder?.orderStatus || "Dispatched",
        scans: [],
        split: localSplit
          ? {
              id: localSplit.id,
              fulfillmentStatus: localSplit.fulfillmentStatus,
              courierName: localSplit.courierName,
              trackingNumber: localSplit.trackingNumber,
              thirdPartyProvider: localSplit.thirdPartyProvider,
            }
          : undefined,
      });
    }

    const trackingResult = await trackDelhiveryShipment(targetAwb || targetShipmentId!);

    return NextResponse.json({
      ...trackingResult,
      split: localSplit
        ? {
            id: localSplit.id,
            fulfillmentStatus: localSplit.fulfillmentStatus,
            courierName: localSplit.courierName,
            trackingNumber: localSplit.trackingNumber,
            thirdPartyProvider: localSplit.thirdPartyProvider,
          }
        : undefined,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to retrieve shipment tracking";
    console.error("[Shipping Track API Error]:", msg);
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500 }
    );
  }
}
