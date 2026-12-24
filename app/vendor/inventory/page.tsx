"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { getVendorProducts, updateVendorStock } from "@/lib/actions/vendor";
import type { Product, ProductVariant } from "@/lib/data/products";
import { optionName } from "@/components/vendor/parts";

const limit = (v: ProductVariant) => Number(v.lowStockAlert ?? 10);
const tone = (v: ProductVariant, left: number) => (left <= 0 ? "out" : left <= limit(v) ? "low" : "");

export default function VendorInventoryPage() {
  const { vendor } = useEffectiveVendor();
  const [items, setItems] = useState<Product[] | null>(null);
  const [find, setFind] = useState("");
  const [show, setShow] = useState("all");
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState("");

  const load = useCallback(async () => {
    if (vendor?.id) setItems(await getVendorProducts(vendor.id).catch(() => []));
  }, [vendor?.id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load();
    if (new URLSearchParams(window.location.search).get("show") === "low") setShow("low");
  }, [load]);

  const changed = (p: Product) => p.variants.filter((v) => typed[v.id] !== undefined && typed[v.id] !== String(v.stockBoxes));
  const save = async (p: Product) => {
    const rows = changed(p);
    if (rows.some((v) => !/^\d+$/.test(typed[v.id].trim()))) return void toast.error("Type a whole number, 0 or more");
    setSaving(p.id);
    const r = await updateVendorStock(vendor!.id!, p.id, Object.fromEntries(rows.map((v) => [v.id, Number(typed[v.id])])));
    setSaving("");
    if (!r.success) return void toast.error(r.error);
    toast.success("Stock saved");
    setTyped((t) => Object.fromEntries(Object.entries(t).filter(([id]) => !rows.some((v) => v.id === id))));
    load();
  };

  const q = find.trim().toLowerCase();
  const list = (items || []).filter((p) => {
    if (q && !`${p.name} ${p.variants.map((v) => v.sku || "").join(" ")}`.toLowerCase().includes(q)) return false;
    const live = p.variants.filter((v) => v.active !== false);
    if (show === "low") return live.some((v) => v.stockBoxes > 0 && v.stockBoxes <= limit(v));
    if (show === "out") return live.some((v) => v.stockBoxes <= 0);
    return true;
  });

  const field = (p: Product, v: ProductVariant) => {
    const value = typed[v.id] ?? String(v.stockBoxes);
    return <input className={`v-stock ${tone(v, Number(value))}`} inputMode="numeric" value={value} aria-label={`Stock of ${p.name}, ${optionName(v)}`} onFocus={(e) => e.target.select()} onChange={(e) => setTyped((t) => ({ ...t, [v.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && changed(p).length > 0 && save(p)} />;
  };

  return (
    <div className="v-gap">
      <div className="v-top"><h1>Stock</h1></div>
      <div className="v-row justify-between">
        <div className="v-chips">
          {[["all", "All"], ["low", "Low"], ["out", "Out of stock"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>
          ))}
        </div>
        <label className="v-find"><Search size={18} /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by name or SKU" aria-label="Search by name or SKU" /></label>
      </div>
      <section className="v-card">
        {!items ? <p className="v-empty">Loading</p> : list.length === 0 ? <div className="v-empty"><b>Nothing here</b>{show === "all" ? "Your items will show here." : "All good."}</div> : list.map((p) => {
          const many = p.variants.length > 1;
          const saveButton = changed(p).length > 0 && <button type="button" className="v-btn main small" disabled={saving === p.id} onClick={() => save(p)}>{saving === p.id ? "Saving" : "Save"}</button>;
          return (
            <div key={p.id} className="border-t border-[#e3e9f2] first:border-0 pb-1">
              <div className="v-item !border-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="v-pic" src={p.images[0] || "/placeholders/product.svg"} alt="" />
                <div className="v-name"><b>{p.name}</b><span>{many ? `${p.variants.length} options` : `in ${p.unitOfSale || "piece"}`}</span></div>
                {saveButton}
                {!many && p.variants[0] && field(p, p.variants[0])}
              </div>
              {many && p.variants.map((v) => (
                <div key={v.id} className="v-sub">
                  <span>{v.colorHex && <i className="v-dot" style={{ background: v.colorHex }} />}{optionName(v)}{v.active === false && <span className="text-[#5b6b82]"> · off</span>}</span>
                  {field(p, v)}
                </div>
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );
}
