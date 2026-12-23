"use server";
import { denyUnlessStaff } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { safeRevalidate } from "@/lib/formatters";

export interface TransactionFilters {
  status?: string;
  method?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function getAdminTransactions(filters: TransactionFilters = {}) {
  if (await denyUnlessStaff()) return (() => { throw new Error("Unauthorized"); })() as never;
  try {
    const { status, method, search = "", page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (status && status !== "all") {
      where.paymentStatus = { equals: status, mode: "insensitive" };
    }

    if (method && method !== "all") {
      if (method === "COD") {
        where.paymentMethod = "COD";
      } else {
        where.paymentMethod = { not: "COD" };
      }
    }

    if (search.trim()) {
      const q = search.trim();
      where.OR = [
        { id: { contains: q, mode: "insensitive" } },
        { customerName: { contains: q, mode: "insensitive" } },
        { customerPhone: { contains: q, mode: "insensitive" } },
        { razorpayPaymentId: { contains: q, mode: "insensitive" } },
        { paymentId: { contains: q, mode: "insensitive" } },
      ];
    }

    const [orders, totalCount, allFinancials, allSplits] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          items: {
            select: {
              id: true,
              productName: true,
              boxQuantity: true,
              totalPrice: true,
            },
          },
        },
      }),
      prisma.order.count({ where }),
      // Global metrics (independent of pagination)
      prisma.order.findMany({
        select: {
          id: true,
          total: true,
          paymentMethod: true,
          paymentStatus: true,
        },
      }),
      prisma.vendorOrderSplit.findMany({
        select: {
          orderId: true,
          commissionAmount: true,
          vendorPayoutAmount: true,
          subtotal: true,
        },
      }),
    ]);

    // Attach splits to current page orders
    const currentOrderIds = orders.map((o) => o.id);
    const pageSplits = await prisma.vendorOrderSplit.findMany({
      where: { orderId: { in: currentOrderIds } },
    });

    const splitsByOrder = new Map<string, any[]>();
    for (const s of pageSplits) {
      const list = splitsByOrder.get(s.orderId) || [];
      list.push(s);
      splitsByOrder.set(s.orderId, list);
    }

    const enrichedOrders = orders.map((o) => ({
      ...o,
      splits: splitsByOrder.get(o.id) || [],
    }));

    // Calculate global metrics
    const splitsCommissionMap = new Map<string, number>();
    for (const s of allSplits) {
      const current = splitsCommissionMap.get(s.orderId) || 0;
      splitsCommissionMap.set(s.orderId, current + (s.commissionAmount || 0));
    }

    let totalGross = 0;
    let onlineGross = 0;
    let codGross = 0;
    let commissionEarned = 0;
    let refundedTotal = 0;
    let pendingTotal = 0;

    for (const o of allFinancials) {
      const amt = o.total || 0;
      totalGross += amt;

      if (String(o.paymentMethod || "").toUpperCase() === "COD") {
        codGross += amt;
      } else {
        onlineGross += amt;
      }

      if (o.paymentStatus === "Paid") {
        commissionEarned += splitsCommissionMap.get(o.id) || 0;
      } else if (o.paymentStatus === "Refunded") {
        refundedTotal += amt;
      } else if (o.paymentStatus === "Pending") {
        pendingTotal += amt;
      }
    }

    return {
      success: true,
      orders: enrichedOrders,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit) || 1,
      stats: {
        totalGross,
        onlineGross,
        codGross,
        commissionEarned,
        refundedTotal,
        pendingTotal,
        transactionsCount: allFinancials.length,
      },
    };
  } catch (error: any) {
    console.error("[getAdminTransactions Error]:", error);
    return {
      success: false,
      error: error?.message || "Failed to fetch transactions",
      orders: [],
      totalCount: 0,
      page: 1,
      totalPages: 1,
      stats: {
        totalGross: 0,
        onlineGross: 0,
        codGross: 0,
        commissionEarned: 0,
        refundedTotal: 0,
        pendingTotal: 0,
        transactionsCount: 0,
      },
    };
  }
}

/**
 * Refunds everything that is still refundable, then cancels the order and stops vendor payouts.
 * The money moves first (lib/refunds.ts): if that fails, the order is left as it was.
 */
