import { requireStaffApi } from "@/lib/api-guard";
import { NextRequest, NextResponse } from "next/server";
import { runHourlyAppUpdateReminder } from "@/lib/app-update-notifier";

export const dynamic = "force-dynamic";

/**
 * Admin Instant App Update Broadcast Endpoint
 * Dispatches the latest update notification to all registered app devices (Customers & Vendors).
 */
export async function POST(req: NextRequest) {
  const denied = await requireStaffApi();
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const force = body.force !== false; // Default true when admin triggers it
    const includeUpdated = body.includeUpdated === true; // Only include already-updated devices if explicitly requested

    const result = await runHourlyAppUpdateReminder({
      force,
      includeUpdated,
      dryRun: false,
    });

    return NextResponse.json({
      success: true,
      message: "App update broadcast dispatched successfully to all devices!",
      result,
    });
  } catch (error: any) {
    console.error("[Broadcast Update Error]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to broadcast app update" },
      { status: 500 }
    );
  }
}
