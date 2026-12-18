"use server";
import { denyUnlessSelf } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { safeRevalidate } from "@/lib/formatters";

export async function upsertCustomerUser(data: {
  phone: string;
  name?: string;
  email?: string;
  avatar?: string;
}) {
  try {
    const cleanPhone = data.phone.replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      return { success: false, error: "Invalid phone number" };
    }

    // This is a public server action: without a check, anyone could read another customer's
    // profile and addresses, or attach their own email/phone to someone else's account.
    // Only the signed-in customer who owns this phone (or an admin) may use it.
    {
      const { getCustomerSession } = await import("@/lib/server-auth");
      const { isAdminCaller } = await import("@/lib/vendor-acting");
      const session = await getCustomerSession();
      let allowed = await isAdminCaller().catch(() => false);
      if (!allowed && session?.userId) {
        const me = await prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } });
        allowed = (me?.phone || "").replace(/\D/g, "").slice(-10) === cleanPhone;
      }
      if (!allowed) {
        return { success: false, error: "Please verify your phone number to continue." };
      }
    }

    // Check if user already exists by phone
    const existing = await prisma.user.findUnique({
      where: { phone: cleanPhone },
      include: { addresses: true },
    });

    // Check if email already belongs to a user (e.g. Google user merging phone)
    let existingByEmail = null;
    if (data.email) {
      existingByEmail = await prisma.user.findUnique({
        where: { email: data.email },
        include: { addresses: true },
      });
    }

    let user;

    if (existing) {
      // User exists by phone
      const shouldUpdateName =
        data.name &&
        (!existing.name || existing.name.startsWith("User ") || existing.name === "Customer");

      const shouldUpdateAvatar = data.avatar && !existing.avatar;
      const canSetEmail = data.email && (!existingByEmail || existingByEmail.id === existing.id);

      user = await prisma.user.update({
        where: { id: existing.id },
        data: {
          phoneVerified: true,
          name: shouldUpdateName ? data.name : undefined,
          email: canSetEmail ? data.email : undefined,
          avatar: shouldUpdateAvatar ? data.avatar : undefined,
        },
        include: { addresses: true },
      });
    } else if (existingByEmail) {
      // User exists by email (e.g. Google login with synthetic phone) -> Link real phone
      user = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          phone: cleanPhone,
          phoneVerified: true,
          name: data.name || existingByEmail.name,
          avatar: data.avatar || existingByEmail.avatar,
        },
        include: { addresses: true },
      });
    } else {
      // Rate limit new user account creation to prevent bulk bot registrations
      const { checkAccountCreationRateLimit } = await import("@/lib/rate-limit");
      const { headers } = await import("next/headers");
      let clientIp = "127.0.0.1";
      try {
        const hList = await headers();
        clientIp = hList.get("x-forwarded-for")?.split(",")[0]?.trim() || hList.get("x-real-ip") || "127.0.0.1";
      } catch {}

      const rate = checkAccountCreationRateLimit(clientIp);
      if (!rate.allowed) {
        return {
          success: false,
          error: "Too many accounts registered from this network. Please try again later.",
        };
      }

      // New user
      user = await prisma.user.create({
        data: {
          phone: cleanPhone,
          name: data.name || `User ${cleanPhone.slice(-4)}`,
          email: data.email || null,
          avatar: data.avatar || undefined,
          phoneVerified: true,
          role: "customer",
        },
        include: { addresses: true },
      });
    }

    return {
      success: true,
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name || `User ${user.phone.slice(-4)}`,
        email: user.email || undefined,
        avatar: user.avatar || undefined,
        phoneVerified: user.phoneVerified,
        createdAt: user.createdAt.toISOString(),
        addresses: user.addresses.map((a) => ({
          id: a.id,
          name: user.name || "Customer",
          phone: user.phone,
          pincode: a.pincode,
          line1: a.street,
          line2: "",
          city: a.city,
          state: a.state,
          landmark: a.landmark || "",
          label: (a.label as any) || "Home",
          latitude: a.latitude || undefined,
          longitude: a.longitude || undefined,
          isDefault: a.isDefault,
        })),
        defaultAddressId: user.addresses.find((a) => a.isDefault)?.id || user.addresses[0]?.id,
      },
    };
  } catch (error: any) {
    console.error("Error upserting customer user in DB:", error);
    return { success: false, error: error?.message || "Failed to authenticate user" };
  }
}

