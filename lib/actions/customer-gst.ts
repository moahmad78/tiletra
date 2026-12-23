"use server";

import { prisma } from "@/lib/prisma";
import { sessionUserId } from "@/lib/action-guard";

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
const clean = (x: unknown, max: number) => String(x ?? "").trim().slice(0, max);

export interface GstDetails { gstNumber: string | null; businessName: string | null; panNumber: string | null }

/** Business details for the GST bill, saved on the signed-in customer's account. */
export async function saveGstDetails(input: { gstNumber: string; businessName: string; panNumber: string }): Promise<{ ok: true; saved: GstDetails } | { ok: false; error: string }> {
  const id = await sessionUserId();
  if (!id) return { ok: false, error: "Please log in again." };
  const gst = clean(input.gstNumber, 15).toUpperCase();
  const pan = clean(input.panNumber, 10).toUpperCase();
  if (gst && !GSTIN.test(gst)) return { ok: false, error: "This GST number does not look right." };
  if (pan && !PAN.test(pan)) return { ok: false, error: "This PAN does not look right." };
  try {
    const saved = await prisma.user.update({
      where: { id },
      data: { gstNumber: gst || null, businessName: clean(input.businessName, 120) || null, panNumber: pan || null },
      select: { gstNumber: true, businessName: true, panNumber: true },
    });
    return { ok: true, saved };
  } catch (e) {
    console.error("Could not save GST details:", e);
    return { ok: false, error: "Could not save. Please try again." };
  }
}
