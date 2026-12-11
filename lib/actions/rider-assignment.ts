"use server";

import { prisma } from "@/lib/prisma";
import { DELIVERY_CONFIG } from "@/lib/delivery/config";
import { createDelhiveryShipmentForSplit } from "@/lib/delivery/delhivery";

/**
 * Automated Delivery Routing Engine — Delhivery Exclusive
 *
 * Triggered on platform-fulfilled orders/splits.
 * Routes all eligible shipments exclusively through Delhivery.
 * Includes strict duplicate-AWB protection and fails safely without
 * switching to any other external courier provider.
 */
export async function autoAssignNearestRider(
  vendorId: string,
  orderId: string,
  splitId: string
): Promise<{
  assigned: boolean;
  carrier?: string;
  vehicleType?: string;
  alreadyBooked?: boolean;
  fallbackTriggered?: boolean;
  fallbackBookingId?: string;
  error?: string;
}> {
  try {
    const split = await prisma.vendorOrderSplit.findUnique({
      where: { id: splitId },
      select: {
        id: true,
        vendorId: true,
        deliveryMethod: true,
        fulfillmentStatus: true,
        trackingNumber: true,
        thirdPartyRef: true,
        thirdPartyProvider: true,
        totalWeightKg: true,
        isBulky: true,
      },
    });

    if (!split) {
      return { assigned: false, error: "Vendor order split not found." };
    }

    if (split.deliveryMethod !== "platform") {
      return { assigned: false, error: "Self-delivery order — Delhivery booking skipped." };
    }

    // Prevent duplicate shipment/AWB creation
    const existingRef = split.trackingNumber?.trim() || split.thirdPartyRef?.trim();
    if (existingRef && split.fulfillmentStatus?.toLowerCase() !== "cancelled") {
      console.info(
        `[CarrierRouting] Split ${splitId} already has tracking reference (${existingRef}) — skipping duplicate booking.`
      );
      return {
        assigned: false,
        alreadyBooked: true,
        carrier: split.thirdPartyProvider || "delhivery",
        fallbackTriggered: true,
        fallbackBookingId: existingRef,
      };
    }

    if (!DELIVERY_CONFIG.DELHIVERY.ENABLED || !DELIVERY_CONFIG.DELHIVERY.AUTO_ASSIGN_ENABLED) {
      return { assigned: false, error: "Delhivery auto-assignment is disabled." };
    }

    console.info(
      `[CarrierRouting] Order ${orderId} Split ${splitId} (Vendor ${vendorId}): Routing exclusively to Delhivery`
    );

    const result = await createDelhiveryShipmentForSplit({
      splitId,
      shippingMode: DELIVERY_CONFIG.DELHIVERY.DEFAULT_SHIPPING_MODE,
    });

    if (result.success && result.waybill) {
      if (!result.alreadyBooked) {
        try {
          const { notifyAdminPush } = await import("@/lib/push-notifications");
          await notifyAdminPush({
            title: `📦 Delhivery Shipment Booked`,
            body: `Order #${orderId.slice(-6)} — Waybill: ${result.waybill} (${result.courierName || "Delhivery"})`,
            data: { orderId, splitId, type: "delhivery_booked", awb: result.waybill },
          });
        } catch {}
      }

      return {
        assigned: false,
        carrier: "delhivery",
        vehicleType: (split.isBulky || (split.totalWeightKg ?? 0) > 30) ? "cargo" : "courier",
        alreadyBooked: result.alreadyBooked,
        fallbackTriggered: true,
        fallbackBookingId: result.waybill,
      };
    }

    // Fail safely without switching to any other third-party provider
    console.warn(
      `[CarrierRouting] Delhivery booking did not complete for Split ${splitId}: ${result.error}`
    );
    return {
      assigned: false,
      carrier: "delhivery",
      error: result.error || "Delhivery shipment booking failed.",
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Delhivery routing failed.";
    console.error("[CarrierRouting] autoAssignNearestRider error:", msg);
    return { assigned: false, error: msg };
  }
}
