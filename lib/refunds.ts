/**
 * Refunds for orders: the one place that moves refund money and records it.
 *
 * Every refund is a row in OrderRefund. A row is written (status "initiating") before Razorpay is
 * called, so a crash, timeout or double click can never lose track of money or send it twice:
 *   initiating → pending → processed      normal online refund
 *   initiating → failed                   Razorpay refused it
 *   initiating → unknown → …              no clear answer; checked again with syncRefund()
 *   processed                             manual refund (staff already paid it, reference saved)
 * Everything except "failed" counts against what the customer paid.
 */
import { prisma } from "@/lib/prisma";
import type { Order, OrderRefund, Prisma } from "@prisma/client";

export const MANUAL_REFUND_METHODS = ["bank_transfer", "upi", "cash"] as const;
export type RefundMethod = "original_payment" | (typeof MANUAL_REFUND_METHODS)[number];

const API = "https://api.razorpay.com/v1";
const NOTE_KEY = "intrihub_refund_id";
/** After this long, a refund Razorpay has no record of never reached it. */
const LOST_AFTER_MS = 15 * 60 * 1000;
const REPEAT_GUARD_MS = 2 * 60 * 1000;

type RefundCode = "invalid" | "not_found" | "not_paid" | "over_limit" | "busy" | "not_configured" | "gateway";

export class RefundError extends Error {
  constructor(public code: RefundCode, message: string) {
    super(message);
  }
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** "1,250.50" style input is refused: only plain amounts with at most 2 decimals. */
export function parseAmountToPaise(input: unknown): number | null {
  const text = String(input ?? "").trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) return null;
  const paise = Math.round(Number(text) * 100);
  return paise >= 100 ? paise : null; // Razorpay's minimum is ₹1
}

// ── Razorpay ────────────────────────────────────────────────────────────────

type RazorpayRefund = { id: string; status?: string; amount?: number; notes?: Record<string, string> | unknown[] };

type GatewayResult<T> = { ok: true; data: T } | { ok: false; certain: boolean; error: string };

export function razorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

