"use client";

import { Layers, TrendingDown } from "lucide-react";
import type { TierPrice } from "@/lib/data/products";
import { nextTierFor, pluralUnit, unitPriceForQty } from "@/lib/tier-pricing";
import { formatPrice } from "@/lib/formatters";

const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Product page: the "Buy more, save more" table for the selected variant. */
export function TierPriceTable({
  basePrice,
  tierPrices,
  quantity,
  unitLabel,
  onPickQuantity,
}: {
  basePrice: number;
  tierPrices?: TierPrice[] | null;
  quantity: number;
  unitLabel: string;
  onPickQuantity?: (qty: number) => void;
}) {
  if (!tierPrices || tierPrices.length === 0 || !(basePrice > 0)) return null;
  const current = unitPriceForQty(basePrice, tierPrices, quantity);
  const rows = [
    { minQuantity: 1, unitPrice: basePrice },
    ...tierPrices.map((t) => ({ minQuantity: t.minQuantity, unitPrice: t.unitPrice })),
  ];

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2" data-testid="tier-price-table">
      <p className="text-xs font-black text-emerald-800 flex items-center gap-1.5 uppercase tracking-wide">
        <Layers size={14} /> Buy more, save more
      </p>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(rows.length, 4)}, minmax(0, 1fr))` }}>
        {rows.map((r) => {
          const off = basePrice > 0 ? Math.round(((basePrice - r.unitPrice) / basePrice) * 100) : 0;
          const active = r.unitPrice === current && quantity >= r.minQuantity;
          return (
            <button
              key={r.minQuantity}
              type="button"
              onClick={() => onPickQuantity?.(r.minQuantity)}
              className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                active
                  ? "border-emerald-500 bg-white ring-1 ring-emerald-500"
                  : "border-gray-200 bg-white hover:border-emerald-300"
              }`}
            >
              <span className="block text-[10px] font-bold text-gray-500">
                {fmtQty(r.minQuantity)}+ {pluralUnit(unitLabel, r.minQuantity)}
              </span>
              <span className="block text-sm font-black text-[#052a51]">{formatPrice(r.unitPrice)}</span>
              <span className="block text-[10px] font-bold text-emerald-700 h-3.5">
                {off > 0 ? `${off}% off` : "Base price"}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-gray-500">Price per {unitLabel}. The lower rate applies automatically in your cart.</p>
    </div>
  );
}

/** Cart line: "You saved X" and/or "Add N more to get ₹Y each". */
export function TierCartNudge({
  basePrice,
  tierPrices,
  quantity,
  unitLabel,
}: {
  basePrice: number;
  tierPrices?: TierPrice[] | null;
  quantity: number;
  unitLabel: string;
}) {
  if (!tierPrices || tierPrices.length === 0) return null;
  const unit = unitPriceForQty(basePrice, tierPrices, quantity);
  const saved = Math.round((basePrice - unit) * quantity);
  const next = nextTierFor(basePrice, tierPrices, quantity);
  if (saved <= 0 && !next) return null;
  return (
    <div className="mt-1 space-y-0.5">
      {saved > 0 && (
        <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
          <TrendingDown size={11} /> Bulk price {formatPrice(unit)}/{unitLabel} · you save {formatPrice(saved)}
        </p>
      )}
      {next && (
        <p className="text-[10px] font-semibold text-[#F26522]">
          Add {fmtQty(next.minQuantity - quantity)} more to get {formatPrice(next.unitPrice)}/{unitLabel}
        </p>
      )}
    </div>
  );
}
