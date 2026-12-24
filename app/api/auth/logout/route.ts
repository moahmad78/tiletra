import { NextRequest, NextResponse } from "next/server";

function performLogout(req: NextRequest) {
  const response = NextResponse.json({
    success: true,
    message: "Logged out successfully.",
  });

  // The shop signs out the customer only: a vendor or admin login in another tab stays.
  const shopOnly = req.nextUrl.searchParams.get("scope") === "customer";
  // The vendor panel signs out the vendor only.
  const vendorOnly = req.nextUrl.searchParams.get("scope") === "vendor";
  const cookiesToClear = vendorOnly ? ["intrihub_vendor_token"] : [
    "intrihub_token",
    "next-auth.session-token",
    "__Secure-next-auth.session-token",
    "intrihub_session",
    "oauth_state",
    ...(shopOnly ? [] : ["intrihub_admin_token", "intrihub_vendor_token"]),
  ];

  cookiesToClear.forEach((name) => {
    response.cookies.set(name, "", {
      maxAge: 0,
      path: "/",
      expires: new Date(0),
    });
  });

  return response;
}

export async function POST(req: NextRequest) {
  return performLogout(req);
}

export async function GET(req: NextRequest) {
  return performLogout(req);
}
