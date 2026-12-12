"use client";

import React, { useEffect, useState } from "react";
import {
  getAdminPricingOverview,
  updateCategoryMarginAndRecalc,
  resolvePendingReviewProduct,
} from "@/lib/actions/pricing-admin";
import { MIN_MARGIN_PCT, getDiscountPercent } from "@/lib/pricing";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle, AlertTriangle, Percent, History } from "lucide-react";

export default function AdminPricingPage() {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<any[]>([]);
  const [reviewQueue, setReviewQueue] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [flaggedVendors, setFlaggedVendors] = useState<any[]>([]);
  const [editingMargins, setEditingMargins] = useState<Record<string, string>>({});
  const [savingCatId, setSavingCatId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminPricingOverview();
      if (res.success) {
        setCategories(res.categories || []);
        setReviewQueue(res.reviewQueue || []);
        setAuditLogs(res.auditLogs || []);
        setFlaggedVendors(res.flaggedVendors || []);
        const map: Record<string, string> = {};
        (res.categories || []).forEach((c: any) => {
          map[c.id] = String(c.marginPct ?? MIN_MARGIN_PCT);
        });
        setEditingMargins(map);
      } else {
        toast.error(res.error || "Failed to load pricing overview");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveCategoryMargin = async (cat: any) => {
    const val = Number(editingMargins[cat.id]);
    if (!Number.isFinite(val) || val < MIN_MARGIN_PCT) {
      toast.error(`Margin must be at least ${MIN_MARGIN_PCT}%`);
      return;
    }
    const ok = window.confirm(
      `Customer prices for ${cat.liveProductCount} live products will update. Past orders will remain unchanged. Continue?`
    );
    if (!ok) return;

    setSavingCatId(cat.id);
    try {
      const res = await updateCategoryMarginAndRecalc(cat.id, val);
      if (res.success) {
        toast.success(res.message || "Category margin updated!");
        await load();
      } else {
        toast.error(res.error || "Update failed");
      }
    } finally {
      setSavingCatId(null);
    }
  };

  const handleResolveReview = async (productId: string, approve: boolean) => {
    const res = await resolvePendingReviewProduct(productId, approve);
    if (res.success) {
      toast.success(approve ? "Product approved & live" : "Product rejected");
      await load();
    } else {
      toast.error(res.error || "Action failed");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-[#052a51]" />
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-black text-[#052a51]">Auto-Pricing & Margin Control</h1>
        <p className="text-sm text-slate-500 mt-1">
          Category margin configuration (hard floor {MIN_MARGIN_PCT}%), pricing review queue, and immutable audit logs.
        </p>
      </div>

      {/* Flagged Vendors */}
      {flaggedVendors.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2">
          <div className="flex items-center gap-2 font-bold text-amber-900">
            <AlertTriangle className="h-5 w-5" />
            <span>Vendors Flagged for Frequent Rate Changes (5+ in 24h)</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {flaggedVendors.map((v) => (
              <div key={v.id} className="rounded-xl bg-white p-3 border border-amber-200 text-xs">
                <div className="font-bold text-slate-900">{v.businessName}</div>
                <div className="text-amber-800">{v.pricingFlagReason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Margin Config */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Percent className="h-5 w-5 text-[#052a51]" />
          <h2 className="text-lg font-bold text-slate-900">Category-Wise Platform Margin</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Live Products</th>
                <th className="py-2 pr-4">Margin % (Min {MIN_MARGIN_PCT}%)</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat.id} className="border-b border-slate-100">
                  <td className="py-3 pr-4 font-semibold text-slate-900">{cat.name}</td>
                  <td className="py-3 pr-4 text-slate-600">{cat.liveProductCount}</td>
                  <td className="py-3 pr-4">
                    <input
                      type="number"
                      min={MIN_MARGIN_PCT}
                      max={90}
                      step="0.5"
                      value={editingMargins[cat.id] ?? String(cat.marginPct)}
                      onChange={(e) =>
                        setEditingMargins((prev) => ({ ...prev, [cat.id]: e.target.value }))
                      }
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono font-bold"
                    />
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      disabled={savingCatId === cat.id}
                      onClick={() => handleSaveCategoryMargin(cat)}
                      className="rounded-lg bg-[#052a51] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0a3d73] disabled:opacity-50"
                    >
                      {savingCatId === cat.id ? "Updating..." : "Save & Recalculate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Review Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Pricing Review Queue ({reviewQueue.length})
        </h2>
        {reviewQueue.length === 0 ? (
          <p className="text-sm text-slate-500">No products pending pricing review.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 pr-4">Vendor</th>
                  <th className="py-2 pr-4">Vendor Rate</th>
                  <th className="py-2 pr-4">Selling Price</th>
                  <th className="py-2 pr-4">MRP / Discount</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reviewQueue.map((p) => {
                  const disc = p.mrp && p.sellingPrice ? getDiscountPercent(p.mrp, p.sellingPrice) : 0;
                  return (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-3 pr-4 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-3 pr-4 text-slate-600">{p.vendor?.businessName || "-"}</td>
                      <td className="py-3 pr-4 font-mono">₹{p.vendorRate ?? "-"}</td>
                      <td className="py-3 pr-4 font-mono font-bold">₹{p.sellingPrice ?? "-"}</td>
                      <td className="py-3 pr-4 font-mono">
                        ₹{p.mrp ?? "-"} ({disc}% OFF)
                      </td>
                      <td className="py-3 pr-4 text-xs text-amber-800">{p.reviewReason || "Pending"}</td>
                      <td className="py-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResolveReview(p.id, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveReview(p.id, false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Price Audit Logs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#052a51]" />
          <h2 className="text-lg font-bold text-slate-900">Price Audit Logs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Vendor Rate</th>
                <th className="py-2 pr-3">Selling Price</th>
                <th className="py-2 pr-3">MRP</th>
                <th className="py-2">Reason</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((l) => (
                <tr key={l.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 text-slate-500">
                    {new Date(l.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">
                    {l.product?.name || l.productId}
                  </td>
                  <td className="py-2 pr-3 uppercase text-slate-600">{l.changedByRole}</td>
                  <td className="py-2 pr-3 font-mono">
                    {l.oldVendorRate ?? "-"} → {l.newVendorRate ?? "-"}
                  </td>
                  <td className="py-2 pr-3 font-mono font-bold">
                    {l.oldSellingPrice ?? "-"} → {l.newSellingPrice ?? "-"}
                  </td>
                  <td className="py-2 pr-3 font-mono">
                    {l.oldMrp ?? "-"} → {l.newMrp ?? "-"}
                  </td>
                  <td className="py-2 text-slate-600">{l.reason || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
