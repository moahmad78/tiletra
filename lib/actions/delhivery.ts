"use server";

import { prisma } from "@/lib/prisma";
import { checkIsAdmin } from "@/lib/server-auth";
import { safeRevalidate } from "@/lib/formatters";
import {
  createDelhiveryShipmentForSplit,
  calculateDelhiveryShippingCost,
  getDelhiveryLabelUrl,
  scheduleDelhiveryPickup,
  cancelDelhiveryShipment,
  trackDelhiveryShipment,
  registerDelhiveryWarehouse,
  parseVendorPickupLocation,
  mapDelhiveryStatusToFulfillment,
  type CreateDelhiveryShipmentResult,
} from "@/lib/delivery/delhivery";

function getErrMsg(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/**
 * 1. Admin Action: Book Shipment on Delhivery
 */
export async function bookDelhiveryShipmentAction(
  splitId: string,
  shippingMode: "Surface" | "Express" = "Surface",
  forceRebook = false
): Promise<{ success: boolean; message?: string; error?: string; data?: CreateDelhiveryShipmentResult }> {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) {
      return { success: false, error: "Unauthorized: Admin privileges required." };
    }

    if (!splitId) {
      return { success: false, error: "Split ID is required." };
    }

    const res = await createDelhiveryShipmentForSplit({
      splitId,
      shippingMode,
      forceRebook,
    });

    if (!res.success) {
      return { success: false, error: res.error || "Failed to book Delhivery shipment." };
    }

    safeRevalidate("/admin/deliveries");
    safeRevalidate("/admin/orders");

    return {
      success: true,
      message: res.alreadyBooked
        ? `Delhivery shipment already exists (Waybill: ${res.waybill}).`
        : `Delhivery (${shippingMode}) booked! Waybill: ${res.waybill || res.refnum}`,
      data: res,
    };
  } catch (error: unknown) {
    const msg = getErrMsg(error, "Failed to book Delhivery shipment.");
    console.error("[bookDelhiveryShipmentAction Error]:", msg);
    return { success: false, error: msg };
  }
}

/**
 * 2. Admin Action: Check Delhivery Rates & Serviceability for a Split
 */
export async function getDelhiveryRatesForSplitAction(
  splitId: string,
  shippingMode?: "Surface" | "Express"
) {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return { success: false, serviceable: false, error: "Unauthorized" };

    const split = await prisma.vendorOrderSplit.findUnique({
      where: { id: splitId },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            businessAddress: true,
            contactPhone: true,
          },
        },
      },
    });

    if (!split) return { success: false, serviceable: false, error: "Split not found" };

    const order = await prisma.order.findUnique({
      where: { id: split.orderId },
      select: {
        deliveryPostalCode: true,
        shippingAddress: true,
        paymentMethod: true,
      },
    });

    if (!order) return { success: false, serviceable: false, error: "Order not found" };

    const shippingAddress: Record<string, string | undefined> =
      typeof order.shippingAddress === "object" && order.shippingAddress !== null && !Array.isArray(order.shippingAddress)
        ? (order.shippingAddress as Record<string, string | undefined>)
        : {};

    const deliveryPincode =
      order.deliveryPostalCode || shippingAddress.pincode || shippingAddress.postalCode || "";
    const vendorLoc = parseVendorPickupLocation(split.vendor);
    const originPincode = vendorLoc.pincode || "560001";

    const [surfaceQuote, expressQuote] = await Promise.all([
      calculateDelhiveryShippingCost({
        originPincode,
        destinationPincode: deliveryPincode,
        weightKg: split.totalWeightKg || 2.0,
        cod: String(order.paymentMethod || "").toUpperCase() === "COD",
        shippingMode: shippingMode || "Surface",
      }),
      shippingMode
        ? Promise.resolve(null)
        : calculateDelhiveryShippingCost({
            originPincode,
            destinationPincode: deliveryPincode,
            weightKg: split.totalWeightKg || 2.0,
            cod: String(order.paymentMethod || "").toUpperCase() === "COD",
            shippingMode: "Express",
          }),
    ]);

    return {
      ...surfaceQuote,
      deliveryPincode,
      originPincode,
      vendorCity: vendorLoc.city,
      vendorState: vendorLoc.state,
      modes: [
        { ...surfaceQuote, mode: "Surface" as const },
        ...(expressQuote ? [{ ...expressQuote, mode: "Express" as const }] : []),
      ],
    };
  } catch (error: unknown) {
    return {
      success: false,
      serviceable: false,
      error: getErrMsg(error, "Failed to check Delhivery rates"),
    };
  }
}

/**
 * 3. Admin Action: Schedule Delhivery Pickup
 */
