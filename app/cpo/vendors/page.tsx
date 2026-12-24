"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { createCpoVendor, getCpoVendors } from "@/lib/actions/cpo";
import { VENDOR_CATEGORIES } from "@/lib/vendor-categories";
import { fmtPhone } from "@/components/helpdesk/kit";
import { vendorPill } from "@/components/cpo/parts";

const SHOW = [["all", "All"], ["approved", "Open"], ["pending", "New"], ["suspended", "On hold"], ["rejected", "Rejected"]];
const EMPTY = { businessName: "", ownerName: "", contactPhone: "", contactEmail: "", category: "", businessAddress: "", gstNumber: "", commissionRate: "15" };

function AddVendor({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY, value: string) => setF((o) => ({ ...o, [k]: value }));
  const put = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(k, e.target.value);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^[6-9]\d{9}$/.test(f.contactPhone)) return void toast.error("Write the 10-digit mobile number");
    const rate = Number(f.commissionRate);
    if (!(rate >= 0 && rate <= 50) || f.commissionRate === "") return void toast.error("Commission must be 0 to 50");
    setBusy(true);
    const r: any = await createCpoVendor({ ...f, commissionRate: rate }).catch(() => null);
    setBusy(false);
    if (!r?.success) return void toast.error(r?.error || "Could not add this vendor. Please try again.");
    toast.success(r.whatsappSent ? "Vendor added. Told on WhatsApp." : "Vendor added");
    router.push(`/cpo/vendors/${r.vendor.id}`);
  };
  return (
    <div className="v-sheet" role="dialog" aria-modal="true" aria-label="Add vendor">
      <form onSubmit={save} className="v-quick !max-w-[720px]">
        <h2>Add vendor</h2>
        <div className="v-form !grid-cols-2 max-md:!grid-cols-1">
          <label className="v-field">Shop name<input required minLength={2} maxLength={120} value={f.businessName} onChange={put("businessName")} /></label>
          <label className="v-field">Owner name<input required maxLength={100} value={f.ownerName} onChange={put("ownerName")} /></label>
          <label className="v-field">WhatsApp number<input required inputMode="numeric" value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value.replace(/\D/g, "").slice(-10))} placeholder="Enter mobile number" /></label>
          <label className="v-field">Email<input required type="email" value={f.contactEmail} onChange={put("contactEmail")} placeholder="Enter email" /></label>
          <label className="v-field">What do they sell?
            <select required value={f.category} onChange={put("category")}><option value="" disabled>Choose</option>{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="v-field">Commission %<input inputMode="decimal" value={f.commissionRate} onChange={(e) => set("commissionRate", e.target.value.replace(/[^\d.]/g, ""))} /></label>
          <label className="v-field wide">Shop address with pincode<textarea rows={2} value={f.businessAddress} onChange={put("businessAddress")} /></label>
          <label className="v-field">GST number (optional)<input maxLength={15} value={f.gstNumber} onChange={(e) => set("gstNumber", e.target.value.toUpperCase())} /></label>
        </div>
        <p className="mt-4 !font-normal text-[#5b6b82]">The vendor logs in with this number or email, and can sell at once. KYC can be done after.</p>
        <div className="v-row justify-end mt-5">
          <button type="button" className="v-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="v-btn main" disabled={busy}>{busy ? "Adding" : "Add vendor"}</button>
        </div>
      </form>
    </div>
  );
}

function Vendors() {
  const asked = useSearchParams();
  const [show, setShow] = useState(asked.get("show") || "all");
  const [find, setFind] = useState("");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof getCpoVendors>> | null>(null);
  const [adding, setAdding] = useState(asked.get("add") === "1");
  const run = useRef(0);

  const load = useCallback(async () => {
    const mine = ++run.current;
    const r = await getCpoVendors({ search: find, status: show }).catch(() => []);
    if (mine === run.current) setRows(r);
  }, [find, show]);
  useEffect(() => {
    const t = setTimeout(load, find ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, find]);

  return (
    <div className="v-gap">
      <div className="v-top">
        <h1>Vendors</h1>
        <button type="button" className="v-btn main" onClick={() => setAdding(true)}><Plus size={18} /> Add vendor</button>
      </div>
      <div className="v-row justify-between">
        <div className="v-chips">{SHOW.map(([id, label]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => { setRows(null); setShow(id); }}>{label}</button>)}</div>
        <label className="v-find"><Search size={18} /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Shop, owner, mobile or GST" aria-label="Search vendors" /></label>
      </div>
      <section className="v-card">
        {!rows ? <p className="v-empty">Loading</p> : rows.length === 0 ? <div className="v-empty"><b>No vendors here</b>Try another search or tab.</div> : rows.map((v) => {
          const pill = vendorPill(v);
          return (
            <Link key={v.id} href={`/cpo/vendors/${v.id}`} className="v-item hover:bg-[#f7f9fc]">
              <div className="v-name">
                <b>{v.businessName}</b>
                <span>{[v.owner.name, v.category, fmtPhone(v.contactPhone)].filter(Boolean).join(" · ")}</span>
                {v.status === "approved" && (v.latitude == null || v.longitude == null) && <span className="why">Shop is not on the map</span>}
              </div>
              <div className="v-price">{v._count.products} {v._count.products === 1 ? "item" : "items"}<small>{v.commissionRate}% commission</small></div>
              <div className="v-price">{v.autoAcceptOrders ? "Auto orders" : "Manual orders"}<small>{v.autoPublishEnabled ? "Items go live at once" : "Items are checked first"}</small></div>
              <div className="v-state"><span className={`v-pill ${pill.tone}`}>{pill.label}</span></div>
              <ChevronRight size={20} className="text-[#5b6b82] max-md:hidden" />
            </Link>
          );
        })}
      </section>
      {adding && <AddVendor onClose={() => setAdding(false)} />}
    </div>
  );
}

export default function CpoVendorsPage() {
  return <Suspense><Vendors /></Suspense>;
}
