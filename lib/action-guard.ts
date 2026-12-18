/**
 * Guards for server actions ("use server" exports).
 *
 * Every export of a "use server" file can be called straight from a browser, whatever page it was
 * written for, so each sensitive action checks who is calling. Next.js marks a browser call with the
 * `Next-Action` request header. Calls from our own server code (API routes, cron jobs, page renders)
 * do not carry it: those callers authenticate on their own, so the guards let them through.
 */
import { headers } from "next/headers";

/** True when this action was invoked directly from a browser (not from our own server code). */
export async function isBrowserActionCall(): Promise<boolean> {
  try {
    const h = await headers();
    return Boolean(h.get("next-action"));
  } catch {
    // No request scope (scripts, tests): an internal call.
    return false;
  }
}

async function isStaff(): Promise<boolean> {
  try {
    const { isAdminCaller } = await import("@/lib/vendor-acting");
    return await isAdminCaller();
  } catch {
    return false;
  }
}

/** The signed-in user's id: customer web cookie, or a mobile Bearer token. */
export async function sessionUserId(): Promise<string | null> {
  try {
    const { getCustomerSession } = await import("@/lib/server-auth");
    const session = await getCustomerSession();
    if (session?.userId) return session.userId;
  } catch {}
  try {
    const h = await headers();
    if (h.get("authorization")) {
      const { getAuthenticatedMobileUser } = await import("@/lib/mobile-auth");
      const user: any = await getAuthenticatedMobileUser({ headers: h } as unknown as Request);
      if (user?.id) return user.id;
    }
  } catch {}
  return null;
}

/** True when a browser caller is not admin/CPO staff. Use: `if (await denyUnlessStaff()) return ...`. */
export async function denyUnlessStaff(): Promise<boolean> {
  if (!(await isBrowserActionCall())) return false;
  return !(await isStaff());
}

/**
 * True when a browser caller is acting on another user's data: it must be signed in as `userId`
 * (or be staff).
 */
export async function denyUnlessSelf(userId: string | null | undefined): Promise<boolean> {
  if (!(await isBrowserActionCall())) return false;
  if (await isStaff()) return false;
  const me = await sessionUserId();
  return !me || !userId || me !== userId;
}
