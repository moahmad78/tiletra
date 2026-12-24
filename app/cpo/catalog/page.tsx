"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Pause, Pencil, Play, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cpoBulkDeleteProducts, cpoBulkRestoreProducts, cpoBulkUpdateProductStatus, cpoEmptyRecycleBin, getCpoCatalog, getCpoVendors } from "@/lib/actions/cpo";
import { selectCpoVendor } from "@/lib/cpo/auth";
import QuickEdit from "@/components/vendor/QuickEdit";
import { fromPrice, itemState } from "@/components/vendor/parts";

const SHOW = [["all", "All"], ["active", "On sale"], ["pending", "To approve"], ["paused", "Paused"], ["rejected", "Sent back"], ["recycle_bin", "Bin"]];
type Ask = { title: string; text: string; yes: string; run: () => Promise<any> };

function Items() {
  const asked = useSearchParams();
  const [show, setShow] = useState(asked.get("show") || "all");
  const [vendorId, setVendorId] = useState(asked.get("vendorId") || "all");
  const [noPhoto, setNoPhoto] = useState(asked.get("photo") === "missing");
  const [find, setFind] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ products: any[]; totalPages: number; recycleBinCount: number } | null>(null);
  const [vendors, setVendors] = useState<{ id: string; businessName: string }[]>([]);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<any>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const load = useCallback(async () => {
    const mine = ++run.current;
    const r = await getCpoCatalog({ search: find, vendorId, status: show, imageFilter: noPhoto ? "missing" : "all", page, limit: 25 }).catch(() => null);
    if (mine !== run.current) return;
    if (!r) return void toast.error("Could not load the items");
    setData(r);
  }, [find, vendorId, show, noPhoto, page]);
  useEffect(() => {
    const t = setTimeout(load, find ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, find]);
  useEffect(() => { getCpoVendors().then((v) => setVendors(v)).catch(() => {}); }, []);

  const change = (fn: () => void) => { fn(); setPage(1); setMarked(new Set()); setData(null); };
  const act = async (job: () => Promise<any>, done: string) => {
    setBusy(true);
    const r = await job().catch(() => null);
    setBusy(false);
    if (!r?.success) return void toast.error(r?.error || "Could not save. Please try again.");
    toast.success(done);
    setMarked(new Set());
    setAsk(null);
    load();
  };
  // The rates and stock are saved for the item's own shop, and the change is noted there.
  const edit = async (p: any) => {
    const r = await selectCpoVendor({ vendorId: p.vendorId, reason: "Item edit" }).catch(() => null);
    if (!r?.success) return void toast.error(r?.error || "Could not open this item");
    window.dispatchEvent(new Event("cpo:changed"));
    setEditing(p);
  };

  const bin = show === "recycle_bin";
  const list = data?.products || [];
  const ids = [...marked];
  const all = list.length > 0 && list.every((p) => marked.has(p.id));
  const several = ids.length === 1 ? "1 item" : `${ids.length} items`;
  const add = vendorId === "all" ? "/cpo/catalog/new" : `/cpo/catalog/new?vendorId=${vendorId}`;

  return (
    <div className="v-gap">
      <div className="v-top">
        <h1>Items</h1>
        <div className="v-row">
          {bin && list.length > 0 && <button type="button" className="v-btn red" onClick={() => setAsk({ title: "Empty the bin?", text: "Every item in the bin is deleted for good. This cannot be undone.", yes: "Delete all", run: () => cpoEmptyRecycleBin(vendorId) })}>Empty the bin</button>}
          <Link href={add} className="v-btn main"><Plus size={18} /> Add item</Link>
        </div>
      </div>
      <div className="v-row justify-between">
        <div className="v-chips">
          {SHOW.map(([id, label]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => change(() => setShow(id))}>{label}{id === "recycle_bin" && data?.recycleBinCount ? ` ${data.recycleBinCount}` : ""}</button>)}
          <button type="button" aria-pressed={noPhoto} onClick={() => change(() => setNoPhoto(!noPhoto))}>No photo</button>
        </div>
        <div className="v-row flex-1 justify-end">
          <label className="v-find !flex-none"><select aria-label="Vendor" className="bg-transparent outline-0 text-[16px] text-[#0b2447] max-w-[220px]" value={vendorId} onChange={(e) => change(() => setVendorId(e.target.value))}><option value="all">All vendors</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.businessName}</option>)}</select></label>
          <label className="v-find"><Search size={18} /><input value={find} onChange={(e) => { setFind(e.target.value); setPage(1); }} placeholder="Search items" aria-label="Search items" /></label>
        </div>
      </div>
      {ids.length > 0 && (
        <div className="v-note">
          <b className="font-semibold">{several} marked</b>
          <span className="v-row ml-auto">
            {bin ? (
              <>
                <button type="button" className="v-btn small" disabled={busy} onClick={() => act(() => cpoBulkRestoreProducts(ids), "Restored")}>Restore</button>
                <button type="button" className="v-btn small red" onClick={() => setAsk({ title: `Delete ${several} for good?`, text: "This cannot be undone.", yes: "Delete", run: () => cpoBulkDeleteProducts({ productIds: ids, permanent: true }) })}>Delete for good</button>
              </>
            ) : (
              <>
                <button type="button" className="v-btn small" disabled={busy} onClick={() => act(() => cpoBulkUpdateProductStatus(ids, "active"), "On sale")}>Resume</button>
                <button type="button" className="v-btn small" disabled={busy} onClick={() => act(() => cpoBulkUpdateProductStatus(ids, "paused"), "Paused")}>Pause</button>
                <button type="button" className="v-btn small red" disabled={busy} onClick={() => act(() => cpoBulkDeleteProducts({ productIds: ids }), "Moved to the bin")}>Move to bin</button>
              </>
            )}
            <button type="button" className="v-link" onClick={() => setMarked(new Set())}>Clear</button>
          </span>
        </div>
      )}
      <section className="v-card">
        {!data ? <p className="v-empty">Loading</p> : list.length === 0 ? <div className="v-empty"><b>No items here</b>Try another search or tab.</div> : (
          <>
            <label className="v-item v-check !min-h-0 !py-3 text-[#5b6b82]"><input type="checkbox" checked={all} onChange={() => setMarked(all ? new Set() : new Set(list.map((p) => p.id)))} /> Mark all on this page</label>
            {list.map((p) => {
              const state = bin ? { label: "In the bin", tone: "" } : itemState(p);
              return (
                <article key={p.id} className="v-item">
                  <span className="v-check"><input type="checkbox" aria-label={`Mark ${p.name}`} checked={marked.has(p.id)} onChange={() => setMarked((m) => { const n = new Set(m); if (!n.delete(p.id)) n.add(p.id); return n; })} /></span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="v-pic" src={p.images[0] || "/placeholders/product.svg"} alt="" loading="lazy" />
                  <div className="v-name">
                    <b>{p.name}</b>
                    <span>{[p.vendorName || "No vendor", p.categoryName, p.variants.length > 1 && `${p.variants.length} options`].filter(Boolean).join(" · ")}</span>
                    {p.approvalStatus === "rejected" && p.rejectionReason && <span className="why">{p.rejectionReason}</span>}
                  </div>
                  <div className="v-price">{fromPrice(p)}<small>per {p.unitOfSale || "piece"}</small></div>
                  <div className="v-state"><span className={`v-pill ${state.tone}`}>{state.label}</span></div>
                  <div className="v-row">
                    {bin ? <button type="button" className="v-btn small" disabled={busy} onClick={() => act(() => cpoBulkRestoreProducts([p.id]), "Restored")}><RotateCcw size={15} /> Restore</button> : (
                      <>
                        {p.approvalStatus === "pending" ? <Link href="/cpo/approvals" className="v-btn small">Check</Link> : null}
                        {p.vendorId ? <button type="button" className="v-btn small" onClick={() => edit(p)}><Pencil size={15} /> Edit</button> : null}
                        {p.approvalStatus === "approved" && <button type="button" className="v-btn small" disabled={busy} onClick={() => act(() => cpoBulkUpdateProductStatus([p.id], p.status === "paused" ? "active" : "paused"), p.status === "paused" ? "On sale again" : "Paused")}>{p.status === "paused" ? <><Play size={15} /> Resume</> : <><Pause size={15} /> Pause</>}</button>}
                        {state.label === "On sale" && <a className="vp-icon" href={`/product/${p.slug}`} target="_blank" rel="noopener" aria-label={`See ${p.name} in the shop`} title="See in the shop"><ExternalLink size={18} /></a>}
                        <button type="button" className="vp-icon red" aria-label={`Move ${p.name} to the bin`} title="Move to bin" onClick={() => setAsk({ title: "Move to the bin?", text: `${p.name} leaves the shop. You can restore it from the bin.`, yes: "Move to bin", run: () => cpoBulkDeleteProducts({ productIds: [p.id] }) })}><Trash2 size={18} /></button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </>
        )}
      </section>
      {data && data.totalPages > 1 && (
        <div className="v-row justify-center">
          <button type="button" className="v-btn small" disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }}>Back</button>
          <span className="text-[15px] text-[#5b6b82]">Page {page} of {data.totalPages}</span>
          <button type="button" className="v-btn small" disabled={page >= data.totalPages} onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }}>Next</button>
        </div>
      )}
      {editing && <QuickEdit key={editing.id} vendorId={editing.vendorId} product={editing} rateLabel="Vendor rate" editHref={`/cpo/catalog/${editing.id}/edit?vendorId=${editing.vendorId}`} onClose={() => setEditing(null)} onSaved={() => { load(); setEditing(null); }} />}
      {ask && (
        <div className="v-sheet" role="alertdialog" aria-modal="true" aria-label={ask.title}>
          <div>
            <h2>{ask.title}</h2>
            <p>{ask.text}</p>
            <div className="v-row justify-end mt-5">
              <button type="button" className="v-btn" onClick={() => setAsk(null)}>Cancel</button>
              <button type="button" className="v-btn red" disabled={busy} onClick={() => act(ask.run, "Done")}>{ask.yes}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CpoItemsPage() {
  return <Suspense><Items /></Suspense>;
}
