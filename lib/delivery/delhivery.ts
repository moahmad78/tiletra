/**
 * IntriHub — Delhivery Logistics API Client & Automation Engine (Sole Provider)
 *
 * Full lifecycle delivery management via Delhivery Express / Surface APIs:
 * 1. Pincode Serviceability Check
 * 2. Shipping Cost & Zone Calculator
 * 3. Waybill / AWB Pre-Fetch
 * 4. Vendor-Specific Pickup Warehouse Registration (multi-vendor locations)
 * 5. Shipment Creation / Manifestation (CMU Create) with Duplicate Guard
 * 6. Real-Time Package Tracking & Timeline Parsing
 * 7. Packing Slip / Shipping Label Retrieval
 * 8. IST Pickup Request Scheduling & Shipment Cancellation
 * 9. Webhook Security Verification & Status Mapping
 */

import crypto from "crypto";
import { prisma } from "@/lib/prisma";

const DELHIVERY_BASE_URL = (
  process.env.DELHIVERY_BASE_URL?.trim() || "https://track.delhivery.com"
).replace(/\/$/, "");

// In-process concurrency guard to prevent duplicate shipment creation from concurrent calls
const inFlightSplitBookings = new Set<string>();

function getDelhiveryToken(): string {
  return process.env.DELHIVERY_API_TOKEN?.trim() || "";
}

function getDelhiveryHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getDelhiveryToken();
  if (!token) {
    throw new Error("DELHIVERY_API_TOKEN is not configured in environment variables.");
  }
  return {
    Authorization: `Token ${token}`,
    Accept: "application/json",
    ...extra,
  };
}

function cleanPhone10(phone?: string | null, fallback = "9876543210"): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return fallback;
}

function getErrMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Chandigarh",
  "Puducherry",
];

/**
 * Parses vendor pincode, city, state, and address from vendor's `businessAddress`.
 * Avoids hardcoding a single city/state for multi-vendor Pan-India operations.
 */