export async function processAdminRefund(params: {
  orderId: string;
  reason?: string;
  /** Only for orders without an online payment: how staff already paid the customer back. */
  manual?: { method: "bank_transfer" | "upi" | "cash"; reference: string };
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const { orderId, manual } = params;
    const reason = (params.reason || "Customer requested refund").trim().slice(0, 300);
    const { createRefund, getRefundSummary, syncRefund } = await import("@/lib/refunds");
    const { getHelpdeskActor } = await import("@/lib/api-guard");
    const actor = await getHelpdeskActor();

    // An earlier try may have had no clear answer from Razorpay: find out before doing anything.
    let summary = await getRefundSummary(orderId);
    const unclear = summary.refunds.filter((r) => r.status === "initiating" || r.status === "unknown");
    if (unclear.length) {
      for (const r of unclear) await syncRefund(r.id);
      summary = await getRefundSummary(orderId);
    }
    if (summary.refunds.some((r) => r.status === "initiating" || r.status === "unknown")) {
      return { success: false, error: "Razorpay has not confirmed the refund yet. Order not changed. Press Refund again in a few minutes to check." };
    }
    if (summary.refundedEarlier) return { success: false, error: "This transaction is already refunded" };

    let onTheWay = summary.refunds.some((r) => r.status === "pending");
    let note = "earlier";
    if (summary.refundablePaise > 0) {
      const refund = await createRefund({
        orderId,
        method: summary.onlineAvailable ? "original_payment" : manual?.method || "bank_transfer",
        reference: summary.onlineAvailable ? null : manual?.reference,
        notes: reason,
        idempotencyKey: crypto.randomUUID(),
        createdBy: actor,
      });
      if (refund.status === "failed") {
        return { success: false, error: `Refund failed, order not changed: ${refund.error || "Razorpay refused it"}` };
      }
      if (refund.status === "initiating" || refund.status === "unknown") {
        return { success: false, error: "Razorpay has not confirmed the refund yet. Order not changed. Press Refund again in a few minutes to check." };
      }
      onTheWay ||= refund.status === "pending";
      note = `₹${(refund.amountPaise / 100).toLocaleString("en-IN")}`;
    } else if (!summary.refunds.some((r) => r.status === "processed" || r.status === "pending")) {
      return { success: false, error: "The customer has not paid for this order, so there is nothing to refund." };
    }

    // The refund is made. Cancel the order and stop vendor payouts together.
    const line = `[REFUND]: ${note} on ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}. Reason: ${reason}. By ${actor}`;
    const alreadyPaid = await prisma.vendorOrderSplit.count({ where: { orderId, payoutId: { not: null } } });
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { internalNotes: true } });
      // Payouts take only "delivered" shares, so "cancelled" keeps this one out. The amounts are a
      // price snapshot the database layer refuses to change.
      await tx.vendorOrderSplit.updateMany({
        where: { orderId, payoutId: null },
        data: { fulfillmentStatus: "cancelled", cancelledBy: "cpo", cancelReason: reason },
      });
      return tx.order.update({
        where: { id: orderId },
        data: { orderStatus: "Cancelled", cancelledBy: "cpo", cancelReason: reason, internalNotes: [current.internalNotes, line].filter(Boolean).join("\n") },
      });
    });

    try {
      await prisma.adminNotification.create({
        data: {
          title: `Refund: #${orderId}`,
          message: `Refund ${note} to ${updated.customerName} (${reason}). By ${actor}`,
          type: "refund",
          link: `/admin/orders/${orderId}`,
        },
      });
    } catch {}

    safeRevalidate("/admin/orders");
    safeRevalidate("/admin/transactions");
    safeRevalidate("/admin");

    return {
      success: true,
      message:
        (onTheWay ? "Refund started. Razorpay is sending it to the customer." : "Refund done. Order cancelled.") +
        (alreadyPaid ? " The vendor was already paid for this order: settle that with the vendor." : ""),
      order: updated,
    };
  } catch (error: any) {
    console.error("[processAdminRefund Error]:", error);
    return { success: false, error: error?.message || "Failed to process refund" };
  }
}

export async function markCodPaymentCollected(params: {
  orderId: string;
  adminName?: string;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const { orderId, adminName = "Admin" } = params;

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: "Paid",
        paymentCollected: true,
      },
    });

    await prisma.vendorOrderSplit.updateMany({
      where: { orderId },
      data: {
        paymentCollected: true,
      },
    });

    safeRevalidate("/admin/orders");
    safeRevalidate("/admin/transactions");

    return {
      success: true,
      message: `Cash collection confirmed for Order #${orderId}.`,
      order: updated,
    };
  } catch (error: any) {
    return { success: false, error: error?.message || "Failed to mark COD collected" };
  }
}
