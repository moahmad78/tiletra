"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { getVendorCommissionProducts, updateVendorCommission } from "@/lib/actions/admin-vendor";
import { calcSellingPrice, MIN_MARGIN_PCT } from "@/lib/pricing";

type Mode = "all" | "selected" | "new";

interface Row {
  id: string;
  name: string;
  status: string;
  vendorRate: number | null;
  sellingPrice: number | null;
  mrp: number | null;
  ownCommissionPct: number | null;
  effectivePct: number;
}

interface Props {
  open: boolean;
  vendorId: string;
  vendorName?: string;
  newRate: number;
  onClose: () => void;
  onDone: () => void;
}

const MODES: { id: Mode; title: string; hint: string }[] = [
  {
    id: "all",
    title: "All products (old and new)",
    hint: "Every product of this vendor uses the new % and live prices are recalculated now.",
  },
  {
    id: "selected",
    title: "Only the products I choose",
    hint: "Only the ticked products get the new %. The vendor's % and other products stay as they are.",
  },
  {
    id: "new",
    title: "Only new products",
    hint: "Products added from now on use the new %. Existing products keep their current price.",
  },
];

/** Asks where a vendor's new commission % should apply, then saves it. */
export default function CommissionApplyModal({ open, vendorId, vendorName, newRate, onClose, onDone }: Props) {
  const [mode, setMode] = useState<Mode>("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode("all");
    setPicked(new Set());
    setSearch("");
    setRows(null);
    getVendorCommissionProducts(vendorId).then((res: any) => setRows(res?.products || []));
  }, [open, vendorId]);

  const appliedPct = newRate > 0 ? Math.max(newRate, MIN_MARGIN_PCT) : MIN_MARGIN_PCT;
  const visible = useMemo(
    () => (rows || []).filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase())),
    [rows, search]
  );

  if (!open) return null;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleSave = async () => {
    if (mode === "selected" && picked.size === 0) {
      toast.error("Tick at least one product");
      return;
    }
    setSaving(true);
    const res: any = await updateVendorCommission(vendorId, newRate, mode, mode === "selected" ? Array.from(picked) : undefined);
    setSaving(false);
    if (res?.success) {
      toast.success(res.message || "Commission updated");
      onDone();
      onClose();
    } else {
      toast.error(res?.error || "Failed to update commission");
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-3xl bg-white shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-gray-100">
          <h3 className="text-sm font-black text-[#052a51] uppercase tracking-wider">
            Apply {newRate ? `${newRate}%` : "default"} commission{vendorName ? ` — ${vendorName}` : ""}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Customer price = vendor rate ÷ (1 − commission %). Where should the new % apply?
          </p>
        </div>

        <div className="p-5 space-y-2 overflow-y-auto">
          {MODES.map((m) => (
            <label
              key={m.id}
              className={`flex gap-3 rounded-2xl border p-3 cursor-pointer ${
                mode === m.id ? "border-[#F26522] bg-orange-50/50" : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <input
                type="radio"
                name="commission-mode"
                className="mt-1 accent-[#F26522]"
                checked={mode === m.id}
                onChange={() => setMode(m.id)}
              />
              <span>
                <span className="block text-sm font-bold text-gray-900">{m.title}</span>
                <span className="block text-xs text-gray-500">{m.hint}</span>
              </span>
            </label>
          ))}

          {mode === "selected" && (
            <div className="mt-3 rounded-2xl border border-gray-200">
              <div className="flex items-center gap-2 p-3 border-b border-gray-100">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search products..."
                  className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs focus:outline-none focus:border-[#F26522]"
                />
                <button
                  type="button"
                  className="text-xs font-bold text-[#052a51] underline"
                  onClick={() => setPicked(new Set(visible.map((r) => r.id)))}
                >
                  Select all
                </button>
                <button type="button" className="text-xs font-bold text-gray-500 underline" onClick={() => setPicked(new Set())}>
                  Clear
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                {rows === null ? (
                  <p className="p-4 text-xs text-gray-500">Loading products...</p>
                ) : visible.length === 0 ? (
                  <p className="p-4 text-xs text-gray-500">No products found.</p>
                ) : (
                  visible.map((r) => {
                    const newPrice = r.vendorRate ? calcSellingPrice(r.vendorRate, appliedPct) : null;
                    return (
                      <label key={r.id} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-gray-50">
                        <input
                          type="checkbox"
                          className="accent-[#F26522]"
                          checked={picked.has(r.id)}
                          onChange={() => toggle(r.id)}
                        />
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-xs font-bold text-gray-900">{r.name}</span>
                          <span className="block text-[11px] text-gray-500">
                            Now {r.effectivePct}%{r.ownCommissionPct !== null ? " (own)" : ""}
                            {r.sellingPrice ? ` · ₹${r.sellingPrice.toLocaleString("en-IN")}` : ""}
                            {r.status !== "active" ? ` · ${r.status}` : ""}
                          </span>
                        </span>
                        {newPrice !== null && (
                          <span className="text-[11px] font-bold text-[#F26522] whitespace-nowrap">
                            → ₹{newPrice.toLocaleString("en-IN")}
                            {r.mrp && newPrice > r.mrp ? " (above MRP)" : ""}
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
              <p className="px-3 py-2 text-[11px] text-gray-500 border-t border-gray-100">{picked.size} selected</p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-[#052a51] hover:bg-[#073b70] text-white text-xs font-bold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Apply commission"}
          </button>
        </div>
      </div>
    </div>
  );
}