export function parseVendorPickupLocation(vendor: {
  id: string;
  businessName: string;
  businessAddress?: string | null;
  contactPhone?: string | null;
}): {
  address: string;
  pincode: string;
  city: string;
  state: string;
  phone: string;
  warehouseName: string;
} {
  const rawAddress = (vendor.businessAddress || "").trim();
  const pinMatch = rawAddress.match(/\b[1-9]\d{5}\b/);
  const pincode = pinMatch ? pinMatch[0] : "";

  const lower = rawAddress.toLowerCase();
  let state = "";
  for (const st of INDIAN_STATES) {
    if (lower.includes(st.toLowerCase())) {
      state = st;
      break;
    }
  }

  // Extract city from comma-separated address segments (before state/pincode if possible)
  let city = "";
  const parts = rawAddress
    .split(",")
    .map((p) => p.replace(/\b[1-9]\d{5}\b/g, "").replace(/\b(pin|pincode|india)\b[:\-\s]*/gi, "").trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const candidate = parts[parts.length - 1];
    if (state && candidate.toLowerCase() === state.toLowerCase() && parts.length >= 3) {
      city = parts[parts.length - 2];
    } else if (!state || candidate.toLowerCase() !== state.toLowerCase()) {
      city = candidate;
    }
  } else if (parts.length === 1) {
    city = parts[0];
  }

  // Safe default mapping from known 3-digit pincode prefix if city/state missing
  if (!state && pincode) {
    if (pincode.startsWith("56")) state = "Karnataka";
    else if (pincode.startsWith("11")) state = "Delhi";
    else if (pincode.startsWith("40")) state = "Maharashtra";
    else if (pincode.startsWith("50")) state = "Telangana";
    else if (pincode.startsWith("60")) state = "Tamil Nadu";
    else if (pincode.startsWith("70")) state = "West Bengal";
    else if (pincode.startsWith("30")) state = "Rajasthan";
    else if (pincode.startsWith("38")) state = "Gujarat";
    else if (pincode.startsWith("20") || pincode.startsWith("22")) state = "Uttar Pradesh";
  }

  const sanitizedSlug =
    vendor.businessName.replace(/[^a-zA-Z0-9]/g, "").slice(0, 14) || "Vendor";
  const warehouseName = `IntriHub_${sanitizedSlug}_${vendor.id.slice(-6)}`;

  return {
    address: (rawAddress || vendor.businessName).slice(0, 150),
    pincode,
    city: (city || "Bengaluru").slice(0, 40),
    state: (state || "Karnataka").slice(0, 40),
    phone: cleanPhone10(vendor.contactPhone, "9876543210"),
    warehouseName,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. PINCODE SERVICEABILITY CHECK
// ─────────────────────────────────────────────────────────────────────────────

export interface DelhiveryServiceabilityResult {
  serviceable: boolean;
  pincode: string;
  city?: string;
  stateCode?: string;
  codAvailable: boolean;
  prepaidAvailable: boolean;
  pickupAvailable: boolean;
  isOda: boolean;
  maxWeightKg?: number;
  error?: string;
}

export async function checkDelhiveryPincodeServiceability(
  pincode: string
): Promise<DelhiveryServiceabilityResult> {
  const cleanPin = String(pincode || "").replace(/\D/g, "").slice(0, 6);
  if (cleanPin.length !== 6) {
    return {
      serviceable: false,
      pincode: cleanPin,
      codAvailable: false,
      prepaidAvailable: false,
      pickupAvailable: false,
      isOda: false,
      error: "Invalid 6-digit pincode.",
    };
  }

  try {
    const res = await fetch(
      `${DELHIVERY_BASE_URL}/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(cleanPin)}`,
      {
        method: "GET",
        headers: getDelhiveryHeaders(),
        cache: "no-store",
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        serviceable: false,
        pincode: cleanPin,
        codAvailable: false,
        prepaidAvailable: false,
        pickupAvailable: false,
        isOda: false,
        error: data?.Error || data?.message || `Delhivery HTTP ${res.status}`,
      };
    }

    const postal = data?.delivery_codes?.[0]?.postal_code;
    if (!postal) {
      return {
        serviceable: false,
        pincode: cleanPin,
        codAvailable: false,
        prepaidAvailable: false,
        pickupAvailable: false,
        isOda: false,
        error: "Pincode is not serviceable by Delhivery.",
      };
    }

    const codAvailable = postal.cod === "Y";
    const prepaidAvailable = postal.pre_paid === "Y";
    const pickupAvailable = postal.pickup === "Y";

    return {
      serviceable: codAvailable || prepaidAvailable || pickupAvailable,
      pincode: cleanPin,
      city: postal.city || undefined,
      stateCode: postal.state_code || undefined,
      codAvailable,
      prepaidAvailable,
      pickupAvailable,
      isOda: postal.is_oda === "Y",
      maxWeightKg: Number(postal.max_weight || 0) || undefined,
    };
  } catch (error: unknown) {
    const msg = getErrMessage(error, "Delhivery serviceability request failed.");
    console.error("[Delhivery Serviceability Error]:", msg);
    return {
      serviceable: false,
      pincode: cleanPin,
      codAvailable: false,
      prepaidAvailable: false,
      pickupAvailable: false,
      isOda: false,
      error: msg,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. SHIPPING COST CALCULATOR
// ─────────────────────────────────────────────────────────────────────────────

export interface DelhiveryRateParams {
  originPincode: string;
  destinationPincode: string;
  weightKg: number;
  cod?: boolean;
  shippingMode?: "Surface" | "Express";
}

export interface DelhiveryRateResult {
  success: boolean;
  serviceable: boolean;
  zone?: string;
  totalAmount?: number;
  grossAmount?: number;
  quoteAvailable: boolean;
  mode: "Surface" | "Express";
  city?: string;
  stateCode?: string;
  codAvailable?: boolean;
  prepaidAvailable?: boolean;
  isOda?: boolean;
  error?: string;
}

export async function calculateDelhiveryShippingCost(
  params: DelhiveryRateParams
): Promise<DelhiveryRateResult> {
  const mode =
    params.shippingMode ||
    (process.env.DELHIVERY_SHIPPING_MODE === "Express" ? "Express" : "Surface");
  const origin = String(params.originPincode || "").replace(/\D/g, "").slice(0, 6);
  const dest = String(params.destinationPincode || "").replace(/\D/g, "").slice(0, 6);

  if (origin.length !== 6 || dest.length !== 6) {
    return {
      success: false,
      serviceable: false,
      quoteAvailable: false,
      mode,
      error: "Valid 6-digit origin and destination pincodes are required.",
    };
  }

  try {
    const serviceability = await checkDelhiveryPincodeServiceability(dest);
    if (!serviceability.serviceable) {
      return {
        success: false,
        serviceable: false,
        quoteAvailable: false,
        mode,
        error: serviceability.error || "Destination pincode is not serviceable by Delhivery.",
      };
    }

    if (params.cod && !serviceability.codAvailable) {
      return {
        success: false,
        serviceable: false,
        quoteAvailable: false,
        mode,
        city: serviceability.city,
        stateCode: serviceability.stateCode,
        codAvailable: false,
        prepaidAvailable: serviceability.prepaidAvailable,
        isOda: serviceability.isOda,
        error: `COD is not serviceable for pincode ${dest} on Delhivery.`,
      };
    }

    const md = mode === "Express" ? "E" : "S";
    const pt = params.cod ? "COD" : "Pre-paid";
    const weightGrams = Math.max(250, Math.round((params.weightKg || 1) * 1000));

    const url = `${DELHIVERY_BASE_URL}/api/kinko/v1/invoice/charges/.json?md=${md}&ss=Delivered&d_pin=${dest}&o_pin=${origin}&cgm=${weightGrams}&pt=${encodeURIComponent(pt)}`;
    const res = await fetch(url, {
      method: "GET",
      headers: getDelhiveryHeaders(),
      cache: "no-store",
    });

    const data = await res.json().catch(() => []);
    const quote = Array.isArray(data) ? data[0] : data;
    const totalAmount = Number(quote?.total_amount || 0);
    const grossAmount = Number(quote?.gross_amount || 0);

    return {
      success: res.ok,
      serviceable: true,
      mode,
      zone: quote?.zone || undefined,
      totalAmount,
      grossAmount,
      quoteAvailable: totalAmount > 0,
      city: serviceability.city,
      stateCode: serviceability.stateCode,
      codAvailable: serviceability.codAvailable,
      prepaidAvailable: serviceability.prepaidAvailable,
      isOda: serviceability.isOda,
    };
  } catch (error: unknown) {
    const msg = getErrMessage(error, "Failed to calculate Delhivery freight charges.");
    console.error("[Delhivery Rate Error]:", msg);
    return {
      success: false,
      serviceable: false,
      quoteAvailable: false,
      mode,
      error: msg,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. WAYBILL PRE-FETCH & VENDOR-SPECIFIC PICKUP WAREHOUSE REGISTRATION
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchDelhiveryWaybill(): Promise<string | null> {
  try {
    const res = await fetch(`${DELHIVERY_BASE_URL}/waybill/api/bulk/json/?count=1`, {
      method: "GET",
      headers: getDelhiveryHeaders(),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const text = (await res.text()).trim();
    const cleaned = text.replace(/^"|"$/g, "").split(",")[0]?.trim();
    return cleaned && cleaned.length >= 6 ? cleaned : null;
  } catch (err) {
    console.warn("[Delhivery] Waybill pre-fetch warning:", err);
    return null;
  }
}

export async function registerDelhiveryWarehouse(vendor: {
  id: string;
  businessName: string;
  contactPhone: string;
  contactEmail?: string | null;
  businessAddress?: string | null;
  contactPerson?: string | null;
}): Promise<{
  success: boolean;
  pickupLocation: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  address: string;
  created: boolean;
  error?: string;
}> {
  const parsed = parseVendorPickupLocation(vendor);

  // Explicit single-warehouse override if explicitly configured for centralized operations
  const configuredLocation = process.env.DELHIVERY_PICKUP_LOCATION?.trim();
  if (configuredLocation) {
    return {
      success: true,
      pickupLocation: configuredLocation,
      city: parsed.city,
      state: parsed.state,
      pincode: parsed.pincode || "560001",
      phone: parsed.phone,
      address: parsed.address,
      created: false,
    };
  }

  if (!parsed.pincode) {
    return {
      success: false,
      pickupLocation: parsed.warehouseName,
      city: parsed.city,
      state: parsed.state,
      pincode: "",
      phone: parsed.phone,
      address: parsed.address,
      created: false,
      error: `Vendor "${vendor.businessName}" is missing a valid 6-digit pickup pincode in businessAddress.`,
    };
  }

  const registeredName =
    process.env.DELHIVERY_REGISTERED_NAME?.trim() || vendor.businessName.slice(0, 80);

  try {
    const payload = {
      name: parsed.warehouseName,
      registered_name: registeredName,
      contact_person: (vendor.contactPerson?.trim() || vendor.businessName || "Warehouse Manager").slice(0, 80),
      email: vendor.contactEmail || "dispatch@intrihub.com",
      phone: parsed.phone,
      address: parsed.address,
      city: parsed.city,
      state: parsed.state,
      country: "India",
      pin: parsed.pincode,
      return_address: parsed.address,
      return_pin: parsed.pincode,
      return_city: parsed.city,
      return_state: parsed.state,
      return_country: "India",
    };

    const res = await fetch(`${DELHIVERY_BASE_URL}/api/backend/clientwarehouse/create/`, {
      method: "POST",
      headers: getDelhiveryHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success !== false) {
      console.info(`[Delhivery Warehouse] Registered pickup location "${parsed.warehouseName}" (created).`);
      return {
        success: true,
        pickupLocation: parsed.warehouseName,
        city: parsed.city,
        state: parsed.state,
        pincode: parsed.pincode,
        phone: parsed.phone,
        address: parsed.address,
        created: true,
      };
    }

    const errStr = JSON.stringify(data || "").toLowerCase();
    if (errStr.includes("already exist") || errStr.includes("duplicate")) {
      console.info(`[Delhivery Warehouse] Pickup location "${parsed.warehouseName}" already exists.`);
      return {
        success: true,
        pickupLocation: parsed.warehouseName,
        city: parsed.city,
        state: parsed.state,
        pincode: parsed.pincode,
        phone: parsed.phone,
        address: parsed.address,
        created: false,
      };
    }

    const errMsg = data?.error?.[0] || data?.message || data?.error || `Warehouse HTTP ${res.status}`;
    console.warn("[Delhivery Warehouse Register Warning]:", errMsg);
    return {
      success: false,
      pickupLocation: parsed.warehouseName,
      city: parsed.city,
      state: parsed.state,
      pincode: parsed.pincode,
      phone: parsed.phone,
      address: parsed.address,
      created: false,
      error: String(errMsg),
    };
  } catch (err: unknown) {
    const msg = getErrMessage(err, "Failed to register Delhivery pickup warehouse.");
    console.warn("[Delhivery Warehouse Register Error]:", msg);
    return {
      success: false,
      pickupLocation: parsed.warehouseName,
      city: parsed.city,
      state: parsed.state,
      pincode: parsed.pincode,
      phone: parsed.phone,
      address: parsed.address,
      created: false,
      error: msg,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SHIPMENT CREATION / MANIFESTATION (CMU CREATE) WITH IDEMPOTENCY
// ─────────────────────────────────────────────────────────────────────────────

export interface CreateDelhiveryShipmentResult {
  success: boolean;
  alreadyBooked?: boolean;
  waybill?: string;
  uploadWbn?: string;
  refnum?: string;
  courierName?: string;
  labelUrl?: string;
  trackingUrl?: string;
  error?: string;
  rawResponse?: Record<string, unknown>;
}

const WAREHOUSE_PROPAGATION_RETRY_DELAY_MS = 3000;

function isWarehouseNotFoundError(message: string): boolean {
  return message.toLowerCase().includes("clientwarehouse matching query does not exist");
}

async function submitDelhiveryCmuCreate(formBody: string): Promise<{
  ok: boolean;
  waybill: string;
  pkg: Record<string, unknown> | null;
  data: Record<string, unknown>;
  remark: string;
}> {
  const res = await fetch(`${DELHIVERY_BASE_URL}/api/cmu/create.json`, {
    method: "POST",
    headers: getDelhiveryHeaders({
      "Content-Type": "application/x-www-form-urlencoded",
    }),
    body: formBody,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const packages = Array.isArray(data?.packages) ? data.packages : [];
  const pkg = (packages[0] && typeof packages[0] === "object"
    ? packages[0]
    : null) as Record<string, unknown> | null;
  const waybill = String(pkg?.waybill || "").trim();

  const ok = Boolean(
    res.ok && data?.success === true && waybill && !(pkg && pkg.status === "Fail")
  );
  const rmrsText =
    Array.isArray(data?.rmrs) && data.rmrs.length > 0
      ? data.rmrs.map((r) => String(r)).filter(Boolean).join("; ")
      : "";
  const remark = ok
    ? ""
    : String(
        (Array.isArray(pkg?.remarks) ? pkg.remarks.join("; ") : pkg?.remarks) ||
          rmrsText ||
          data?.rmk ||
          data?.error ||
          `Delhivery HTTP ${res.status}`
      );

  return { ok, waybill, pkg, data, remark };
}

export async function createDelhiveryShipmentForSplit(params: {
  splitId: string;
  shippingMode?: "Surface" | "Express";
  pickupLocationOverride?: string;
  forceRebook?: boolean;
  ewaybill?: string;
  warehouseRetryDelayMs?: number;
}): Promise<CreateDelhiveryShipmentResult> {
  const {
    splitId,
    forceRebook = false,
    warehouseRetryDelayMs = WAREHOUSE_PROPAGATION_RETRY_DELAY_MS,
  } = params;

  if (!splitId) {
    return { success: false, error: "Split ID is required." };
  }

  if (inFlightSplitBookings.has(splitId)) {
    return {
      success: false,
      error: "A Delhivery booking is already in progress for this shipment.",
    };
  }

  inFlightSplitBookings.add(splitId);

  try {
    if (!getDelhiveryToken()) {
      return {
        success: false,
        error: "DELHIVERY_API_TOKEN is not configured in environment.",
      };
    }

    const split = await prisma.vendorOrderSplit.findUnique({
      where: { id: splitId },
      include: { vendor: true },
    });

    if (!split) {
      return { success: false, error: `VendorOrderSplit ${splitId} not found.` };
    }

    // Duplicate booking prevention: never manifest a second AWB for an active split
    const existingAwb = split.trackingNumber?.trim() || split.thirdPartyRef?.trim();
    const splitStatus = (split.fulfillmentStatus || "").toLowerCase();
    if (existingAwb && !(forceRebook && splitStatus === "cancelled")) {
      return {
        success: true,
        alreadyBooked: true,
        waybill: existingAwb,
        refnum: split.thirdPartyRef || existingAwb,
        courierName: split.courierName || "Delhivery",
        labelUrl: `/api/shipping/label?provider=delhivery&waybill=${encodeURIComponent(existingAwb)}`,
        trackingUrl: `https://www.delhivery.com/track/package/${encodeURIComponent(existingAwb)}`,
      };
    }

    if (splitStatus === "delivered") {
      return {
        success: false,
        error: "Cannot create a shipment for an already delivered split.",
      };
    }

    const order = await prisma.order.findUnique({
      where: { id: split.orderId },
      include: {
        items: {
          where: { vendorId: split.vendorId },
        },
      },
    });

    if (!order) {
      return { success: false, error: `Parent Order ${split.orderId} not found.` };
    }

    // 1. Register / resolve vendor-specific pickup location
    const parsedPickup = parseVendorPickupLocation({
      id: split.vendor.id,
      businessName: split.vendor.businessName,
      businessAddress: split.vendor.businessAddress,
      contactPhone: split.vendor.contactPhone,
    });

    const pickupReg = params.pickupLocationOverride
      ? {
          success: true,
          pickupLocation: params.pickupLocationOverride,
          city: parsedPickup.city,
          state: parsedPickup.state,
          pincode: parsedPickup.pincode || "560001",
          phone: parsedPickup.phone,
          address: parsedPickup.address,
          error: undefined as string | undefined,
        }
      : await registerDelhiveryWarehouse({
          id: split.vendor.id,
          businessName: split.vendor.businessName,
          contactPhone: split.vendor.contactPhone,
          contactEmail: split.vendor.contactEmail,
          businessAddress: split.vendor.businessAddress,
        });

    if (!pickupReg.success) {
      return {
        success: false,
        error: pickupReg.error || "Failed to validate/register vendor pickup warehouse on Delhivery.",
      };
    }

    // 2. Resolve customer drop details
    const shippingAddress: Record<string, string | undefined> =
      typeof order.shippingAddress === "object" &&
      order.shippingAddress !== null &&
      !Array.isArray(order.shippingAddress)
        ? (order.shippingAddress as Record<string, string | undefined>)
        : {};

    const customerName = (order.deliveryName || order.customerName || "Customer").trim();
    const customerPhone = cleanPhone10(order.deliveryPhone || order.customerPhone, "");
    if (!customerPhone) {
      return {
        success: false,
        error: "Valid 10-digit customer phone number is required for Delhivery booking.",
      };
    }

    const deliveryAddress = (
      order.deliveryAddress ||
      [
        order.deliveryHouseNumber,
        order.deliveryBuildingName,
        order.deliveryStreet || shippingAddress.street || shippingAddress.line1,
        order.deliveryArea || shippingAddress.area,
        order.deliveryLandmark,
      ]
        .filter(Boolean)
        .join(", ") ||
      "Delivery Address"
    ).slice(0, 180);

    const deliveryCity = order.deliveryCity || shippingAddress.city || "Bengaluru";
    const deliveryState = order.deliveryState || shippingAddress.state || "Karnataka";
    const deliveryPincode = (
      order.deliveryPostalCode ||
      shippingAddress.pincode ||
      shippingAddress.postalCode ||
      ""
    )
      .replace(/\D/g, "")
      .slice(0, 6);

    if (deliveryPincode.length !== 6) {
      return {
        success: false,
        error: `Invalid delivery pincode (${deliveryPincode || "missing"}) for Delhivery booking.`,
      };
    }

    // Verify serviceability before committing shipment manifestation
    const isCod = String(order.paymentMethod || "").toUpperCase() === "COD";
    const svc = await checkDelhiveryPincodeServiceability(deliveryPincode);
    if (!svc.serviceable) {
      return {
        success: false,
        error: svc.error || `Delivery pincode ${deliveryPincode} is not serviceable by Delhivery.`,
      };
    }
    if (isCod && !svc.codAvailable) {
      return {
        success: false,
        error: `COD delivery is not supported for pincode ${deliveryPincode} on Delhivery.`,
      };
    }

    // Conditional GST e-waybill check for shipments above ₹50,000 (stop before pre-fetching waybill)
    const shipmentAmount = Number(split.subtotal || 0);
    const ewaybill = params.ewaybill?.trim() || "";
    if (shipmentAmount > 50000 && !ewaybill) {
      return {
        success: false,
        error: `E-waybill number is required for shipments above ₹50,000 (split subtotal: ₹${Math.round(shipmentAmount)}).`,
      };
    }

    // 3. Pre-fetch waybill (gives us explicit AWB before manifestation)
    const preWaybill = await fetchDelhiveryWaybill();

    const totalWeightKg = Math.max(0.5, Number(split.totalWeightKg || 1));
    const weightGrams = Math.round(totalWeightKg * 1000);
    const isBulky = split.isBulky || totalWeightKg > 30;
    const shippingMode =
      params.shippingMode ||
      (process.env.DELHIVERY_SHIPPING_MODE === "Express" ? "Express" : "Surface");

    const productsDesc =
      order.items && order.items.length > 0
        ? order.items.map((i) => `${i.productName} x${i.boxQuantity}`).join(", ").slice(0, 180)
        : `IntriHub Materials Split #${split.id.slice(-6)}`;

    const totalQty =
      order.items && order.items.length > 0
        ? order.items.reduce((acc, item) => acc + (item.boxQuantity || 1), 0)
        : 1;

    const rebookSuffix =
      forceRebook && splitStatus === "cancelled" ? `-${Date.now().toString(36).slice(-4)}` : "";
    const externalOrderId = `IH-${order.id.slice(-6)}-${split.id.slice(-4)}${rebookSuffix}`;

    const cmuData = {
      shipments: [
        {
          name: customerName,
          add: deliveryAddress,
          pin: deliveryPincode,
          city: deliveryCity,
          state: deliveryState,
          country: "India",
          phone: customerPhone,
          order: externalOrderId,
          payment_mode: isCod ? "COD" : "Prepaid",
          return_pin: pickupReg.pincode,
          return_city: pickupReg.city,
          return_phone: pickupReg.phone,
          return_add: pickupReg.address,
          return_state: pickupReg.state,
          return_country: "India",
          products_desc: productsDesc,
          hsn_code: "6907",
          cod_amount: isCod ? String(Math.round(split.subtotal)) : "0",
          order_date: new Date().toISOString().replace("T", " ").substring(0, 19),
          total_amount: String(Math.round(split.subtotal)),
          seller_add: pickupReg.address,
          seller_name: split.vendor.businessName.slice(0, 80),
          seller_inv: externalOrderId,
          quantity: String(totalQty),
          ...(preWaybill ? { waybill: preWaybill } : {}),
          ...(ewaybill ? { ewaybill } : {}),
          shipment_length: String(isBulky ? 80 : 30),
          shipment_width: String(isBulky ? 60 : 25),
          shipment_height: String(isBulky ? 40 : 20),
          weight: String(weightGrams),
          shipping_mode: shippingMode,
          address_type: "home",
        },
      ],
      pickup_location: {
        name: pickupReg.pickupLocation,
        add: pickupReg.address,
        city: pickupReg.city,
        state: pickupReg.state,
        pin: pickupReg.pincode,
        country: "India",
        phone: pickupReg.phone,
      },
    };

    const formBody = `format=json&data=${encodeURIComponent(JSON.stringify(cmuData))}`;

    // Bounded retry (max 1 retry after ~3s) exclusively for newly created warehouse propagation lag
    const maxAttempts = 2;
    let attemptResult: Awaited<ReturnType<typeof submitDelhiveryCmuCreate>> | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      console.info(
        `[Delhivery CMU] Attempt ${attempt}/${maxAttempts} for Split ${splitId} (order=${externalOrderId}, pickup="${pickupReg.pickupLocation}")`
      );

      attemptResult = await submitDelhiveryCmuCreate(formBody);

      if (attemptResult.ok) {
        console.info(
          `[Delhivery CMU] Attempt ${attempt}/${maxAttempts} succeeded for Split ${splitId} (waybill=${attemptResult.waybill})`
        );
        break;
      }

      const canRetryWarehouse =
        attempt < maxAttempts && isWarehouseNotFoundError(attemptResult.remark);

      if (!canRetryWarehouse) {
        console.error(
          `[Delhivery CMU Create Error] Attempt ${attempt}/${maxAttempts} failed for Split ${splitId}:`,
          attemptResult.remark
        );
        return {
          success: false,
          error: attemptResult.remark,
          rawResponse: attemptResult.data,
        };
      }

      console.warn(
        `[Delhivery CMU] Warehouse "${pickupReg.pickupLocation}" not yet propagated for Split ${splitId} — waiting ${warehouseRetryDelayMs}ms before retry ${attempt + 1}/${maxAttempts}.`
      );
      await new Promise((resolve) => setTimeout(resolve, warehouseRetryDelayMs));

      // Re-check DB before retrying in case another process/action booked an AWB meanwhile
      const latestSplit = await prisma.vendorOrderSplit.findUnique({
        where: { id: splitId },
        select: { trackingNumber: true, thirdPartyRef: true, thirdPartyProvider: true, courierName: true, fulfillmentStatus: true },
      });
      const latestAwb = latestSplit?.trackingNumber?.trim() || latestSplit?.thirdPartyRef?.trim();
      const latestStatus = (latestSplit?.fulfillmentStatus || "").toLowerCase();
      if (latestAwb && !(forceRebook && latestStatus === "cancelled")) {
        console.info(
          `[Delhivery CMU] Split ${splitId} was booked concurrently (${latestAwb}) during retry wait — skipping retry.`
        );
        return {
          success: true,
          alreadyBooked: true,
          waybill: latestAwb,
          refnum: latestSplit?.thirdPartyRef || latestAwb,
          courierName: latestSplit?.courierName || "Delhivery",
          labelUrl: `/api/shipping/label?provider=delhivery&waybill=${encodeURIComponent(latestAwb)}`,
          trackingUrl: `https://www.delhivery.com/track/package/${encodeURIComponent(latestAwb)}`,
        };
      }
    }

    if (!attemptResult || !attemptResult.ok) {
      return {
        success: false,
        error: attemptResult?.remark || "Delhivery shipment manifestation failed.",
        rawResponse: attemptResult?.data,
      };
    }

    const { data, pkg, waybill } = attemptResult;
    const refnum = typeof pkg?.refnum === "string" ? pkg.refnum : externalOrderId;

    const courierLabel = `Delhivery ${shippingMode}`;

    await prisma.vendorOrderSplit.update({
      where: { id: splitId },
      data: {
        thirdPartyRef: waybill,
        trackingNumber: waybill,
        thirdPartyProvider: "delhivery",
        courierName: courierLabel,
        vehicleType: isBulky ? "cargo" : "courier",
        fulfillmentStatus: "ready_for_pickup",
      },
    });

    await prisma.order
      .update({
        where: { id: order.id },
        data: {
          trackingNumber: waybill,
          courierName: courierLabel,
        },
      })
      .catch(() => {});

    return {
      success: true,
      waybill,
      uploadWbn: typeof data?.upload_wbn === "string" ? data.upload_wbn : undefined,
      refnum,
      courierName: courierLabel,
      labelUrl: `/api/shipping/label?provider=delhivery&waybill=${encodeURIComponent(waybill)}`,
      trackingUrl: `https://www.delhivery.com/track/package/${encodeURIComponent(waybill)}`,
      rawResponse: data,
    };
  } catch (error: unknown) {
    const msg = getErrMessage(error, "Failed to create shipment on Delhivery.");
    console.error("[Delhivery Create Shipment Error]:", msg);
    return {
      success: false,
      error: msg,
    };
  } finally {
    inFlightSplitBookings.delete(splitId);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. REAL-TIME SHIPMENT TRACKING
// ─────────────────────────────────────────────────────────────────────────────

export interface DelhiveryTrackingResult {
  success: boolean;
  provider: "delhivery";
  awb?: string;
  courierName: string;
  currentStatus?: string;
  statusCode?: string;
  origin?: string;
  destination?: string;
  etd?: string;
  scans: Array<{
    date: string;
    activity: string;
    location: string;
    instructions?: string;
  }>;
  error?: string;
}

export async function trackDelhiveryShipment(
  waybillOrRef: string
): Promise<DelhiveryTrackingResult> {
  const cleanRef = String(waybillOrRef || "").trim();
  if (!cleanRef) {
    return {
      success: false,
      provider: "delhivery",
      courierName: "Delhivery",
      scans: [],
      error: "Waybill / AWB number is required.",
    };
  }

  try {
    const res = await fetch(
      `${DELHIVERY_BASE_URL}/api/v1/packages/json/?waybill=${encodeURIComponent(cleanRef)}`,
      {
        method: "GET",
        headers: getDelhiveryHeaders(),
        cache: "no-store",
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        provider: "delhivery",
        courierName: "Delhivery",
        scans: [],
        error: data?.Error || data?.message || `Delhivery tracking HTTP ${res.status}`,
      };
    }

    const shipment = data?.ShipmentData?.[0]?.Shipment;
    if (!shipment) {
      return {
        success: false,
        provider: "delhivery",
        awb: cleanRef,
        courierName: "Delhivery",
        scans: [],
        error: data?.Error || "Shipment not found in Delhivery.",
      };
    }

    interface DelhiveryScanEntry {
      ScanDetail?: {
        ScanDateTime?: string;
        StatusDateTime?: string;
        Scan?: string;
        Instructions?: string;
        ScannedLocation?: string;
      };
      ScanDateTime?: string;
      StatusDateTime?: string;
      Scan?: string;
      Instructions?: string;
      ScannedLocation?: string;
    }

    const rawScans: DelhiveryScanEntry[] = Array.isArray(shipment.Scans) ? shipment.Scans : [];
    const scans = rawScans
      .map((item) => {
        const d = item?.ScanDetail || item || {};
        return {
          date: d.ScanDateTime || d.StatusDateTime || "",
          activity: d.Scan || d.Instructions || "In Transit",
          location: d.ScannedLocation || "",
          instructions: d.Instructions || undefined,
        };
      })
      .reverse();

    return {
      success: true,
      provider: "delhivery",
      awb: shipment.AWB || cleanRef,
      courierName: "Delhivery",
      currentStatus: shipment.Status?.Status || scans[0]?.activity || "Manifested",
      statusCode: shipment.Status?.StatusType || undefined,
      origin: shipment.Origin || undefined,
      destination: shipment.Destination || undefined,
      etd: shipment.ExpectedDeliveryDate || undefined,
      scans,
    };
  } catch (error: unknown) {
    const msg = getErrMessage(error, "Failed to fetch Delhivery tracking.");
    console.error("[Delhivery Track Error]:", msg);
    return {
      success: false,
      provider: "delhivery",
      awb: cleanRef,
      courierName: "Delhivery",
      scans: [],
      error: msg,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. LABEL, PICKUP REQUEST & CANCELLATION
// ─────────────────────────────────────────────────────────────────────────────

export async function getDelhiveryLabelUrl(
  waybill: string
): Promise<{ success: boolean; labelUrl?: string; error?: string }> {
  const cleanAwb = String(waybill || "").trim();
  if (!cleanAwb) {
    return { success: false, error: "Waybill number is missing." };
  }

  try {
    const res = await fetch(
      `${DELHIVERY_BASE_URL}/api/p/packing_slip?wbns=${encodeURIComponent(cleanAwb)}&pdf=true`,
      {
        method: "GET",
        headers: getDelhiveryHeaders(),
      }
    );

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json().catch(() => ({}));
      const link = data?.packages?.[0]?.pdf_download_link || data?.pdf_download_link;
      return {
        success: res.ok,
        labelUrl:
          link || `/api/shipping/label?provider=delhivery&waybill=${encodeURIComponent(cleanAwb)}`,
      };
    }

    if (res.ok) {
      return {
        success: true,
        labelUrl: `/api/shipping/label?provider=delhivery&waybill=${encodeURIComponent(cleanAwb)}`,
      };
    }

    return { success: false, error: `Delhivery label HTTP ${res.status}` };
  } catch (error: unknown) {
    return { success: false, error: getErrMessage(error, "Failed to retrieve Delhivery label.") };
  }
}

function getDefaultIstPickupSlot(explicitDate?: string, explicitTime?: string) {
  if (explicitDate) {
    return { dateStr: explicitDate, timeStr: explicitTime || "11:00:00" };
  }
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const istHour = nowIst.getUTCHours();
  // If past 14:00 IST cutoff, schedule for next day morning slot
  if (istHour >= 14) {
    nowIst.setUTCDate(nowIst.getUTCDate() + 1);
    return {
      dateStr: nowIst.toISOString().slice(0, 10),
      timeStr: explicitTime || "11:00:00",
    };
  }
  return {
    dateStr: nowIst.toISOString().slice(0, 10),
    timeStr: explicitTime || "15:00:00",
  };
}

export async function scheduleDelhiveryPickup(params: {
  pickupLocation: string;
  pickupDate?: string;
  pickupTime?: string;
  expectedPackageCount?: number;
}): Promise<{ success: boolean; pickupId?: string; scheduledDate?: string; error?: string }> {
  try {
    const { dateStr, timeStr } = getDefaultIstPickupSlot(
      params.pickupDate,
      params.pickupTime
    );

    const res = await fetch(`${DELHIVERY_BASE_URL}/fm/request/new/`, {
      method: "POST",
      headers: getDelhiveryHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        pickup_location: params.pickupLocation,
        pickup_date: dateStr,
        pickup_time: timeStr,
        expected_package_count: params.expectedPackageCount || 1,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) {
      return {
        success: false,
        error:
          data?.error?.message ||
          data?.message ||
          data?.data?.message ||
          `Delhivery pickup HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      pickupId: String(data?.pickup_id || data?.pr_id || "Confirmed"),
      scheduledDate: `${dateStr} ${timeStr}`,
    };
  } catch (error: unknown) {
    return { success: false, error: getErrMessage(error, "Failed to schedule Delhivery pickup.") };
  }
}

export async function cancelDelhiveryShipment(params: {
  splitId?: string;
  waybill?: string;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    let targetWaybill = params.waybill;
    const splitId = params.splitId;

    if (!targetWaybill && splitId) {
      const split = await prisma.vendorOrderSplit.findUnique({ where: { id: splitId } });
      targetWaybill = split?.trackingNumber || split?.thirdPartyRef || undefined;
    }

    if (!targetWaybill) {
      return { success: false, error: "No Delhivery waybill found to cancel." };
    }

    const res = await fetch(`${DELHIVERY_BASE_URL}/api/p/edit`, {
      method: "POST",
      headers: getDelhiveryHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        waybill: targetWaybill,
        cancellation: "true",
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.status === false) {
      return {
        success: false,
        error:
          data?.error || data?.Remark || data?.message || `Delhivery cancel HTTP ${res.status}`,
      };
    }

    if (splitId) {
      await prisma.vendorOrderSplit.update({
        where: { id: splitId },
        data: {
          fulfillmentStatus: "cancelled",
        },
      });
    }

    return {
      success: true,
      message: `Delhivery shipment ${targetWaybill} cancelled successfully.`,
    };
  } catch (error: unknown) {
    return { success: false, error: getErrMessage(error, "Failed to cancel Delhivery shipment.") };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. WEBHOOK VERIFICATION & STATUS MAPPING
// ─────────────────────────────────────────────────────────────────────────────

export function verifyDelhiveryWebhook(
  headers: Headers,
  searchParams?: URLSearchParams
): boolean {
  const configuredSecret = process.env.DELHIVERY_WEBHOOK_SECRET?.trim();
  if (!configuredSecret) {
    // Reject unauthenticated webhooks in production; allow local dev testing only when explicitly non-production
    return process.env.NODE_ENV !== "production";
  }

  const provided =
    headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    headers.get("x-delhivery-token")?.trim() ||
    headers.get("x-api-key")?.trim() ||
    searchParams?.get("token")?.trim() ||
    "";

  if (!provided || provided.length !== configuredSecret.length) {
    return false;
  }

  try {
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredSecret));
  } catch {
    return false;
  }
}

export function mapDelhiveryStatusToFulfillment(
  rawStatus: string,
  statusType?: string
): {
  fulfillmentStatus: string;
  orderStatus: string;
  isTerminal: boolean;
} {
  const status = (rawStatus || "").toLowerCase().replace(/[-_]+/g, " ").trim();
  const type = (statusType || "").toLowerCase().trim();

  if (
    status.includes("delivered") &&
    !status.includes("not delivered") &&
    !status.includes("undelivered")
  ) {
    if (type === "rt" || status.includes("rto")) {
      return { fulfillmentStatus: "returned", orderStatus: "Returned", isTerminal: true };
    }
    return { fulfillmentStatus: "delivered", orderStatus: "Delivered", isTerminal: true };
  }

  if (status.includes("cancel")) {
    return { fulfillmentStatus: "cancelled", orderStatus: "Cancelled", isTerminal: true };
  }

  if (status.includes("rto") || status.includes("return") || type === "rt") {
    return { fulfillmentStatus: "returned", orderStatus: "Returned", isTerminal: true };
  }

  if (
    status.includes("out for delivery") ||
    status.includes("dispatched to consignee") ||
    status === "oo"
  ) {
    return {
      fulfillmentStatus: "out_for_delivery",
      orderStatus: "Out for Delivery",
      isTerminal: false,
    };
  }

  if (
    status.includes("in transit") ||
    status.includes("dispatched") ||
    status.includes("picked") ||
    status.includes("shipped") ||
    type === "it" ||
    (status.includes("pending") && type === "ud")
  ) {
    return { fulfillmentStatus: "picked_up", orderStatus: "Dispatched", isTerminal: false };
  }

  if (
    status.includes("manifest") ||
    status.includes("pickup scheduled") ||
    status.includes("not picked")
  ) {
    return {
      fulfillmentStatus: "ready_for_pickup",
      orderStatus: "Confirmed",
      isTerminal: false,
    };
  }

  return { fulfillmentStatus: "processing", orderStatus: "Processing", isTerminal: false };
}

const TERMINAL_FULFILLMENT_STATUSES = new Set(["delivered", "cancelled", "returned"]);
const TERMINAL_ORDER_STATUSES = new Set(["delivered", "cancelled", "returned"]);

const FULFILLMENT_STAGE_RANK: Record<string, number> = {
  processing: 0,
  awaiting_vendor: 0,
  confirmed: 1,
  packed: 1,
  ready_for_pickup: 1,
  picked_up: 2,
  dispatched: 2,
  out_for_delivery: 3,
  delivered: 4,
  cancelled: 4,
  returned: 4,
};

const PARENT_ORDER_STAGE_RANK: Record<string, number> = {
  processing: 0,
  "awaiting vendor": 0,
  confirmed: 1,
  dispatched: 2,
  "out for delivery": 3,
  delivered: 4,
  cancelled: 4,
  returned: 4,
};

/**
 * Evaluates whether a VendorOrderSplit transition from currentStatus to nextStatus
 * is valid without duplicating terminal/current states or regressing logistics stages.
 */
export function shouldAllowSplitTransition(
  currentStatus: string | null | undefined,
  nextStatus: string
): { allowed: true } | { allowed: false; reason: "terminal" | "duplicate" | "regression" } {
  const current = (currentStatus || "processing").toLowerCase().trim();
  const next = (nextStatus || "").toLowerCase().trim();

  if (TERMINAL_FULFILLMENT_STATUSES.has(current)) {
    return { allowed: false, reason: "terminal" };
  }
  if (current === next) {
    return { allowed: false, reason: "duplicate" };
  }
  if (
    !TERMINAL_FULFILLMENT_STATUSES.has(next) &&
    (FULFILLMENT_STAGE_RANK[next] ?? 0) < (FULFILLMENT_STAGE_RANK[current] ?? 0)
  ) {
    return { allowed: false, reason: "regression" };
  }
  return { allowed: true };
}

/**
 * Computes the parent Order.orderStatus across all VendorOrderSplit statuses.
 * Enforces multi-vendor safety (never marks parent Delivered/Cancelled/Returned while
 * another split remains non-terminal) and prevents backward stage regression.
 */
export function computeParentOrderStatus(
  siblingStatuses: Array<string | null | undefined>,
  currentParentOrderStatus?: string | null
): string {
  const currentRaw = (currentParentOrderStatus || "Processing").trim() || "Processing";
  const currentLower = currentRaw.toLowerCase();

  if (TERMINAL_ORDER_STATUSES.has(currentLower)) {
    return currentRaw;
  }

  const normalized = siblingStatuses.map((s) => (s || "processing").toLowerCase().trim());
  if (normalized.length === 0) {
    return currentRaw;
  }

  const allTerminal = normalized.every((s) => TERMINAL_FULFILLMENT_STATUSES.has(s));
  if (allTerminal) {
    if (normalized.every((s) => s === "delivered")) return "Delivered";
    if (normalized.every((s) => s === "cancelled")) return "Cancelled";
    if (normalized.every((s) => s === "returned")) return "Returned";
    if (normalized.includes("delivered")) return "Delivered";
    if (normalized.includes("returned")) return "Returned";
    return "Cancelled";
  }

  let candidate: string | null = null;
  if (normalized.includes("out_for_delivery")) {
    candidate = "Out for Delivery";
  } else if (
    normalized.includes("picked_up") ||
    normalized.includes("dispatched") ||
    normalized.includes("delivered")
  ) {
    candidate = "Dispatched";
  } else if (
    normalized.includes("ready_for_pickup") ||
    normalized.includes("packed") ||
    normalized.includes("confirmed")
  ) {
    candidate = "Confirmed";
  }

  if (!candidate) {
    return currentRaw;
  }

  const currentRank = PARENT_ORDER_STAGE_RANK[currentLower] ?? 0;
  const candidateRank = PARENT_ORDER_STAGE_RANK[candidate.toLowerCase()] ?? 0;
  return candidateRank >= currentRank ? candidate : currentRaw;
}

/**
 * Builds the deduplicated list of Socket.IO rooms for customer, order, vendor, and admin updates.
 */
export function buildDelhiverySocketRooms(params: {
  orderId: string;
  userId?: string | null;
  vendorId?: string | null;
  customerPhone?: string | null;
  deliveryPhone?: string | null;
}): string[] {
  const rooms = new Set<string>([
    `order_${params.orderId}`,
    `order:${params.orderId}`,
    "admin",
    "admin-room",
  ]);

  if (params.vendorId) {
    rooms.add(`vendor:${params.vendorId}`);
    rooms.add(`vendor_${params.vendorId}`);
  }

  if (params.userId && !params.userId.startsWith("usr-")) {
    rooms.add(`user:${params.userId}`);
    rooms.add(`user_${params.userId}`);
  }

  for (const rawPhone of [params.customerPhone, params.deliveryPhone]) {
    const digits = (rawPhone || "").replace(/\D/g, "");
    if (digits) {
      rooms.add(`phone:${digits}`);
      if (digits.length > 10) {
        rooms.add(`phone:${digits.slice(-10)}`);
      }
    }
  }

  return Array.from(rooms);
}
