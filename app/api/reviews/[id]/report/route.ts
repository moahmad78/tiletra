import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { handleMobileCorsOptions, mobileApiResponse } from "@/lib/mobile-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { REPORT_REASONS, reportReview } from "@/lib/review-safety";

const input = z.object({ reason: z.enum(REPORT_REASONS), text: z.string().trim().max(500).optional() });

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/** Anyone can report a review, also without an account. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getAuthenticatedUser(req);
    // An expired login must be renewed first, or the report would be saved as a guest's.
    if (!user && req.headers.get("authorization")) return mobileApiResponse({ success: false, error: "Please log in again." }, 401);

    const body = input.safeParse(await req.json().catch(() => null));
    if (!body.success) return mobileApiResponse({ success: false, error: "Choose a reason." }, 400);

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
    const limit = checkRateLimit(`review_report:${user?.id || ip || "unknown"}`, user ? 20 : 30, 60 * 60 * 1000);
    if (!limit.allowed) return mobileApiResponse({ success: false, error: "Too many reports. Please try again later." }, 429);

    const res = await reportReview({ reviewId: id, reason: body.data.reason, text: body.data.text, userId: user?.id, ip });
    return res.ok ? mobileApiResponse({ success: true }) : mobileApiResponse({ success: false, error: res.error }, res.status);
  } catch (error) {
    console.error("[POST /api/reviews/:id/report]", error);
    return mobileApiResponse({ success: false, error: "Could not send. Please try again." }, 500);
  }
}
