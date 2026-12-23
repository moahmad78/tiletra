/** Who a bulk message or a calling list goes to: our customers, our vendors, or an uploaded list. */
import { prisma } from "@/lib/prisma";
import { whatsappNumber } from "@/lib/whatsapp-service";
import { usableEmail } from "@/lib/support-messages";

export type Audience =
  | { type: "customers"; segment: "all" | "new" | "old" | "never_ordered" }
  | { type: "vendors"; segment: "active" | "leads"; categories: string[] }
  | { type: "list"; listId: string };
export type Channel = "whatsapp" | "email" | "sms";
export type Person = { name: string; phone: string | null; email: string | null };

const NEW_DAYS = 30;
const one = <T extends string>(v: unknown, allowed: readonly T[]): T => (allowed.includes(v as T) ? (v as T) : allowed[0]);

export function parseAudience(raw: any): Audience {
  if (raw?.type === "vendors") {
    const categories = (Array.isArray(raw.categories) ? raw.categories : []).map(String).filter(Boolean).slice(0, 50);
    return { type: "vendors", segment: one(raw.segment, ["active", "leads"] as const), categories };
  }
  if (raw?.type === "list") return { type: "list", listId: String(raw.listId || "") };
  return { type: "customers", segment: one(raw?.segment, ["all", "new", "old", "never_ordered"] as const) };
}

/** Vendor.category is free text such as "Tiles, Paint"; vendors also count for what they sell. */
const splitCategories = (text: string | null | undefined) =>
  String(text || "").split(/[,;|/]/).map((c) => c.trim()).filter((c) => c && !/^general$/i.test(c));

const has = (list: string[], wanted: string[]) => {
  const low = new Set(list.map((c) => c.toLowerCase()));
  return wanted.some((w) => low.has(w.toLowerCase()));
};

async function vendorRows(segment: "active" | "leads") {
  if (segment === "leads") {
    const rows = await prisma.vendorApplication.findMany({
      where: { status: { in: ["new_inquiry", "contacted"] } },
      select: { businessName: true, ownerName: true, phone: true, email: true, category: true },
    });
    return rows.map((r) => ({ name: r.ownerName || r.businessName, phone: r.phone, email: r.email, categories: splitCategories(r.category) }));
  }
  const [vendors, sold] = await Promise.all([
    prisma.vendor.findMany({ where: { status: "approved" }, select: { id: true, businessName: true, contactPhone: true, contactEmail: true, category: true } }),
    prisma.product.findMany({
      where: { vendorId: { not: null } },
      distinct: ["vendorId", "categoryId"],
      select: { vendorId: true, category: { select: { name: true, parent: { select: { name: true } } } } },
    }),
  ]);
  const byVendor = new Map<string, Set<string>>();
  for (const p of sold) {
    const set = byVendor.get(p.vendorId!) || new Set<string>();
    if (p.category) set.add(p.category.parent?.name || p.category.name);
    byVendor.set(p.vendorId!, set);
  }
  return vendors.map((v) => ({
    name: v.businessName,
    phone: v.contactPhone,
    email: v.contactEmail,
    categories: [...new Set([...splitCategories(v.category), ...(byVendor.get(v.id) || [])])],
  }));
}

