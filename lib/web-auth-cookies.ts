/**
 * Sets the signed session cookies after a successful login (customer, vendor, admin or CPO).
 * Kept out of any "use server" file: there it would become a browser-callable action.
 */
export async function setWebAuthCookies(
  user: {
    id: string;
    email?: string | null;
    phone?: string | null;
    name?: string | null;
    avatar?: string | null;
    phoneVerified?: boolean;
    createdAt?: Date | string;
  },
  role: string,
  vendorId?: string
) {
  try {
    const { cookies } = await import("next/headers");
    const {
      generateCustomerSessionToken,
      generateAdminSessionToken,
      generateVendorSessionToken,
    } = await import("@/lib/server-auth");

    const cookieStore = await cookies();
    const isProd = process.env.NODE_ENV === "production";
    const emailOrPhone = user.email || user.phone || "";

    // ── ISOLATED ROLE AUTH ──
    // Admin, Vendor, and CPO portals have dedicated, isolated cookie namespaces.
    // They MUST NEVER touch or overwrite the customer session cookies
    // (intrihub_token, intrihub_session, next-auth.session-token).
    // This allows an admin/vendor to be logged into /admin or /vendor in one tab
    // while remaining logged into the customer storefront (intrihub.com) with their
    // customer account in another tab on the same browser.

    if (role === "admin" || role === "superadmin") {
      const adminToken = generateAdminSessionToken(user.id, user.email || "");
      cookieStore.set("intrihub_admin_token", adminToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      cookieStore.set(
        "intrihub_admin_session",
        JSON.stringify({
          userId: user.id,
          email: user.email,
          role: "admin",
          verifiedAt: new Date().toISOString(),
        }),
        {
          httpOnly: true,
          secure: isProd,
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7,
          path: "/",
        }
      );
      return;
    }

    if (role === "vendor" && vendorId) {
      const vendorToken = generateVendorSessionToken(
        vendorId,
        user.id,
        user.email || ""
      );
      cookieStore.set("intrihub_vendor_token", vendorToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      // A shop that just logged in sees its own panel, not the shop a CPO had open in this browser.
      cookieStore.delete("intrihub_cpo_workspace_session");
      return;
    }

    if (role === "cpo") {
      try {
        const { generateCpoSessionToken } = await import("@/lib/cpo/auth");
        const { CPO_SESSION_COOKIE } = await import(
          "@/lib/config/cpo-permissions"
        );
        const cpoToken = await generateCpoSessionToken(user.id, user.email || "");
        cookieStore.set(CPO_SESSION_COOKIE, cpoToken, {
          httpOnly: true,
          secure: isProd,
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7,
          path: "/",
        });
      } catch (cpoErr) {
        console.error("Failed to generate CPO session token:", cpoErr);
      }
      return;
    }

    // ── CUSTOMER ONLY ──
    // 1. Signed customer session token (for server actions & API endpoints)
    const custToken = generateCustomerSessionToken(user.id, emailOrPhone, role);
    cookieStore.set("intrihub_token", custToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    // 2. NextAuth compatibility cookies
    cookieStore.set("next-auth.session-token", custToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    if (isProd) {
      cookieStore.set("__Secure-next-auth.session-token", custToken, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
    }

    // 3. Client-accessible JSON session payload for instant Zustand store hydration
    const sessionPayload = JSON.stringify({
      userId: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      phone: user.phone,
      phoneVerified: Boolean(user.phoneVerified),
      createdAt: user.createdAt
        ? new Date(user.createdAt).toISOString()
        : new Date().toISOString(),
    });
    const encodedSession = Buffer.from(sessionPayload).toString("base64url");
    cookieStore.set("intrihub_session", encodedSession, {
      httpOnly: false,
      secure: isProd,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
  } catch (err) {
    console.warn("[setWebAuthCookies] Non-request context or cookie error:", err);
  }
}