export async function updateUserProfile(
  userId: string,
  data: { name?: string | null; email?: string | null; avatar?: string | null; birthday?: string | Date | null }
) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  try {
    const cleanEmail = data.email?.trim().toLowerCase() || undefined;
    let userToUpdate = null;

    // 1. Find user by database ID (strict ID verification to prevent IDOR)
    if (userId && !userId.startsWith("usr-")) {
      userToUpdate = await prisma.user.findUnique({ where: { id: userId } });
      if (!userToUpdate) {
        return { success: false, error: "User record not found" };
      }
    } else if (cleanEmail) {
      // Fallback only allowed for guest sessions initializing their email record
      userToUpdate = await prisma.user.findUnique({
        where: { email: cleanEmail },
      });
    }

    // Verify email uniqueness before applying changes
    if (cleanEmail && userToUpdate) {
      const emailConflict = await prisma.user.findFirst({
        where: {
          email: cleanEmail,
          NOT: { id: userToUpdate.id },
        },
      });
      if (emailConflict) {
        return { success: false, error: "Email is already linked to another account" };
      }
    }

    const cleanName = data.name !== undefined ? (data.name?.trim() || null) : undefined;
    const cleanBirthday = data.birthday !== undefined ? (data.birthday ? new Date(data.birthday) : null) : undefined;

    let updated;
    if (userToUpdate) {
      updated = await prisma.user.update({
        where: { id: userToUpdate.id },
        data: {
          name: cleanName !== undefined ? cleanName : undefined,
          email: cleanEmail || undefined,
          avatar: data.avatar !== undefined ? data.avatar : undefined,
          birthday: cleanBirthday,
        },
      });
    } else if (cleanEmail) {
      // Upsert only if record does not exist in DB yet
      const syntheticPhone = `email_${cleanEmail.replace(/[^a-z0-9]/gi, "_")}`;
      updated = await prisma.user.upsert({
        where: { email: cleanEmail },
        update: {
          name: cleanName !== undefined ? cleanName : undefined,
          avatar: data.avatar !== undefined ? data.avatar : undefined,
          birthday: cleanBirthday,
        },
        create: {
          email: cleanEmail,
          phone: syntheticPhone,
          name: cleanName || cleanEmail.split("@")[0],
          avatar: data.avatar || null,
          birthday: cleanBirthday || null,
          role: "customer",
          emailVerified: true,
          authProvider: "email",
        },
      });
    } else {
      return { success: false, error: "User record not found" };
    }

    safeRevalidate("/account");
    safeRevalidate("/account/orders");

    return {
      success: true,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        avatar: updated.avatar,
        phone: updated.phone,
        birthday: updated.birthday ? updated.birthday.toISOString() : null,
      },
    };
  } catch (error: any) {
    console.error("Error updating user profile:", error);
    return { success: false, error: error?.message || "Failed to update profile" };
  }
}

export async function getDbUser(id: string) {
  if (await denyUnlessSelf(id)) return null as never;
  try {
    if (!id || id.startsWith("usr-")) return null;
    const user = await prisma.user.findUnique({
      where: { id },
      include: { addresses: true },
    });
    if (!user) return null;
    const { passwordHash: _ph, pushToken: _pt, ...safeUser } = user as any;
    return safeUser as typeof user;
  } catch (error) {
    console.error("Error fetching db user:", error);
    return null;
  }
}

export async function getDbUserByEmail(email: string) {
  {
    const { isBrowserActionCall, sessionUserId } = await import("@/lib/action-guard");
    if (await isBrowserActionCall()) {
      const { isAdminCaller } = await import("@/lib/vendor-acting");
      if (!(await isAdminCaller())) {
        const me = await sessionUserId();
        const self = me ? await prisma.user.findUnique({ where: { id: me }, select: { email: true } }) : null;
        if (!self?.email || self.email.toLowerCase() !== String(email || "").toLowerCase()) return null;
      }
    }
  }
  try {
    if (!email) return null;
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: { addresses: true },
    });
    if (!user) return null;
    const { passwordHash: _ph, pushToken: _pt, ...safeUser } = user as any;
    return safeUser as typeof user;
  } catch (error) {
    console.error("Error fetching db user by email:", error);
    return null;
  }
}

