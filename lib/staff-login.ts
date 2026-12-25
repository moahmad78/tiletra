/**
 * Mobile numbers the IntriHub team (admin, CPO, help desk) may log in with in the Business app.
 *
 * Only the admin sets them, in the app. They are kept in the settings table, never read from a
 * person's profile: people can type any number there, and it must not open a staff panel.
 */
import { prisma } from "@/lib/prisma";
import { STRICT_ADMIN_EMAIL } from "@/lib/admin-constants";
import { findVendorByPhone, normalizeIndianMobile } from "@/lib/phone-login";

export type StaffRole = "admin" | "cpo" | "support";
export type StaffPhone = { phone: string; role: StaffRole; userId?: string };

const KEY = "staff_login_phones";
const ROLES: StaffRole[] = ["admin", "cpo", "support"];

export async function listStaffPhones(): Promise<StaffPhone[]> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  try {
    const rows = JSON.parse(row?.value || "[]");
    return Array.isArray(rows) ? rows.filter((r) => r && normalizeIndianMobile(r.phone) === r.phone && ROLES.includes(r.role)) : [];
  } catch {
    return [];
  }
}

export async function findStaffPhone(phone: string): Promise<StaffPhone | null> {
  return (await listStaffPhones()).find((r) => r.phone === phone) || null;
}

/** The account a staff number opens, checked again at each login: a CPO who lost the role cannot get in. */
export async function staffAccount(staff: StaffPhone) {
  if (staff.role === "admin") {
    return prisma.user.findFirst({ where: { email: { equals: STRICT_ADMIN_EMAIL, mode: "insensitive" }, role: { in: ["admin", "ADMIN", "superadmin"] } } });
  }
  if (staff.role === "cpo" && staff.userId) {
    const user = await prisma.user.findUnique({ where: { id: staff.userId } });
    return user && user.role.toLowerCase() === "cpo" ? user : null;
  }
  return null;
}

/** Replaces the whole list. Returns an error in plain words, or null when saved. */
export async function saveStaffPhones(input: unknown, adminId: string): Promise<string | null> {
  if (!Array.isArray(input) || input.length > 20) return "Could not read the list.";
  const next: StaffPhone[] = [];
  for (const r of input) {
    const phone = normalizeIndianMobile(r?.phone);
    if (!phone) return "Enter a valid 10-digit mobile number.";
    if (!ROLES.includes(r.role)) return "Choose admin, CPO or help desk.";
    if (next.some((n) => n.phone === phone)) return "This number is already in the list.";
    if (await findVendorByPhone(phone)) return "This number is a vendor's login. Use another one.";
    const row: StaffPhone = { phone, role: r.role, ...(r.role === "cpo" ? { userId: String(r.userId || "") } : {}) };
    if (r.role === "cpo" && !(await staffAccount(row))) return "Choose who the CPO is.";
    next.push(row);
  }
  const before = await listStaffPhones();
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(next) }, update: { value: JSON.stringify(next) } });
  await prisma.adminAuditLog
    .create({ data: { adminId, action: "STAFF_LOGIN_NUMBERS_CHANGED", entity: "Setting", entityId: KEY, actorRole: "ADMIN", before: { numbers: before.length }, after: { numbers: next.length } } })
    .catch((e) => console.error("[staff-login] audit", e));
  return null;
}
