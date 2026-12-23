import { NextRequest } from "next/server";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { claimPhoneLogin } from "@/lib/phone-login";
import { completePhoneLogin } from "@/lib/phone-login-complete";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/**
 * Polled while the user sends the code on WhatsApp.
 * Body: { requestId, secret, client: "web" | "mobile", pushToken? }
 * Returns { status: "pending" } until verified, then signs the user in once.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const claim = await claimPhoneLogin(String(body.requestId || ""), String(body.secret || ""));

    if (claim.status === "pending") return mobileApiResponse({ success: true, status: "pending" });
    if (claim.status === "expired")
      return mobileApiResponse({ success: false, status: "expired", error: "The login code expired. Please try again." }, 410);
    if (claim.status !== "verified")
      return mobileApiResponse({ success: false, status: claim.status, error: "This login request is no longer valid. Please start again." }, 400);

    return await completePhoneLogin(claim, body);
  } catch (err: any) {
    console.error("[phone-login/status] error:", err?.message);
    return mobileApiResponse({ success: false, error: "Could not complete login. Please try again." }, 500);
  }
}
