import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateMobileTokens, mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { setWebAuthCookies } from "@/lib/web-auth-cookies";
import { claimPhoneLogin, findOrCreateCustomerByPhone, findVendorByPhone } from "@/lib/phone-login";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

function vendorStatusMessage(status: string, reason?: string | null) {
  if (status === "pending")
    return "Your vendor application is currently under review by the Intrihub Admin team. You will be notified upon approval.";
  if (status === "suspended")
    return "Your vendor store has been suspended. Please contact Intrihub Partner Support at +91 7090120211.";
  if (status === "rejected")
    return `Your vendor application was not approved.${reason ? ` Reason: ${reason}` : " Please contact partner support."}`;
  return `Your vendor account status is ${status}. Please contact partner support.`;
}

/**
 * Polled while the user sends the code on WhatsApp.
 * Body: { requestId, secret, client: "web" | "mobile", pushToken? }
 * Returns { status: "pending" } until verified, then signs the user in once.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const isMobile = body.client === "mobile";
    const claim = await claimPhoneLogin(String(body.requestId || ""), String(body.secret || ""));

    if (claim.status === "pending") return mobileApiResponse({ success: true, status: "pending" });
    if (claim.status === "expired")
      return mobileApiResponse({ success: false, status: "expired", error: "The login code expired. Please try again." }, 410);
    if (claim.status !== "verified")
      return mobileApiResponse({ success: false, status: claim.status, error: "This login request is no longer valid. Please start again." }, 400);

    const phone = claim.phone;

    // ── Vendor ──
    if (claim.purpose === "vendor") {
      const vendor = await findVendorByPhone(phone);
      if (!vendor) {
        return mobileApiResponse({ success: false, status: "denied", error: "This number is not registered as an IntriHub vendor." }, 403);
      }
      if (vendor.status !== "approved") {
        return mobileApiResponse(
          { success: false, status: "denied", vendorStatus: vendor.status, error: vendorStatusMessage(vendor.status, vendor.rejectionReason) },
          403
        );
      }

      let owner = vendor.owner;
      if (!owner) {
        owner = await findOrCreateCustomerByPhone(phone);
        await prisma.vendor.update({ where: { id: vendor.id }, data: { ownerId: owner.id } });
      }
      if (owner.role !== "vendor" && owner.role !== "admin" && owner.role !== "superadmin") {
        owner = await prisma.user.update({ where: { id: owner.id }, data: { role: "vendor", phoneVerified: true } });
      }

      if (isMobile) {
        if (typeof body.pushToken === "string" && body.pushToken.trim()) {
          await prisma.user.update({ where: { id: owner.id }, data: { pushToken: body.pushToken.trim() } as any }).catch(() => {});
        }
        const tokens = generateMobileTokens({ id: owner.id, role: "vendor", email: owner.email, phone: owner.phone, name: owner.name });
        return mobileApiResponse({
          success: true,
          status: "verified",
          message: "Authentication successful",
          user: {
            id: owner.id,
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            role: "vendor",
            avatar: owner.avatar,
            phoneVerified: true,
            emailVerified: owner.emailVerified,
          },
          tokens,
        });
      }

      await setWebAuthCookies({ id: owner.id, email: owner.email, phone: owner.phone, name: vendor.businessName }, "vendor", vendor.id);
      return mobileApiResponse({
        success: true,
        status: "verified",
        message: "Vendor authenticated successfully!",
        userId: owner.id,
        role: "vendor",
        user: {
          id: vendor.id,
          businessName: vendor.businessName,
          slug: vendor.slug,
          contactEmail: vendor.contactEmail,
          contactPhone: vendor.contactPhone,
          category: vendor.category,
          status: vendor.status,
          commissionRate: vendor.commissionRate,
          ownerName: owner.name || vendor.businessName,
          ownerId: owner.id,
          rejectionReason: vendor.rejectionReason,
          mustChangePassword: false,
        },
      });
    }

    // ── Customer ──
    const user = await findOrCreateCustomerByPhone(phone);
    if (isMobile) {
      if (typeof body.pushToken === "string" && body.pushToken.trim()) {
        await prisma.user.update({ where: { id: user.id }, data: { pushToken: body.pushToken.trim() } as any }).catch(() => {});
      }
      const role = user.role === "admin" || user.role === "superadmin" ? "customer" : user.role;
      const tokens = generateMobileTokens({ id: user.id, role, email: user.email, phone: user.phone, name: user.name });
      return mobileApiResponse({
        success: true,
        status: "verified",
        message: "Authentication successful",
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role,
          avatar: user.avatar,
          phoneVerified: true,
          emailVerified: user.emailVerified,
          addresses: user.addresses,
        },
        tokens,
      });
    }

    await setWebAuthCookies(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        phone: user.phone,
        phoneVerified: true,
        createdAt: user.createdAt,
      },
      "customer"
    );
    return mobileApiResponse({
      success: true,
      status: "verified",
      message: "Mobile number verified successfully!",
      userId: user.id,
      role: "customer",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: "customer",
        avatar: user.avatar || null,
        addresses: user.addresses,
        language: (user as any).language || "en",
      },
    });
  } catch (err: any) {
    console.error("[phone-login/status] error:", err?.message);
    return mobileApiResponse({ success: false, error: "Could not complete login. Please try again." }, 500);
  }
}
