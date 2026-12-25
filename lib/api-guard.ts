/**
 * Small guards for API route handlers. Each returns a ready 401 response when the caller is not
 * allowed, or null when the request may continue:
 *
 *   const denied = await requireStaffApi();
 *   if (denied) return denied;
 */
import { NextResponse } from "next/server";
import crypto from "crypto";

function unauthorized(message = "Unauthorized") {
  return NextResponse.json({ success: false, error: message }, { status: 401 });
}

/** Admin or CPO (web cookie), or an admin using the mobile admin app (Bearer token). */
export async function requireStaffApi(): Promise<NextResponse | null> {
  try {
    const { isAdminCaller } = await import("@/lib/vendor-acting");
    if (await isAdminCaller()) return null;
  } catch {}
  return unauthorized("Admin login required");
}

// ── Help desk session ───────────────────────────────────────────────────────
// The help desk used to trust a fixed cookie value, which anyone could set by hand.
// It is now an HMAC-signed, expiring token.

const HELP_COOKIE = "intrihub_help_session";

function helpSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Session secret is not configured");
  return secret;
}

export function createHelpSessionToken(email: string, maxAgeSeconds: number): string {
  const payload = Buffer.from(JSON.stringify({ e: email, x: Date.now() + maxAgeSeconds * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", helpSecret()).update(`help.${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyHelpSessionToken(token: string | undefined | null): { valid: boolean; email?: string } {
  try {
    if (!token || !token.includes(".")) return { valid: false };
    const [payload, sig] = token.split(".");
    const expected = crypto.createHmac("sha256", helpSecret()).update(`help.${payload}`).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false };
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.e || typeof data.x !== "number" || data.x < Date.now()) return { valid: false };
    return { valid: true, email: data.e };
  } catch {
    return { valid: false };
  }
}

export const HELP_SESSION_COOKIE = HELP_COOKIE;

/** What the Business app keeps after a help desk login. Its token is the same signed session as the web cookie. */
export function helpDeskLogin(email = "support@intrihub.com") {
  return {
    user: { id: "", name: "Help desk", email, role: "support" },
    tokens: { accessToken: createHelpSessionToken(email, 7 * 24 * 60 * 60), refreshToken: "none" },
  };
}

/** The help desk session: the app's bearer token, or the web cookie. A cookie left on the phone never counts for another login. */
async function helpSession() {
  const { cookies, headers } = await import("next/headers");
  const bearer = (await headers()).get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  return verifyHelpSessionToken(bearer || (await cookies()).get(HELP_COOKIE)?.value);
}

/** Signed-in help desk agent, or admin/CPO. */
export async function requireHelpdeskApi(): Promise<NextResponse | null> {
  try {
    if ((await helpSession()).valid) return null;
  } catch {}
  return requireStaffApi().then((denied) => (denied ? unauthorized("Help desk login required") : null));
}

/**
 * Who is acting, for refund and message records. The help desk has one shared login, so staff
 * also type their name; the signed-in account is always recorded next to it.
 */
export async function getHelpdeskActor(typedName?: unknown): Promise<string> {
  let account = "admin";
  try {
    const help = await helpSession();
    if (help.valid && help.email) account = help.email;
    else {
      const { getAdminSession } = await import("@/lib/server-auth");
      const { getCpoSession } = await import("@/lib/cpo/auth");
      account = (await getAdminSession())?.email || (await getCpoSession())?.email || account;
    }
  } catch {}
  const name = String(typedName ?? "").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").trim().slice(0, 60);
  return name ? `${name} (${account})` : account;
}

/** The signed-in customer/vendor/admin (web cookie or mobile Bearer). Returns their user id. */
export async function requireUserApi(req: Request): Promise<{ userId: string } | NextResponse> {
  try {
    const { getAuthenticatedUser } = await import("@/lib/auth-helpers");
    const user = await getAuthenticatedUser(req);
    if (user?.id) return { userId: user.id };
  } catch {}
  return unauthorized("Please log in");
}