export async function scheduleDelhiveryPickupAction(
  splitId: string,
  pickupDate?: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return { success: false, error: "Unauthorized" };

    const split = await prisma.vendorOrderSplit.findUnique({
      where: { id: splitId },
      include: { vendor: true },
    });

    if (!split) return { success: false, error: "Split not found." };

    const reg = await registerDelhiveryWarehouse({
      id: split.vendor.id,
      businessName: split.vendor.businessName,
      contactPhone: split.vendor.contactPhone,
      contactEmail: split.vendor.contactEmail,
      businessAddress: split.vendor.businessAddress,
    });

    if (!reg.success) {
      return { success: false, error: reg.error || "Vendor pickup location registration failed." };
    }

    const res = await scheduleDelhiveryPickup({
      pickupLocation: reg.pickupLocation,
      pickupDate,
      expectedPackageCount: 1,
    });

    if (!res.success) {
      return { success: false, error: res.error || "Failed to schedule Delhivery pickup." };
    }

    return {
      success: true,
      message: `Delhivery pickup scheduled (${res.scheduledDate}). ID: ${res.pickupId}`,
    };
  } catch (error: unknown) {
    return { success: false, error: getErrMsg(error, "Failed to schedule pickup.") };
  }
}

/**
 * 4. Admin Action: Get Delhivery Packing Slip / Label URL
 */
export async function getDelhiveryLabelAction(
  splitId: string
): Promise<{ success: boolean; labelUrl?: string; error?: string }> {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return { success: false, error: "Unauthorized" };

    const split = await prisma.vendorOrderSplit.findUnique({ where: { id: splitId } });
    const waybill = split?.trackingNumber || split?.thirdPartyRef;
    if (!waybill) {
      return { success: false, error: "No Delhivery waybill found for this split." };
    }

    return await getDelhiveryLabelUrl(waybill);
  } catch (error: unknown) {
    return { success: false, error: getErrMsg(error, "Failed to get label URL.") };
  }
}

/**
 * 5. Admin Action: Cancel Delhivery Shipment
 */
export async function cancelDelhiveryShipmentAction(
  splitId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return { success: false, error: "Unauthorized" };

    const res = await cancelDelhiveryShipment({ splitId });
    if (res.success) {
      safeRevalidate("/admin/deliveries");
      safeRevalidate("/admin/orders");
    }
    return res;
  } catch (error: unknown) {
    return { success: false, error: getErrMsg(error, "Failed to cancel Delhivery shipment.") };
  }
}

/**
 * 6. Admin Action: Sync Delhivery Status
 */
export async function syncDelhiveryStatusAction(splitId: string) {
  try {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) return { success: false, error: "Unauthorized" };

    const split = await prisma.vendorOrderSplit.findUnique({ where: { id: splitId } });
    const waybill = split?.trackingNumber || split?.thirdPartyRef;
    if (!split || !waybill) {
      return { success: false, error: "Split has no Delhivery waybill." };
    }

    const tracking = await trackDelhiveryShipment(waybill);
    if (!tracking.success) {
      return { success: false, error: tracking.error || "Could not fetch Delhivery tracking." };
    }

    const mapped = mapDelhiveryStatusToFulfillment(
      tracking.currentStatus || "",
      tracking.statusCode
    );

    if (
      mapped.fulfillmentStatus &&
      mapped.fulfillmentStatus !== split.fulfillmentStatus &&
      !["delivered", "cancelled", "returned"].includes((split.fulfillmentStatus || "").toLowerCase())
    ) {
      const updateData: {
        fulfillmentStatus: string;
        commissionAmount?: number;
        vendorPayoutAmount?: number;
        deliveredAt?: Date;
        paymentCollected?: boolean;
      } = { fulfillmentStatus: mapped.fulfillmentStatus };

      if (mapped.fulfillmentStatus === "delivered") {
        // v2 shares keep the exact payout fixed at checkout; only legacy shares are recomputed.
        if ((split as any).pricingVersion !== 2) {
          const commissionAmount = Number(((split.subtotal * split.commissionRate) / 100).toFixed(2));
          updateData.commissionAmount = commissionAmount;
          updateData.vendorPayoutAmount = Number((split.subtotal - commissionAmount).toFixed(2));
        }
        updateData.deliveredAt = new Date();
        updateData.paymentCollected = true;
      }

      await prisma.vendorOrderSplit.update({
        where: { id: split.id },
        data: updateData,
      });

      // Move the order forward from all its vendor shares and alert the customer once per stage.
      try {
        const { syncParentOrderFromSplits } = await import("@/lib/order-status-notify");
        await syncParentOrderFromSplits(split.orderId, { updatedBy: "delhivery_sync" });
      } catch (syncErr) {
        console.warn("[delhivery] Parent order sync warning:", syncErr);
      }

      safeRevalidate("/admin/deliveries");
    }

    return {
      success: true,
      currentStatus: tracking.currentStatus,
      fulfillmentStatus: mapped.fulfillmentStatus || split.fulfillmentStatus,
      scans: tracking.scans,
      etd: tracking.etd,
    };
  } catch (error: unknown) {
    return { success: false, error: getErrMsg(error, "Failed to sync Delhivery status.") };
  }
}
