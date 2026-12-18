import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const session = req.cookies.get("intrihub_help_session");

  const { verifyHelpSessionToken } = await import("@/lib/api-guard");
  const verified = verifyHelpSessionToken(session?.value);
  if (verified.valid) {
    return NextResponse.json({
      authenticated: true,
      email: verified.email,
    });
  }

  return NextResponse.json({
    authenticated: false,
  });
}
