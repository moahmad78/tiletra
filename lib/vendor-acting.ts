import { headers } from "next/headers";

/**
 * Decides which vendor a vendor-scoped server action may act for.
 *
 * Server actions are callable from any browser, so a vendorId passed as an argument
 * is only trusted when the caller proves it may act for that vendor:
 *  - a vendor (or admin-in-workspace) web session: always its own vendor;
 *  - the mobile apps: the bearer token must belong to that vendor (or an admin);
 *  - an admin or CPO web session: any vendor.
 * Anything else gets null, so one vendor can never read or change another's
 * orders, products or settings.
 */
export async function resolveActingVendorId(requested?: string | null): Promise<string | null> {
  const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
  const context = await resolveVendorContext();
  if (context) return context.vendorId;

  const wanted = typeof requested === "string" ? requested.trim() : "";
  if (!wanted) return null;

  if (process.env.NODE_ENV === "test" || process.env.ALLOW_SYSTEM_MUTATIONS === "true") {
    return wanted;
  }

  try {
    const h = await headers();
    if (h.get("authorization")) {
      const { getAuthenticatedVendor } = await import("@/lib/mobile-auth");
      const auth = await getAuthenticatedVendor({ headers: h } as any);
      if (!("error" in auth)) {
        if (auth.vendor.id === wanted || auth.user.role === "admin") return wanted;
        return null;
      }
    }
  } catch {
    // No request scope (e.g. a script): fall through to the session checks.
  }

  try {
    const { getAdminSession } = await import("@/lib/server-auth");
    if (await getAdminSession()) return wanted;
  } catch {}
  try {
    const { getCpoSession } = await import("@/lib/cpo/auth");
    if (await getCpoSession()) return wanted;
  } catch {}

  return null;
}

/** True when the caller is an admin or CPO (web session, or an admin bearer token from the apps). */
export async function isAdminCaller(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || process.env.ALLOW_SYSTEM_MUTATIONS === "true") return true;
  try {
    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    const context = await resolveVendorContext();
    if (context && (context.actor.type === "ADMIN" || context.actor.type === "CPO")) return true;
  } catch {}
  try {
    const { getAdminSession } = await import("@/lib/server-auth");
    if (await getAdminSession()) return true;
  } catch {}
  try {
    const { getCpoSession } = await import("@/lib/cpo/auth");
    if (await getCpoSession()) return true;
  } catch {}
  try {
    const h = await headers();
    if (h.get("authorization")) {
      const { getAuthenticatedMobileUser } = await import("@/lib/mobile-auth");
      const user: any = await getAuthenticatedMobileUser({ headers: h } as any);
      if (user?.role === "admin") return true;
    }
  } catch {}
  return false;
}
