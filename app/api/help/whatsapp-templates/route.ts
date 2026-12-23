import { NextResponse } from "next/server";
import { requireHelpdeskApi } from "@/lib/api-guard";
import { getApprovedSupportTemplates } from "@/lib/whatsapp-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireHelpdeskApi();
  if (denied) return denied;
  const { templates, error } = await getApprovedSupportTemplates();
  return NextResponse.json({ success: !error, templates, error });
}