export async function saveUserAddress(userId: string, address: any) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  try {
    if (!userId || userId.startsWith("usr-")) return { success: false, error: "Valid user ID required" };

    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    if (!userExists) return { success: false, error: "User not found" };

    const parsedLat = address.latitude !== undefined && address.latitude !== null && !isNaN(Number(address.latitude)) && Number(address.latitude) >= -90 && Number(address.latitude) <= 90 ? Number(address.latitude) : null;
    const parsedLng = address.longitude !== undefined && address.longitude !== null && !isNaN(Number(address.longitude)) && Number(address.longitude) >= -180 && Number(address.longitude) <= 180 ? Number(address.longitude) : null;
    const parsedAcc = address.accuracy !== undefined && address.accuracy !== null && !isNaN(Number(address.accuracy)) && Number(address.accuracy) >= 0 ? Number(address.accuracy) : null;
    const resolvedSource = address.source || (parsedLat !== null && parsedLng !== null ? "GPS" : "MANUAL");

    const created = await prisma.address.create({
      data: {
        userId,
        street: `${address.line1 || ""}${address.line2 ? `, ${address.line2}` : ""}`,
        city: address.city || "Bangalore",
        state: address.state || "Karnataka",
        pincode: address.pincode || "560001",
        landmark: address.landmark || null,
        label: address.label || "Home",
        latitude: parsedLat,
        longitude: parsedLng,
        accuracy: parsedAcc,
        source: resolvedSource,
        isDefault: Boolean(address.isDefault),
      },
    });

    safeRevalidate("/account");
    safeRevalidate("/checkout");

    return { success: true, address: created };
  } catch (error: any) {
    console.error("Error saving user address to DB:", error);
    return { success: false, error: error?.message || "Failed to save address" };
  }
}

export async function updateUserPhoneInDb(userId: string, phone: string, email?: string) {
  if (await denyUnlessSelf(userId)) return { success: false, error: "Unauthorized" } as never;
  try {
    if (!userId && !email) return { success: false, error: "User ID or email required" };
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) return { success: false, error: "Invalid phone number" };

    // Try to find the user by their DB id first (if it's a real DB id)
    let userToUpdate = null;
    if (userId && !userId.startsWith("usr-")) {
      userToUpdate = await prisma.user.findUnique({ where: { id: userId } });
    }

    // Fallback: find by email ONLY
    if (!userToUpdate && email) {
      userToUpdate = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    }

    if (!userToUpdate) {
      return { success: false, error: "Account not found. Please log in again." };
    }

    // Check if phone is already taken by a DIFFERENT real user
    const takenByOther = await prisma.user.findFirst({
      where: { phone: cleanPhone, NOT: { id: userToUpdate.id } },
      select: { id: true, phone: true },
    });
    // Only block if the other user has this as a real (non-synthetic) phone
    if (takenByOther && !takenByOther.phone.startsWith("google_") && !takenByOther.phone.startsWith("email_")) {
      return { success: false, error: "This mobile number is already linked to another account" };
    }

    await prisma.user.update({
      where: { id: userToUpdate.id },
      data: { phone: cleanPhone, phoneVerified: true },
    });

    safeRevalidate("/account");
    return { success: true, userId: userToUpdate.id };
  } catch (error: any) {
    console.error("Error updating user phone:", error);
    return { success: false, error: error?.message || "Failed to update phone" };
  }
}

export async function updateUserLanguageInDb(language: string, userId?: string) {
  if (await (userId ? denyUnlessSelf(userId) : Promise.resolve(false))) return { success: false, error: "Unauthorized" } as never;
  try {
    const validLangs = ["en", "hi", "kn"];
    const targetLang = validLangs.includes(language) ? language : "en";

    if (!userId || userId.startsWith("usr-")) {
      return { success: true, language: targetLang };
    }

    await prisma.user.update({
      where: { id: userId },
      data: { language: targetLang },
    });

    return { success: true, language: targetLang };
  } catch (err: any) {
    console.error("Error updating user language in DB:", err);
    return { success: false, error: err?.message };
  }
}