/** `certain: false` means the request may have worked, so it must not be treated as failed. */
async function razorpay<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<GatewayResult<T>> {
  const auth = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID?.trim()}:${process.env.RAZORPAY_KEY_SECRET?.trim()}`
  ).toString("base64");
  try {
    const res = await fetch(`${API}${path}`, {
      method: init.method || "GET",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", ...init.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { ok: true, data: data as T };
    const certain = res.status >= 400 && res.status < 500 && ![408, 409, 429].includes(res.status);
    return { ok: false, certain, error: data?.error?.description || `Razorpay error (HTTP ${res.status})` };
  } catch (err: any) {
    return { ok: false, certain: false, error: err?.name === "TimeoutError" ? "Razorpay did not answer in time" : "Could not reach Razorpay" };
  }
}

/** The Razorpay payment to refund, or null for COD and unpaid orders. */
export function onlinePaymentId(order: Pick<Order, "paymentMethod" | "razorpayPaymentId" | "paymentId">): string | null {
  if (String(order.paymentMethod || "").toUpperCase() === "COD") return null;
  const id = order.razorpayPaymentId || order.paymentId;
  return id && /^pay_\w+$/.test(id) ? id : null;
}

// ── How much can still be refunded ──────────────────────────────────────────

type Db = Pick<typeof prisma, "orderRefund" | "returnRequest"> | Prisma.TransactionClient;

async function refundTotals(db: Db, order: Order) {
  const rows = await db.orderRefund.findMany({ where: { orderId: order.id }, orderBy: { createdAt: "desc" } });
  const live = rows.filter((r) => r.status !== "failed");
  const sum = (list: OrderRefund[]) => list.reduce((t, r) => t + r.amountPaise, 0);
  const online = sum(live.filter((r) => r.method === "original_payment"));
  let manual = sum(live.filter((r) => r.method !== "original_payment"));

  // Refunds the old screen recorded as paid by hand, before OrderRefund existed.
  const old = await db.returnRequest.findMany({
    where: { orderId: order.id, status: "Refunded", refundMethod: { in: ["bank_transfer", "cash", "wallet_credit"] }, refunds: { none: {} } },
    select: { refundAmount: true },
  });
  manual += old.reduce((t, r) => t + Math.round((r.refundAmount || 0) * 100), 0);

  const paid = order.paymentStatus === "Paid" || order.paymentStatus === "Refunded" || order.paymentCollected;
  const paidPaise = paid ? Math.round(order.total * 100) : 0;
  // Cancelled and refunded in full before OrderRefund existed.
  const refundedEarlier = rows.length === 0 && (order.paymentStatus === "Refunded" || (!!order.refundId && order.refundStatus === "processed"));
  return { rows, online, manual, paidPaise, refundedEarlier };
}

export async function getRefundSummary(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new RefundError("not_found", "Order not found.");
  const t = await refundTotals(prisma, order);
  return {
    refunds: t.rows,
    paidPaise: t.paidPaise,
    refundablePaise: t.refundedEarlier ? 0 : Math.max(0, t.paidPaise - t.online - t.manual),
    refundedEarlier: t.refundedEarlier,
    onlineAvailable: Boolean(onlinePaymentId(order)) && razorpayConfigured(),
  };
}

// ── Creating a refund ───────────────────────────────────────────────────────

export type CreateRefundInput = {
  orderId: string;
  /** Leave out to refund everything that is still refundable. */
  amountPaise?: number;
  method: RefundMethod;
  reference?: string | null;
  notes?: string | null;
  returnRequestId?: string | null;
  /** Same key = same refund. The caller keeps it when it retries. */
  idempotencyKey: string;
  createdBy: string;
  /** Order cancellation already sends its own "refund started" message. */
  notifyStarted?: boolean;
};

export async function createRefund(input: CreateRefundInput): Promise<OrderRefund> {
  const manual = (MANUAL_REFUND_METHODS as readonly string[]).includes(input.method);
  const reference = (input.reference || "").trim().slice(0, 120);
  if (!manual && input.method !== "original_payment") throw new RefundError("invalid", "Unknown refund method.");
  if (manual && reference.length < 4) {
    throw new RefundError("invalid", "Enter the reference (UTR, UPI or receipt number) for a manual refund.");
  }
  if (!/^[\w-]{10,64}$/.test(input.idempotencyKey)) throw new RefundError("invalid", "Invalid request key.");
  if (input.amountPaise !== undefined && (!Number.isInteger(input.amountPaise) || input.amountPaise < 100)) {
    throw new RefundError("invalid", "Enter a valid refund amount (minimum ₹1).");
  }

  const order = await prisma.order.findUnique({ where: { id: input.orderId } });
  if (!order) throw new RefundError("not_found", "Order not found.");

  const paymentId = onlinePaymentId(order);
  if (!manual && !paymentId) {
    throw new RefundError("invalid", "This order has no online payment. Use bank transfer, UPI or cash and enter the reference.");
  }
  if (!manual && !razorpayConfigured()) throw new RefundError("not_configured", "Razorpay is not configured on the server.");

  // A repeat of a request we already have: answer with that refund, do not ask Razorpay again.
  const same = await prisma.orderRefund.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (same) return assertSameRequest(same, input);

  // Razorpay knows about refunds made from its own dashboard, so its numbers are checked too.
  let captured = Infinity;
  let gatewayRefunded = 0;
  if (paymentId && razorpayConfigured()) {
    const payment = await razorpay<{ amount: number; amount_refunded?: number; status: string; currency?: string }>(
      `/payments/${paymentId}`
    );
    if (!payment.ok) throw new RefundError("gateway", `Could not check the payment with Razorpay: ${payment.error}`);
    if (!["captured", "refunded"].includes(payment.data.status)) {
      throw new RefundError("not_paid", `Razorpay shows this payment as "${payment.data.status}", so nothing can be refunded.`);
    }
    captured = Number(payment.data.amount) || 0;
    gatewayRefunded = Number(payment.data.amount_refunded) || 0;
  }

  let row: OrderRefund;
  try {
    row = await prisma.$transaction(async (tx) => {
      // One refund at a time per order: the second request waits here and then sees the first one.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
      const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      const t = await refundTotals(tx, fresh);

      if (t.paidPaise === 0) throw new RefundError("not_paid", "The customer has not paid for this order, so there is nothing to refund.");
      if (t.refundedEarlier) throw new RefundError("over_limit", "This order is already marked as fully refunded.");
      if (t.rows.some((r) => r.status === "initiating" || r.status === "unknown")) {
        throw new RefundError("busy", "Another refund on this order is still being confirmed. Use “Check status” on it first.");
      }

      const paidPaise = Math.min(t.paidPaise, captured);
      const left = Math.max(0, paidPaise - Math.max(t.online, gatewayRefunded) - t.manual);
      const amountPaise = input.amountPaise ?? left;
      if (amountPaise < 100 || amountPaise > left) {
        throw new RefundError("over_limit", left > 0 ? `Only ${rupees(left)} can still be refunded on this order.` : "This order is already fully refunded.");
      }
      const repeat = t.rows.find(
        (r) => r.status !== "failed" && r.amountPaise === amountPaise && r.method === input.method && Date.now() - r.createdAt.getTime() < REPEAT_GUARD_MS
      );
      if (repeat) throw new RefundError("busy", `A ${rupees(amountPaise)} refund was made on this order moments ago. If you need a second one, wait 2 minutes.`);

      if (input.returnRequestId) {
        const ret = await tx.returnRequest.findFirst({ where: { id: input.returnRequestId, orderId: order.id }, select: { id: true } });
        if (!ret) throw new RefundError("invalid", "This return does not belong to the order.");
      }

      return tx.orderRefund.create({
        data: {
          orderId: order.id,
          returnRequestId: input.returnRequestId || null,
          idempotencyKey: input.idempotencyKey,
          method: input.method,
          status: manual ? "processed" : "initiating",
          processedAt: manual ? new Date() : null,
          amountPaise,
          paidPaise,
          razorpayPaymentId: manual ? null : paymentId,
          reference: reference || null,
          notes: input.notes?.trim().slice(0, 500) || null,
          createdBy: input.createdBy,
          // Marked as already told, so only the "completed" message goes out later.
          notifiedPendingAt: input.notifyStarted === false ? new Date() : null,
        },
      });
    }, { timeout: 15000 });
  } catch (err: any) {
    if (err?.code === "P2002") {
      const existing = await prisma.orderRefund.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) return assertSameRequest(existing, input);
    }
    throw err;
  }

  if (manual) {
    await afterProcessed(row);
    return row;
  }

  const result = await razorpay<RazorpayRefund>(`/payments/${paymentId}/refund`, {
    method: "POST",
    headers: { "X-Refund-Idempotency": row.id },
    body: { amount: row.amountPaise, speed: "normal", receipt: row.id, notes: { [NOTE_KEY]: row.id, order_id: order.id } },
  });
  if (result.ok) return applyRazorpayRefund(row, result.data);
  return result.certain ? markFailed(row, result.error) : markUnknown(row, result.error);
}

function assertSameRequest(row: OrderRefund, input: CreateRefundInput) {
  if (row.orderId !== input.orderId || row.method !== input.method || (input.amountPaise !== undefined && row.amountPaise !== input.amountPaise)) {
    throw new RefundError("invalid", "This request was already used for a different refund. Close this window and start again.");
  }
  return row;
}

// ── Moving a refund to its next status ──────────────────────────────────────

const OPEN = ["initiating", "unknown", "pending"];

async function applyRazorpayRefund(row: OrderRefund, refund: RazorpayRefund): Promise<OrderRefund> {
  if (refund.status === "failed") return markFailed(row, "Razorpay could not complete the refund.", refund.id);
  const status = refund.status === "processed" ? "processed" : "pending";
  // Only open refunds move, so a late "pending" can never undo "processed".
  const { count } = await prisma.orderRefund.updateMany({
    where: { id: row.id, status: { in: OPEN } },
    data: { status, razorpayRefundId: refund.id, error: null, ...(status === "processed" ? { processedAt: new Date() } : {}) },
  });
  const now = await prisma.orderRefund.findUniqueOrThrow({ where: { id: row.id } });
  if (count === 0) return now;
  if (status === "processed") {
    await afterProcessed(now);
  } else {
    await updateOrderRefundState(now.orderId);
    await notifyCustomer(now, "started");
  }
  return now;
}

async function markFailed(row: OrderRefund, error: string, razorpayRefundId?: string): Promise<OrderRefund> {
  const { count } = await prisma.orderRefund.updateMany({
    where: { id: row.id, status: { in: OPEN } },
    data: { status: "failed", error: error.slice(0, 500), ...(razorpayRefundId ? { razorpayRefundId } : {}) },
  });
  const now = await prisma.orderRefund.findUniqueOrThrow({ where: { id: row.id } });
  if (count > 0) {
    await updateOrderRefundState(now.orderId);
    await addStaffNote(now, `[Refund FAILED] ${rupees(now.amountPaise)}. ${error}`, "Open");
  }
  return now;
}

async function markUnknown(row: OrderRefund, error: string): Promise<OrderRefund> {
  await prisma.orderRefund.updateMany({ where: { id: row.id, status: "initiating" }, data: { status: "unknown", error: error.slice(0, 500) } });
  await updateOrderRefundState(row.orderId);
  return prisma.orderRefund.findUniqueOrThrow({ where: { id: row.id } });
}

/** Asks Razorpay for the real status of an open refund. Never creates a new refund. */
export async function syncRefund(id: string): Promise<OrderRefund> {
  const row = await prisma.orderRefund.findUnique({ where: { id } });
  if (!row) throw new RefundError("not_found", "Refund not found.");
  if (!OPEN.includes(row.status) || !row.razorpayPaymentId) return row;
  if (!razorpayConfigured()) throw new RefundError("not_configured", "Razorpay is not configured on the server.");

  if (row.razorpayRefundId) {
    const one = await razorpay<RazorpayRefund>(`/refunds/${row.razorpayRefundId}`);
    if (!one.ok) throw new RefundError("gateway", one.error);
    return applyRazorpayRefund(row, one.data);
  }
  const list = await razorpay<{ items?: RazorpayRefund[] }>(`/payments/${row.razorpayPaymentId}/refunds?count=100`);
  if (!list.ok) throw new RefundError("gateway", list.error);
  const match = (list.data.items || []).find((r) => noteId(r) === row.id);
  if (match) return applyRazorpayRefund(row, match);
  if (Date.now() - row.createdAt.getTime() > LOST_AFTER_MS) {
    return markFailed(row, "The refund never reached Razorpay. No money was moved; you can try again.");
  }
  return row;
}

const noteId = (r: RazorpayRefund) => (r.notes && !Array.isArray(r.notes) ? r.notes[NOTE_KEY] : undefined);

/** refund.created / refund.processed / refund.failed, after the webhook signature was checked. */
export async function handleRefundWebhook(refund: RazorpayRefund | undefined) {
  if (!refund?.id) return;
  const ours = noteId(refund);
  const row = await prisma.orderRefund.findFirst({
    where: { OR: [{ razorpayRefundId: refund.id }, ...(ours ? [{ id: ours }] : [])] },
  });
  if (row) await applyRazorpayRefund(row, refund);
  else console.warn(`[refunds] Webhook for a refund that was not made here: ${refund.id}`);
}

// ── What follows from a refund ──────────────────────────────────────────────

async function afterProcessed(row: OrderRefund) {
  if (row.returnRequestId) {
    await prisma.returnRequest.update({
      where: { id: row.returnRequestId },
      data: {
        status: "Refunded",
        refundAmount: row.amountPaise / 100,
        refundMethod: row.method,
        refundNotes: row.reference || row.razorpayRefundId,
        refundDate: row.processedAt || new Date(),
        resolvedAt: new Date(),
      },
    });
  }
  await updateOrderRefundState(row.orderId);
  const via = row.method === "original_payment" ? `Razorpay ${row.razorpayRefundId}` : `${row.method} (manual), ref ${row.reference}`;
  await addStaffNote(row, `[Refund done] ${rupees(row.amountPaise)} via ${via}.${row.notes ? ` Notes: ${row.notes}` : ""}`, "Resolved");
  await notifyCustomer(row, "done");
}

/** Keeps the summary fields on Order in step with the refund rows. */
async function updateOrderRefundState(orderId: string) {
  const rows = await prisma.orderRefund.findMany({ where: { orderId }, orderBy: { createdAt: "desc" } });
  if (rows.length === 0) return;
  const done = rows.filter((r) => r.status === "processed");
  const full = done.reduce((t, r) => t + r.amountPaise, 0) >= Math.min(...rows.map((r) => r.paidPaise));
  const refundStatus = full
    ? "processed"
    : rows.some((r) => OPEN.includes(r.status))
    ? "pending"
    : rows[0].status === "failed"
    ? "failed"
    : "partially_refunded";
  await prisma.order.update({
    where: { id: orderId },
    data: {
      refundStatus,
      refundId: rows.find((r) => r.razorpayRefundId && r.status !== "failed")?.razorpayRefundId ?? null,
      ...(full ? { paymentStatus: "Refunded" } : {}),
    },
  });
}

async function addStaffNote(row: OrderRefund, note: string, status: "Open" | "Resolved") {
  try {
    const order = await prisma.order.findUnique({ where: { id: row.orderId }, select: { customerName: true, customerPhone: true } });
    await prisma.complaintNote.create({
      data: {
        orderId: row.orderId,
        customerPhone: order?.customerPhone,
        customerName: order?.customerName,
        note,
        status,
        priority: status === "Open" ? "High" : "Medium",
        category: "Payment",
        createdBy: row.createdBy,
        resolvedAt: status === "Resolved" ? new Date() : null,
      },
    });
  } catch (err) {
    console.warn("[refunds] Staff note not saved:", err);
  }
}

/** Each message goes out once, whoever gets here first (our own call, the webhook or a status check). */
async function notifyCustomer(row: OrderRefund, stage: "started" | "done") {
  const field = stage === "started" ? "notifiedPendingAt" : "notifiedDoneAt";
  const claimed = await prisma.orderRefund.updateMany({ where: { id: row.id, [field]: null }, data: { [field]: new Date() } });
  if (claimed.count === 0) return;
  try {
    const order = await prisma.order.findUnique({ where: { id: row.orderId }, select: { userId: true } });
    if (!order?.userId) return;
    const { notify } = await import("@/lib/notifications/service");
    const i18n = await import("@/lib/notifications/customer-i18n");
    const lang = await i18n.getUserNotifyLang(order.userId);
    const amount = row.amountPaise / 100;
    const copy =
      stage === "started"
        ? i18n.refundInitiatedCopy(lang, amount, row.orderId)
        : row.method === "original_payment"
        ? i18n.refundCompletedCopy(lang, amount, row.orderId)
        : i18n.manualRefundCopy(lang, amount, row.orderId, row.method, row.reference || "");
    await notify({
      type: stage === "started" ? "REFUND_INITIATED" : "REFUND_COMPLETED",
      userId: order.userId,
      title: copy.title,
      body: copy.body,
      dedupeKey: `refund_${row.id}_${stage}`,
      data: { orderId: row.orderId, amount },
    });
  } catch (err) {
    console.warn("[refunds] Customer notification failed:", err);
  }
}
