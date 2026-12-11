import { NextRequest, NextResponse } from "next/server";
import { calculateDelhiveryShippingCost } from "@/lib/delivery/delhivery";

/**
 * Live Shipping Rate & Courier Serviceability API (Delhivery Exclusive)
 *
 * GET /api/shipping/calculate?pickup=560001&delivery=110001&weight=2.5&cod=1&mode=Surface
 * POST /api/shipping/calculate
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const pickupPincode = searchParams.get("pickup") || "560001";
    const deliveryPincode = searchParams.get("delivery") || "";
    const weightKg = parseFloat(searchParams.get("weight") || "1.0");
    const cod = searchParams.get("cod") === "1" || searchParams.get("cod") === "true";
    const shippingMode =
      searchParams.get("mode")?.toLowerCase() === "express" ? "Express" : "Surface";

    if (!deliveryPincode || deliveryPincode.replace(/\D/g, "").length !== 6) {
      return NextResponse.json(
        { success: false, error: "A valid 6-digit delivery pincode is required." },
        { status: 400 }
      );
    }

    const result = await calculateDelhiveryShippingCost({
      originPincode: pickupPincode,
      destinationPincode: deliveryPincode,
      weightKg,
      cod,
      shippingMode,
    });

    return NextResponse.json({
      provider: "delhivery",
      ...result,
      success: result.serviceable,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error";
    console.error("[Shipping Calculate GET Error]:", msg);
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      pickupPincode = "560001",
      deliveryPincode,
      weightKg = 1.0,
      cod = false,
      mode,
      shippingMode,
    } = body;

    if (!deliveryPincode || String(deliveryPincode).replace(/\D/g, "").length !== 6) {
      return NextResponse.json(
        { success: false, error: "A valid 6-digit delivery pincode is required." },
        { status: 400 }
      );
    }

    const resolvedMode =
      String(shippingMode || mode || "").toLowerCase() === "express" ? "Express" : "Surface";

    const result = await calculateDelhiveryShippingCost({
      originPincode: String(pickupPincode),
      destinationPincode: String(deliveryPincode),
      weightKg: Number(weightKg),
      cod: Boolean(cod),
      shippingMode: resolvedMode,
    });

    return NextResponse.json({
      provider: "delhivery",
      ...result,
      success: result.serviceable,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error";
    console.error("[Shipping Calculate POST Error]:", msg);
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500 }
    );
  }
}
