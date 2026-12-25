import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdmin, handleMobileCorsOptions, mobileApiResponse } from "@/lib/mobile-auth";
import { listStaffPhones, saveStaffPhones } from "@/lib/staff-login";

export const dynamic = "force-dynamic";
export const OPTIONS = async () => handleMobileCorsOptions();

/** The team's login numbers, and who can be picked as CPO. Admin only. */
export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedAdmin(req);
  if ("error" in auth) return mobileApiResponse({ success: false, error: auth.error }, auth.status);
  const [numbers, cpos] = await Promise.all([
    listStaffPhones(),
    prisma.user.findMany({ where: { role: { equals: "cpo", mode: "insensitive" } }, select: { id: true, name: true, email: true } }),
  ]);
  return mobileApiResponse({ success: true, numbers, cpos });
}

export async function PUT(req: NextRequest) {
  const auth = await getAuthenticatedAdmin(req);
  if ("error" in auth) return mobileApiResponse({ success: false, error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  const error = await saveStaffPhones(body.numbers, auth.user.id);
  return error ? mobileApiResponse({ success: false, error }, 400) : mobileApiResponse({ success: true, numbers: await listStaffPhones() });
}
