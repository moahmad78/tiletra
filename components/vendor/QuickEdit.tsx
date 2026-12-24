"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { Product } from "@/lib/data/products";
import { quickUpdateProductRatesAndStock } from "@/lib/actions/products";
import { getVendorPricingMargin, updateVendorStock } from "@/lib/actions/vendor";
import { calcSellingPrice, shownUnitPrice } from "@/lib/pricing";
import { optionName, rupees } from "@/components/vendor/parts";

type Row = { id: string; name: string; hex?: string | null; price: number; rate: string; mrp: string; stock: string };

/** Rate, MRP and stock of every option in one box. Everything else is on the full edit page. */
export default function QuickEdit({ vendorId, product, editHref, rateLabel = "Your rate", onClose, onSaved }: { vendorId: string; product: Product; editHref?: string; rateLabel?: string; onClose: () => void; onSaved: () => void }) {
  const first = (): Row[] =>
    product.variants.map((v) => ({
      id: v.id,
      name: optionName(v),
      hex: v.colorHex,
      price: shownUnitPrice(v, product),
      rate: String((v as any).costPrice ?? (product as any).costPrice ?? ""),
      mrp: String(v.mrp ?? product.mrp ?? ""),
      stock: String(v.stockBoxes),
    }));
  const [was] = useState<Row[]>(first);
  const [rows, setRows] = useState<Row[]>(was);
  const [margin, setMargin] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    getVendorPricingMargin(vendorId, null, product.id).then(setMargin).catch(() => {});
  }, [vendorId, product.id]);

  const set = (id: string, part: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const priceOf = (r: Row, i: number) => (r.rate === was[i].rate ? r.price : margin === null ? 0 : calcSellingPrice(Number(r.rate), margin));
  const pricesChanged = rows.some((r, i) => r.rate !== was[i].rate || r.mrp !== was[i].mrp);
  const stockChanged = rows.some((r, i) => r.stock !== was[i].stock);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricesChanged && !stockChanged) return onClose();
    for (const [i, r] of rows.entries()) {
      const label = rows.length > 1 ? `${r.name}: ` : "";
      if (!/^\d+$/.test(r.stock.trim())) return void toast.error(`${label}stock must be a whole number, 0 or more`);
      if (pricesChanged && !(Number(r.rate) > 0)) return void toast.error(`${label}type your rate`);
      if (pricesChanged && Number(r.mrp) > 0 && priceOf(r, i) > Number(r.mrp)) return void toast.error(`${label}the customer price ${rupees(priceOf(r, i))} is above the MRP`);
    }
    setSaving(true);
    const main = Math.max(0, product.variants.findIndex((v) => (v as any).isDefault));
    const r: { success: boolean; error?: string } = await (pricesChanged
      ? quickUpdateProductRatesAndStock({
          productId: product.id,
          mrp: Number(rows[main].mrp) || undefined,
          buyRate: Number(rows[main].rate),
          stock: rows.reduce((n, x) => n + Number(x.stock), 0),
          variants: rows.map((x) => ({ id: x.id, mrp: Number(x.mrp) || undefined, buyRate: Number(x.rate), stock: Number(x.stock) })),
        })
      : updateVendorStock(vendorId, product.id, Object.fromEntries(rows.map((x) => [x.id, Number(x.stock)])))
    ).catch(() => ({ success: false }));
    setSaving(false);
    if (!r.success) return void toast.error(r.error || "Could not save. Please try again.");
    toast.success("Saved");
    onSaved();
  };

  return (
    <div className="v-sheet" role="dialog" aria-modal="true" aria-label={`Edit ${product.name}`}>
      <form onSubmit={save} className="v-quick">
        <h2>{product.name}</h2>
        <div className="v-quick-rows">
          {rows.map((r, i) => (
            <fieldset key={r.id}>
              {rows.length > 1 && <legend>{r.hex && <i className="v-dot" style={{ background: r.hex }} />}{r.name}</legend>}
              <label className="v-field">{rateLabel}<input inputMode="decimal" type="number" min="0" step="any" value={r.rate} onChange={(e) => set(r.id, { rate: e.target.value })} /></label>
              <label className="v-field">MRP<input inputMode="decimal" type="number" min="0" step="any" value={r.mrp} onChange={(e) => set(r.id, { mrp: e.target.value })} /></label>
              <label className="v-field">Stock<input inputMode="numeric" value={r.stock} onChange={(e) => set(r.id, { stock: e.target.value })} /></label>
              <p>Customer pays<b>{priceOf(r, i) > 0 ? rupees(priceOf(r, i)) : "–"}</b></p>
            </fieldset>
          ))}
        </div>
        <div className="v-row justify-between mt-5">
          <Link href={editHref || `/vendor/products/${product.id}/edit`} className="v-link">Edit photos, options and details</Link>
          <div className="v-row">
            <button type="button" className="v-btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="v-btn main" disabled={saving}>{saving ? "Saving" : "Save"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
