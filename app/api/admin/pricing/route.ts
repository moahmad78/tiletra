import { NextRequest } from "next/server";
import { getAuthenticatedAdmin, mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import {
  getAdminPricingOverview,
  resolvePendingReviewProduct,
  updateCategoryMarginAndRecalc,
} from "@/lib/actions/pricing-admin";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedAdmin(req);
  if ("error" in auth) {
    return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
  }
  const res = await getAdminPricingOverview({ adminId: auth.user.id });
  return mobileApiResponse(res, res.success ? 200 : 400);
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedAdmin(req);
  if ("error" in auth) {
    return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
  }
  const body = await req.json().catch(() => ({}));
  if (body.action === "updateCategoryMargin") {
    const res = await updateCategoryMarginAndRecalc(body.categoryId, Number(body.marginPct), {
      adminId: auth.user.id,
    });
    return mobileApiResponse(res, res.success ? 200 : 400);
  }
  if (body.action === "resolveReview") {
    const res = await resolvePendingReviewProduct(body.productId, Boolean(body.approve), body.reason, {
      adminId: auth.user.id,
    });
    return mobileApiResponse(res, res.success ? 200 : 400);
  }
  return mobileApiResponse({ success: false, error: "Invalid action" }, 400);
}
