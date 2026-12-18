"use client";

import { useState } from "react";
import { Layers, Plus, Trash2 } from "lucide-react";
import { calcSellingPrice } from "@/lib/pricing";
import { MAX_TIER_DISCOUNT_PCT, pluralUnit, validateTierInput } from "@/lib/tier-pricing";

export type EditableTier = { minQuantity: number; price: number; variantId?: string | null };

/**
 * Vendor/admin editor for product-level quantity tiers.
 * Rates are entered as the VENDOR rate per unit; the customer price shown is a preview
 * at the default margin (checkout uses the category margin).
 */
export default function PriceTierEditor({
  tiers,
  onChange,
  baseVendorRate,
  unitLabel = "unit",
}: {
  tiers: EditableTier[];
  onChange: (tiers: EditableTier[]) => void;
  baseVendorRate: number | null;
  unitLabel?: string;
}) {
  const [qty, setQty] = useState("");
  const [rate, setRate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const productTiers = tiers.filter((t) => !t.variantId).sort((a, b) => a.minQuantity - b.minQuantity);
  const variantTiers = tiers.filter((t) => t.variantId);
  const base = Number(baseVendorRate || 0);

  const add = () => {
    const next = [...productTiers, { minQuantity: Number(qty), price: Number(rate) }];
    if (!(base > 0)) {
      setError("Enter your base rate first, then add quantity tiers.");
      return;
    }
    const err = validateTierInput(next, base);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setQty("");
    setRate("");
    onChange([...next.sort((a, b) => a.minQuantity - b.minQuantity), ...variantTiers]);
  };

  const remove = (minQuantity: number) => {
    setError(null);
    onChange([...productTiers.filter((t) => t.minQuantity !== minQuantity), ...variantTiers]);
  };

  // Tiers can go stale if the base rate is changed after they were added.
  const staleError = base > 0 && productTiers.length > 0 ? validateTierInput(productTiers, base) : null;

  return (
    <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3" data-testid="price-tier-editor">
      <div>
        <p className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
          <Layers size={14} /> Quantity pricing (optional)
        </p>
        <p className="text-[11px] text-gray-600 mt-0.5">
          Give a lower rate for bigger orders, e.g. 10+ {pluralUnit(unitLabel, 10)} at a lower rate. Enter <strong>your rate</strong> per {unitLabel};
          the customer price updates automatically. Applies to all variants by the same %.
        </p>
      </div>

      {productTiers.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="text-left px-3 py-2 font-bold">Min qty</th>
                <th className="text-left px-3 py-2 font-bold">Your rate</th>
                <th className="text-left px-3 py-2 font-bold">Customer price*</th>
                <th className="text-left px-3 py-2 font-bold">Off</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {productTiers.map((t) => {
                const off = base > 0 ? Math.round(((base - t.price) / base) * 100) : 0;
                return (
                  <tr key={t.minQuantity} className="border-t border-gray-100">
                    <td className="px-3 py-2 font-bold">{t.minQuantity}+ {pluralUnit(unitLabel, t.minQuantity)}</td>
                    <td className="px-3 py-2 font-mono">₹{t.price}</td>
                    <td className="px-3 py-2 font-mono font-bold text-[#052a51]">₹{calcSellingPrice(t.price)}</td>
                    <td className="px-3 py-2 text-emerald-700 font-bold">{off > 0 ? `${off}%` : "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => remove(t.minQuantity)}
                        className="p-1 text-gray-400 hover:text-red-500"
                        aria-label={`Remove ${t.minQuantity}+ tier`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="text-[11px] font-bold text-gray-700 block">Min quantity</span>
          <input
            type="number"
            inputMode="numeric"
            min={2}
            step={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="e.g. 10"
            className="w-28 px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-[#F26522] bg-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-bold text-gray-700 block">Your rate ₹ / {unitLabel}</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder={base > 0 ? `less than ${base}` : "base rate first"}
            className="w-36 px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-[#F26522] bg-white"
          />
        </label>
        <button
          type="button"
          onClick={add}
          disabled={!qty || !rate}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40 hover:bg-emerald-700"
        >
          <Plus size={13} /> Add tier
        </button>
      </div>

      {(error || staleError) && <p className="text-[11px] font-bold text-red-600">{error || staleError}</p>}
      <p className="text-[10px] text-gray-500">
        *Preview at the standard 10% platform margin. Max {MAX_TIER_DISCOUNT_PCT}% below your base rate.
      </p>
    </div>
  );
}
