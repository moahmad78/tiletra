import { NextRequest } from "next/server";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyPhoneOtp } from "@/lib/phone-login";
import { completePhoneLogin } from "@/lib/phone-login-complete";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/**
 * Checks the 6-digit OTP sent on WhatsApp and signs the user in.
 * Body: { requestId, secret, otp, client: "web" | "mobile", pushToken? }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
    if (!checkRateLimit(`phone-otp-verify:ip:${ip}`, 30, 10 * 60 * 1000).allowed) {
      return mobileApiResponse({ success: false, status: "rate_limited", error: "Too many attempts. Please wait a few minutes." }, 429);
    }

    const result = await verifyPhoneOtp(String(body.requestId || ""), String(body.secret || ""), String(body.otp || ""));
    switch (result.status) {
      case "verified":
        return await completePhoneLogin(result, body);
      case "wrong":
        return mobileApiResponse(
          {
            success: false,
            status: "wrong",
            attemptsLeft: result.attemptsLeft,
            error: `Incorrect OTP. ${result.attemptsLeft} attempt${result.attemptsLeft === 1 ? "" : "s"} left.`,
          },
          400
        );
      case "locked":
        return mobileApiResponse(
          { success: false, status: "locked", attemptsLeft: 0, error: "Too many wrong OTPs. Please request a new OTP or log in via WhatsApp." },
          429
        );
      case "expired":
        return mobileApiResponse({ success: false, status: "expired", error: "The OTP expired. Please request a new one." }, 410);
      case "no_otp":
        return mobileApiResponse({ success: false, status: "no_otp", error: "No OTP was sent for this request. Please log in via WhatsApp." }, 400);
      default:
        return mobileApiResponse({ success: false, status: result.status, error: "This login request is no longer valid. Please start again." }, 400);
    }
  } catch (err: any) {
    console.error("[phone-login/verify] error:", err?.message);
    return mobileApiResponse({ success: false, error: "Could not verify OTP. Please try again." }, 500);
  }
}
