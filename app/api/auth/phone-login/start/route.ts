import { NextRequest } from "next/server";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/client-ip";
import {
  normalizeIndianMobile,
  phoneLoginEnabled,
  startPhoneLogin,
  findVendorByPhone,
  vendorStatusMessage,
  OTP_RESEND_SECONDS,
  type PhoneLoginPurpose,
} from "@/lib/phone-login";
import { findStaffPhone } from "@/lib/staff-login";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/**
 * Starts a mobile-number login: sends a 6-digit OTP to the number on WhatsApp.
 * Body: { phone, purpose: "customer" | "vendor", checkOnly? }
 * A vendor number that is not an approved shop's login number is refused before any OTP is sent;
 * checkOnly runs just that check, so the page can say so as soon as the number is typed.
 */
export async function POST(req: NextRequest) {
  try {
    if (!phoneLoginEnabled()) {
      return mobileApiResponse(
        { success: false, error: "Mobile number login is not available right now. Please use email." },
        503
      );
    }

    const body = await req.json().catch(() => ({}));
    const phone = normalizeIndianMobile(body.phone);
    const purpose: PhoneLoginPurpose =
      body.purpose === "vendor" || body.purpose === "business" ? "vendor" : "customer";
    if (!phone) {
      return mobileApiResponse({ success: false, error: "Please enter a valid 10-digit mobile number." }, 400);
    }

    const ip = clientIpFrom(req.headers);
    if (purpose === "vendor") {
      const checks = checkRateLimit(`phone-login:vendor-check:${ip}`, 30, 10 * 60 * 1000);
      if (!checks.allowed) {
        return mobileApiResponse(
          { success: false, error: "Too many attempts. Please wait a few minutes and try again." },
          429
        );
      }
      // The Business app also takes the numbers of the IntriHub team; the web login pages do not.
      const staff = body.client === "mobile" ? await findStaffPhone(phone) : null;
      const vendor = staff ? null : await findVendorByPhone(phone);
      if (!vendor && !staff) {
        return mobileApiResponse(
          { success: false, status: "not_found", error: "This number does not exist. Use the number your shop was approved with." },
          404
        );
      }
      if (vendor && vendor.status !== "approved") {
        return mobileApiResponse(
          { success: false, status: "denied", vendorStatus: vendor.status, error: vendorStatusMessage(vendor.status, vendor.rejectionReason) },
          403
        );
      }
      if (body.checkOnly === true) return mobileApiResponse({ success: true });
    }

    const byIp = checkRateLimit(`phone-login:ip:${ip}`, 10, 10 * 60 * 1000);
    const byPhone = checkRateLimit(`phone-login:phone:${phone}`, 5, 10 * 60 * 1000);
    if (!byIp.allowed || !byPhone.allowed) {
      return mobileApiResponse(
        { success: false, error: "Too many attempts. Please wait a few minutes and try again." },
        429
      );
    }
    // One OTP per number every OTP_RESEND_SECONDS (resend cooldown).
    const cooldown = checkRateLimit(`phone-login:cooldown:${phone}`, 1, OTP_RESEND_SECONDS * 1000);
    if (!cooldown.allowed) {
      const retryAfter = Math.max(1, Math.ceil((cooldown.resetTime - Date.now()) / 1000));
      return mobileApiResponse(
        { success: false, status: "cooldown", retryAfter, error: `Please wait ${retryAfter} seconds before requesting a new OTP.` },
        429
      );
    }

    const started = await startPhoneLogin(phone, purpose);
    if (!started.otpSent) {
      return mobileApiResponse(
        { success: false, status: "send_failed", error: "We could not send the code on WhatsApp. Please try again in a minute or use email." },
        503
      );
    }
    return mobileApiResponse({ success: true, ...started });
  } catch (err: any) {
    console.error("[phone-login/start] error:", err?.message);
    return mobileApiResponse({ success: false, error: "Could not start login. Please try again." }, 500);
  }
}
