import { NextRequest } from "next/server";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  normalizeIndianMobile,
  phoneLoginEnabled,
  startPhoneLogin,
  findVendorByPhone,
  OTP_RESEND_SECONDS,
  type PhoneLoginPurpose,
} from "@/lib/phone-login";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/**
 * Starts a mobile-number login: returns a WhatsApp link with the login code typed in.
 * Body: { phone, purpose: "customer" | "vendor" }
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

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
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

    if (purpose === "vendor") {
      const vendor = await findVendorByPhone(phone);
      if (!vendor) {
        return mobileApiResponse(
          {
            success: false,
            error: "This number is not registered with an IntriHub vendor account. Use your registered number or log in with email.",
          },
          404
        );
      }
    }

    const started = await startPhoneLogin(phone, purpose);
    return mobileApiResponse({ success: true, ...started });
  } catch (err: any) {
    console.error("[phone-login/start] error:", err?.message);
    return mobileApiResponse({ success: false, error: "Could not start login. Please try again." }, 500);
  }
}
