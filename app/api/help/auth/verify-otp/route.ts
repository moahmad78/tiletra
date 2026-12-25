import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { helpDeskLogin } from "@/lib/api-guard";

const ALLOWED_SUPPORT_EMAIL = "support@intrihub.com";

/** Refunds are made from this desk, so a code dies after 5 wrong tries. */
const MAX_WRONG = 5;
const wrongTries = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cleanEmail = (body.email || "").trim().toLowerCase();
    const cleanOtp = (body.otp || "").trim();

    // STRICT CHECK: Only support@intrihub.com is allowed
    if (cleanEmail !== ALLOWED_SUPPORT_EMAIL) {
      return NextResponse.json(
        { success: false, error: "Access Denied: This email is not authorized to access the Customer Support Desk." },
        { status: 403 }
      );
    }

    if (!cleanOtp || cleanOtp.length !== 6) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 6-digit OTP code." },
        { status: 400 }
      );
    }

    const token = await prisma.emailOtpToken.findFirst({
      where: {
        email: cleanEmail,
        otp: cleanOtp,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!token) {
      const current = await prisma.emailOtpToken.findFirst({
        where: { email: cleanEmail, used: false, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (current) {
        const tries = (wrongTries.get(current.id) || 0) + 1;
        if (wrongTries.size > 500) wrongTries.clear();
        wrongTries.set(current.id, tries);
        if (tries >= MAX_WRONG) {
          await prisma.emailOtpToken.update({ where: { id: current.id }, data: { used: true } });
          wrongTries.delete(current.id);
          return NextResponse.json({ success: false, error: "Too many wrong codes. Get a new one." }, { status: 429 });
        }
      }
      return NextResponse.json(
        { success: false, error: "Invalid or expired OTP. Please verify the code or request a new one." },
        { status: 400 }
      );
    }

    // Mark token as used
    await prisma.emailOtpToken.update({
      where: { id: token.id },
      data: { used: true },
    });

    const response = NextResponse.json({
      success: true,
      email: cleanEmail,
      message: "Authentication successful.",
      ...(body.client === "mobile" ? helpDeskLogin(cleanEmail) : {}),
    });

    // Set secure cookie for /help session (7 days validity)
    // Signed, expiring session (a fixed value could be forged by setting the cookie by hand).
    const { createHelpSessionToken } = await import("@/lib/api-guard");
    response.cookies.set("intrihub_help_session", createHelpSessionToken(cleanEmail, 7 * 24 * 60 * 60), {
      httpOnly: true, // The UI reads the login state from /api/help/auth/me
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    return response;
  } catch (err) {
    console.error("Error verifying Help Desk OTP:", err);
    return NextResponse.json(
      { success: false, error: "Authentication failed. Server error." },
      { status: 500 }
    );
  }
}
