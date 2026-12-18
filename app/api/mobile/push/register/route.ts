import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    // The token is always tied to the signed-in user: a caller-supplied userId would let anyone
    // receive another person's order notifications on their own phone.
    const { requireUserApi } = await import("@/lib/api-guard");
    const auth = await requireUserApi(req);
    if (auth instanceof NextResponse) return auth;
    const body = await req.json();
    const { token, platform, deviceId } = body;
    const userId = auth.userId;

    if (!userId || !token) {
      return NextResponse.json({ success: false, error: "userId and token are required" }, { status: 400 });
    }

    const saved = await prisma.mobilePushToken.upsert({
      where: { token },
      update: {
        userId,
        platform: platform || "android",
        deviceId: deviceId || null,
        updatedAt: new Date(),
      },
      create: {
        userId,
        token,
        platform: platform || "android",
        deviceId: deviceId || null,
      },
    });

    return NextResponse.json({ success: true, token: saved.token });
  } catch (error: any) {
    console.error("Mobile push token registration error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to register push token" },
      { status: 500 }
    );
  }
}