/** The categories staff can pick, with how many vendors each has. */
export async function vendorCategories(segment: "active" | "leads") {
  const count = new Map<string, { name: string; count: number }>();
  for (const v of await vendorRows(segment)) {
    for (const key of new Set(v.categories.map((c) => c.toLowerCase()))) {
      const row = count.get(key) || { name: v.categories.find((c) => c.toLowerCase() === key)!, count: 0 };
      row.count++;
      count.set(key, row);
    }
  }
  return [...count.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

async function customerRows(segment: string): Promise<Person[]> {
  const [users, saved, orders, vendors] = await Promise.all([
    prisma.user.findMany({ where: { role: "customer" }, select: { name: true, phone: true, email: true, createdAt: true } }),
    prisma.customer.findMany({ select: { name: true, phone: true, email: true, createdAt: true, status: true, totalOrders: true } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, select: { customerName: true, customerPhone: true, customerEmail: true, createdAt: true } }),
    prisma.vendor.findMany({ select: { contactPhone: true } }),
  ]);
  type Row = Person & { since: number; ordered: boolean; blocked: boolean };
  const people = new Map<string, Row>();
  const add = (name: string | null, phoneRaw: string | null, emailRaw: string | null, since: Date, ordered: boolean, blocked = false) => {
    const phone = whatsappNumber(phoneRaw);
    const email = usableEmail(emailRaw);
    const key = phone || email;
    if (!key) return;
    const row = people.get(key);
    if (!row) {
      people.set(key, { name: String(name || "").trim(), phone, email, since: +since, ordered, blocked });
      return;
    }
    row.name ||= String(name || "").trim();
    row.email ||= email;
    row.since = Math.min(row.since, +since);
    row.ordered ||= ordered;
    row.blocked ||= blocked;
  };
  for (const u of users) add(u.name, u.phone, u.email, u.createdAt, false);
  for (const c of saved) add(c.name, c.phone, c.email, c.createdAt, c.totalOrders > 0, c.status === "Blocked");
  for (const o of orders) add(o.customerName, o.customerPhone, o.customerEmail, o.createdAt, true);
  const vendorPhones = new Set(vendors.map((v) => whatsappNumber(v.contactPhone)));
  const cutoff = Date.now() - NEW_DAYS * 864e5;
  return [...people.values()].filter(
    (p) =>
      !p.blocked &&
      !(p.phone && vendorPhones.has(p.phone)) &&
      (segment === "new" ? p.since >= cutoff : segment === "old" ? p.since < cutoff : segment === "never_ordered" ? !p.ordered : true)
  );
}

export async function resolvePeople(audience: Audience): Promise<Person[]> {
  if (audience.type === "customers") return customerRows(audience.segment);
  if (audience.type === "vendors") {
    const rows = await vendorRows(audience.segment);
    return rows
      .filter((v) => audience.categories.length === 0 || has(v.categories, audience.categories))
      .map((v) => ({ name: v.name, phone: whatsappNumber(v.phone), email: usableEmail(v.email) }));
  }
  const rows = await prisma.outreachContact.findMany({ where: { listId: audience.listId }, orderBy: { id: "asc" } });
  return rows.map((r) => ({ name: r.name, phone: r.phone, email: r.email }));
}

export async function describeAudience(audience: Audience): Promise<string> {
  if (audience.type === "customers") return { all: "All customers", new: "New customers", old: "Old customers", never_ordered: "Never ordered" }[audience.segment];
  if (audience.type === "vendors") return [audience.segment === "leads" ? "Vendor leads" : "Vendors", ...audience.categories].join(" · ");
  return (await prisma.outreachList.findUnique({ where: { id: audience.listId } }))?.name || "Uploaded list";
}

/** Everyone who said stop, or switched this channel (or offers) off in their account. */
export async function optedOut(channel: Channel): Promise<Set<string>> {
  const [stops, prefs] = await Promise.all([
    prisma.outreachOptOut.findMany({ select: { address: true } }),
    prisma.notificationPreference.findMany({
      where: { OR: [{ promotional: false }, { [channel]: false }] },
      select: { user: { select: { phone: true, email: true } } },
    }),
  ]);
  const out = new Set(stops.map((s) => s.address));
  for (const p of prefs) {
    const address = channel === "email" ? usableEmail(p.user.email) : whatsappNumber(p.user.phone);
    if (address) out.add(address);
  }
  return out;
}

/** One entry per address, without wrong numbers and without people who said stop. */
export async function recipientsFor(audience: Audience, channel: Channel) {
  const [people, stopped] = await Promise.all([resolvePeople(audience), optedOut(channel)]);
  const byAddress = new Map<string, { address: string; name: string }>();
  let missing = 0;
  let stop = 0;
  for (const p of people) {
    const address = channel === "email" ? p.email : p.phone;
    if (!address) missing++;
    else if (stopped.has(address)) stop++;
    else if (!byAddress.has(address)) byAddress.set(address, { address, name: p.name });
  }
  return { recipients: [...byAddress.values()], total: people.length, missing, stopped: stop };
}
