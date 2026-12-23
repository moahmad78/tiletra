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

  // Admin and CPO are already signed in to the admin panel; the desk opens for them too.
  const { requireStaffApi } = await import("@/lib/api-guard");
  return NextResponse.json({ authenticated: !(await requireStaffApi()) });
}
