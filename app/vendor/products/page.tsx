"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pause, Pencil, Play, Plus, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { deleteVendorProduct, getVendorProducts, toggleVendorProductStatus } from "@/lib/actions/vendor";
import type { Product } from "@/lib/data/products";
import AdminActivitySection from "@/components/vendor/AdminActivitySection";
import QuickEdit from "@/components/vendor/QuickEdit";
import { fromPrice, itemState } from "@/components/vendor/parts";

const SHOW = [
  { id: "all", label: "All", has: () => true },
  { id: "active", label: "On sale", has: (p: Product) => itemState(p).label === "On sale" },
  { id: "pending", label: "Being checked", has: (p: Product) => p.approvalStatus === "pending" },
  { id: "paused", label: "Paused", has: (p: Product) => p.status === "paused" },
  { id: "rejected", label: "Needs a fix", has: (p: Product) => p.approvalStatus === "rejected" },
];

export default function VendorProductsPage() {
  const { vendor } = useEffectiveVendor();
  const [items, setItems] = useState<Product[] | null>(null);
  const [find, setFind] = useState("");
  const [show, setShow] = useState("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [removing, setRemoving] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!vendor?.id) return;
    setItems(await getVendorProducts(vendor.id).catch(() => []));
  }, [vendor?.id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load();
    const asked = new URLSearchParams(window.location.search).get("show");
    if (asked && SHOW.some((x) => x.id === asked)) setShow(asked);
  }, [load]);

  const pause = async (p: Product) => {
    const next = (p.status || "active") === "active" ? "paused" : "active";
    const r = await toggleVendorProductStatus(vendor!.id!, p.id, next);
    if (!r.success) return void toast.error(r.error || "Could not change this item");
    toast.success(next === "paused" ? "Paused. Customers cannot see it now." : "On sale again");
    setItems((all) => all && all.map((x) => (x.id === p.id ? { ...x, status: next } : x)));
  };
  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    const r = await deleteVendorProduct(vendor!.id!, removing.id);
    setBusy(false);
    if (!r.success) return void toast.error(r.error || "Could not delete this item");
    toast.success("Deleted");
    setItems((all) => all && all.filter((x) => x.id !== removing.id));
    setRemoving(null);
  };

  const q = find.trim().toLowerCase();
  const list = (items || []).filter((p) => SHOW.find((x) => x.id === show)!.has(p) && (!q || `${p.name} ${p.categoryName} ${p.material || ""}`.toLowerCase().includes(q)));

  return (
    <div className="v-gap">
      <div className="v-top">
        <h1>Items</h1>
        <div className="v-row">
          <Link href="/vendor/products/bulk" className="v-btn"><Upload size={17} /> Upload a sheet</Link>
          <Link href="/vendor/products/new" className="v-btn main"><Plus size={18} /> Add item</Link>
        </div>
      </div>
      <div className="v-row justify-between">
        <div className="v-chips">
          {SHOW.map((x) => (
            <button key={x.id} type="button" aria-pressed={show === x.id} onClick={() => setShow(x.id)}>
              {x.label}{x.id !== "all" && items && items.some(x.has) ? ` ${items.filter(x.has).length}` : ""}
            </button>
          ))}
        </div>
        <label className="v-find"><Search size={18} /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search your items" aria-label="Search your items" /></label>
      </div>
      <section className="v-card">
        {!items ? <p className="v-empty">Loading</p> : list.length === 0 ? (
          <div className="v-empty"><b>No items here</b>{items.length === 0 ? <>Add your first item to start selling.<br /><Link href="/vendor/products/new" className="v-btn main">Add item</Link></> : "Try another search or tab."}</div>
        ) : list.map((p) => {
          const state = itemState(p);
          return (
            <article key={p.id} className="v-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="v-pic" src={p.images[0] || "/placeholders/product.svg"} alt="" />
              <div className="v-name">
                <b>{p.name}</b>
                <span>{p.categoryName}{p.variants.length > 1 ? ` · ${p.variants.length} options` : ""}{p.createdByAdminId || p.createdByCpoId ? " · Added by IntriHub" : ""}</span>
                {p.approvalStatus === "rejected" && p.rejectionReason && <span className="why">{p.rejectionReason}</span>}
              </div>
              <div className="v-price">{fromPrice(p)}<small>per {p.unitOfSale || "piece"}</small></div>
              <div className="v-state"><span className={`v-pill ${state.tone}`}>{state.label}</span></div>
              <div className="v-row">
                <button type="button" className="v-btn small" onClick={() => setEditing(p)}><Pencil size={15} /> Edit</button>
                {p.approvalStatus === "approved" && (
                  <button type="button" className="v-btn small" onClick={() => pause(p)}>{p.status === "paused" ? <><Play size={15} /> Resume</> : <><Pause size={15} /> Pause</>}</button>
                )}
                {state.label === "On sale" && <a className="vp-icon" href={`/product/${p.slug}`} target="_blank" rel="noopener" aria-label={`See ${p.name} in the shop`} title="See in the shop"><ExternalLink size={18} /></a>}
                <button type="button" className="vp-icon red" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => setRemoving(p)}><Trash2 size={18} /></button>
              </div>
            </article>
          );
        })}
      </section>
      {vendor?.id && <AdminActivitySection vendorId={vendor.id} />}
      {editing && vendor?.id && <QuickEdit key={editing.id} vendorId={vendor.id} product={editing} onClose={() => setEditing(null)} onSaved={() => { load(); setEditing(null); }} />}
      {removing && (
        <div className="v-sheet" role="alertdialog" aria-modal="true" aria-label="Delete item">
          <div>
            <h2>Delete this item?</h2>
            <p>{removing.name}</p>
            <div className="v-row justify-end mt-5">
              <button type="button" className="v-btn" onClick={() => setRemoving(null)}>Keep it</button>
              <button type="button" className="v-btn red" disabled={busy} onClick={remove}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
