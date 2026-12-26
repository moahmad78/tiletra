import { prisma } from "@/lib/prisma";

/**
 * Reports and blocks on customer reviews. They are kept in AuditLog, so no new table is needed:
 * a report is about a review, a block is one customer (userId) hiding another (entityId).
 */
const OPEN = "REVIEW_REPORTED";
const CLOSED = "REVIEW_REPORT_CLOSED";
const BLOCK = "REVIEW_AUTHOR_BLOCKED";

export const REPORT_REASONS = ["offensive", "false", "spam", "private", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** "Asha Rao" is shown to other customers as "Asha R." */
export function publicAuthorName(name?: string | null) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Verified Buyer";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

/** Saves one report per person per review. A repeat is accepted quietly and not saved again. */
export async function reportReview(input: { reviewId: string; reason: ReportReason; text?: string; userId?: string | null; ip?: string | null }) {
  const review = await prisma.review.findUnique({ where: { id: input.reviewId }, select: { id: true, userId: true, status: true, product: { select: { name: true } } } });
  if (!review || review.status !== "PUBLISHED") return { ok: false as const, status: 404, error: "This review is no longer shown." };
  if (input.userId && review.userId === input.userId) return { ok: false as const, status: 400, error: "This is your own review." };

  const before = await prisma.auditLog.findMany({ where: { entity: "Review", entityId: review.id, action: { in: [OPEN, CLOSED] } }, select: { action: true, userId: true, ipAddress: true } });
  const same = before.some((r) => (input.userId ? r.userId === input.userId : !r.userId && !!input.ip && r.ipAddress === input.ip));
  if (same) return { ok: true as const };

  await prisma.auditLog.create({
    data: { action: OPEN, entity: "Review", entityId: review.id, userId: input.userId || null, ipAddress: input.ip || null, details: { reason: input.reason, text: input.text || null } },
  });
  // One alert per review: more reports on it show up on the same card.
  if (!before.some((r) => r.action === OPEN)) {
    await prisma.adminNotification
      .create({ data: { title: "Review reported", message: `A customer reported a review on ${review.product?.name || "an item"}.`, type: "review", link: "/admin/reviews?status=reported", metadata: { reviewId: review.id } } })
      .catch((e) => console.warn("[reportReview] alert", e));
  }
  return { ok: true as const };
}

export interface ReviewReport { reason: string; text: string | null; at: Date; by: string }

/** Reports staff have not dealt with yet, by review. */
export async function openReports(reviewIds?: string[]): Promise<Map<string, ReviewReport[]>> {
  const rows = await prisma.auditLog.findMany({
    where: { action: OPEN, entity: "Review", ...(reviewIds ? { entityId: { in: reviewIds } } : {}) },
    orderBy: { createdAt: "desc" },
    select: { entityId: true, details: true, createdAt: true, user: { select: { name: true, phone: true, email: true } } },
  });
  const out = new Map<string, ReviewReport[]>();
  for (const r of rows) {
    if (!r.entityId) continue;
    const d = (r.details || {}) as { reason?: string; text?: string | null };
    const list = out.get(r.entityId) || [];
    list.push({ reason: d.reason || "other", text: d.text || null, at: r.createdAt, by: r.user?.name || r.user?.phone || r.user?.email || "Guest" });
    out.set(r.entityId, list);
  }
  return out;
}

/** Staff hid, kept or deleted the review, so its reports are done. */
export async function closeReports(reviewId: string) {
  await prisma.auditLog
    .updateMany({ where: { action: OPEN, entity: "Review", entityId: reviewId }, data: { action: CLOSED } })
    .catch((e) => console.warn("[closeReports]", e));
}

/** Customers whose reviews this person should not see. Guests send the reviews they blocked from their phone. */
export async function hiddenAuthors(userId?: string | null, blockedReviewIds: string[] = []): Promise<string[]> {
  const [saved, fromPhone] = await Promise.all([
    userId ? prisma.auditLog.findMany({ where: { action: BLOCK, entity: "User", userId }, select: { entityId: true } }) : [],
    blockedReviewIds.length ? prisma.review.findMany({ where: { id: { in: blockedReviewIds } }, select: { userId: true } }) : [],
  ]);
  const ids = new Set<string>([...saved.map((r) => r.entityId || ""), ...fromPhone.map((r) => r.userId)]);
  ids.delete("");
  if (userId) ids.delete(userId);
  return [...ids];
}

/** The author is looked up here, so the app never learns who they are. */
export async function blockAuthors(userId: string, reviewIds: string[]) {
  const [reviews, have] = await Promise.all([
    prisma.review.findMany({ where: { id: { in: reviewIds }, userId: { not: userId } }, select: { id: true, userId: true, user: { select: { name: true } } } }),
    hiddenAuthors(userId),
  ]);
  const done = new Set(have);
  for (const r of reviews) {
    if (done.has(r.userId)) continue;
    done.add(r.userId);
    await prisma.auditLog.create({ data: { action: BLOCK, entity: "User", entityId: r.userId, userId, details: { reviewId: r.id, name: publicAuthorName(r.user?.name) } } });
  }
}

export async function listBlocks(userId: string) {
  const rows = await prisma.auditLog.findMany({ where: { action: BLOCK, entity: "User", userId }, orderBy: { createdAt: "desc" }, select: { id: true, details: true } });
  return rows.map((r) => ({ id: r.id, name: ((r.details || {}) as { name?: string }).name || "Verified Buyer" }));
}

export async function unblock(userId: string, blockId: string) {
  // Removes every row for that person, so a double tap earlier cannot keep them blocked.
  const row = await prisma.auditLog.findFirst({ where: { id: blockId, action: BLOCK, userId }, select: { entityId: true } });
  if (row) await prisma.auditLog.deleteMany({ where: { action: BLOCK, entity: "User", userId, entityId: row.entityId } });
}
