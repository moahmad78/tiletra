/**
 * Signs a user in after their mobile number was verified (WhatsApp OTP),
 * including the vendor approval and role checks.
 */
import { prisma } from "@/lib/prisma";
import { helpDeskLogin } from "@/lib/api-guard";
import { findStaffPhone, staffAccount } from "@/lib/staff-login";
import { securityLogger } from "@/lib/security-logger";
import { generateMobileTokens, mobileApiResponse } from "@/lib/mobile-auth";
import { setWebAuthCookies } from "@/lib/web-auth-cookies";
import { findOrCreateCustomerByPhone, findVendorByPhone, vendorStatusMessage, type PhoneLoginPurpose } from "@/lib/phone-login";

export async function completePhoneLogin(
  claim: { phone: string; purpose: PhoneLoginPurpose },
  body: { client?: unknown; pushToken?: unknown }
) {
  const isMobile = body.client === "mobile";
  const phone = claim.phone;

  // ── IntriHub team (admin, CPO, help desk), in the Business app only ──
  const staff = claim.purpose === "vendor" && isMobile ? await findStaffPhone(phone) : null;
  if (staff) {
    const seen = (role: string) => securityLogger.logAuthAttempt({ type: "otp", status: "success", identifier: `phone ending ${phone.slice(-4)}`, role }).catch(() => {});
    if (staff.role === "support") {
      await seen("support");
      return mobileApiResponse({ success: true, status: "verified", ...helpDeskLogin() });
    }
    const user = await staffAccount(staff);
    if (!user) return mobileApiResponse({ success: false, status: "denied", error: "This number has no access now. Please ask the admin." }, 403);
    await seen(staff.role);
    await setWebAuthCookies(user, staff.role);
    return mobileApiResponse({
      success: true,
      status: "verified",
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: staff.role, avatar: user.avatar, phoneVerified: user.phoneVerified, emailVerified: user.emailVerified },
      tokens: generateMobileTokens({ id: user.id, role: user.role, email: user.email, phone: user.phone, name: user.name }),
    });
  }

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
}
