"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink, FileCheck, MapPin, Package, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import { getCpoVendor, setCpoVendorHold, updateCpoVendorSettings } from "@/lib/actions/cpo";
import { VENDOR_CATEGORIES } from "@/lib/vendor-categories";
import { fmtPhone } from "@/components/helpdesk/kit";
import { vendorPill } from "@/components/cpo/parts";
import { rupees } from "@/components/vendor/parts";
import { orderState } from "@/components/vendor/order-state";
import WebMapPickerModal from "@/components/maps/WebMapPickerModal";

type Data = NonNullable<Awaited<ReturnType<typeof getCpoVendor>>>;
type Change = Omit<Parameters<typeof updateCpoVendorSettings>[0], "vendorId">;
const KYC: Record<string, string> = { verified: "Papers are checked.", submitted: "Papers have come. Please check them.", rejected: "Sent back to the vendor.", pending: "Papers have not come yet." };

export default function CpoVendorPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Data | null | undefined>(undefined);
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [map, setMap] = useState(false);
  const [holding, setHolding] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async (fill?: boolean) => {
    const r = await getCpoVendor(id).catch(() => null);
    setD(r);
    if (r && fill) {
      const v = r.vendor;
      setF({ businessName: v.businessName, ownerName: v.owner.name || "", category: v.category || "", businessAddress: v.businessAddress || "", gstNumber: v.gstNumber || "", description: v.description || "", serviceAreaRadiusKm: String(v.serviceAreaRadiusKm), commissionRate: String(v.commissionRate), internalNotes: v.internalNotes || "" });
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load(true);
  }, [load]);

  const save = async (what: string, change: Change, done: string) => {
    if (busy) return;
    setBusy(what);
    const r = await updateCpoVendorSettings({ vendorId: id, ...change }).catch(() => null);
    setBusy("");
    if (!r?.success) toast.error(r?.error || "Could not save. Please try again.");
    else toast.success(done);
    await load();
  };
  const hold = async (on: boolean) => {
    if (busy) return;
    setBusy("hold");
    const r = await setCpoVendorHold(id, on, reason).catch(() => null);
    setBusy("");
    if (!r?.success) return void toast.error(r?.error || "Could not save. Please try again.");
    toast.success(on ? "Shop is on hold" : "Shop is open again");
    setHolding(false);
    setReason("");
    load();
  };

  if (d === undefined) return <p className="v-empty">Loading</p>;
  if (!d) return <div className="v-empty"><b>Vendor not found</b><Link href="/cpo/vendors" className="v-btn">All vendors</Link></div>;
  const v = d.vendor;
  const pill = vendorPill(v);
  const set = (k: string, value: string) => setF((o) => ({ ...o, [k]: value }));
  const put = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(k, e.target.value);
  const isShop = !["pending", "rejected"].includes(v.status);
  const onHold = isShop && v.status !== "approved";
  const place = v.latitude != null && v.longitude != null;
  const switches: [keyof Change, string, string, string, boolean][] = [
    ["autoAcceptOrders", "Accept orders automatically", "New orders are accepted at once.", "The vendor checks stock and accepts each order.", v.autoAcceptOrders],
    ["autoPublishEnabled", "Items go live at once", "New and changed items need no check.", "IntriHub checks each new or changed item first.", v.autoPublishEnabled],
    ["isOnline", "Shop is open now", "The shop is taking orders.", "Closed for now. The vendor can open it too.", v.isOnline],
  ];

  return (
    <div className="v-gap">
      <div className="v-top">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/cpo/vendors" className="vp-icon" aria-label="All vendors"><ArrowLeft size={20} /></Link>
          <div className="min-w-0"><h1 className="break-words">{v.businessName}</h1><p>{[v.owner.name, v.category].filter(Boolean).join(" · ")}</p></div>
          <span className={`v-pill ${pill.tone}`}>{pill.label}</span>
        </div>
        {isShop && (
          <div className="v-row">
            <a className="v-btn" href={`tel:+91${v.contactPhone}`}><Phone size={16} /> Call</a>
            <Link className="v-btn" href={`/cpo/catalog?vendorId=${v.id}`}><Package size={16} /> Items</Link>
            <Link className="v-btn main" href={`/cpo/catalog/new?vendorId=${v.id}`}><Plus size={18} /> Add item</Link>
          </div>
        )}
      </div>

      {!isShop ? (
        <p className="v-note">{v.status === "pending" ? "This vendor is waiting for approval." : `This vendor was rejected. ${v.rejectionReason || ""}`}<Link href={`/cpo/leads?open=v_${v.id}`} className="v-btn main small">Open the form</Link></p>
      ) : onHold ? (
        <p className="v-note">Items are hidden. {v.rejectionReason}<button type="button" className="v-btn main small" disabled={!!busy} onClick={() => hold(false)}>Open the shop</button></p>
      ) : null}

      <div className="v-stats">
        <div><span>On sale</span><b>{d.stats.live}</b><small>of {d.stats.items} items</small></div>
        <Link href="/cpo/approvals"><span>Items to approve</span><b>{d.stats.checking}</b></Link>
        <div><span>Delivered sales</span><b>{rupees(Math.round(d.stats.sales))}</b><small>{d.stats.delivered} orders</small></div>
        <div><span>Our commission</span><b>{rupees(Math.round(d.stats.commission))}</b></div>
      </div>

      <div className="v-two">
        <div className="v-gap">
          <form className="v-card v-pad" onSubmit={(e) => { e.preventDefault(); const { commissionRate: _c, internalNotes: _n, serviceAreaRadiusKm, ...rest } = f; save("details", { ...rest, serviceAreaRadiusKm: Number(serviceAreaRadiusKm) }, "Details saved"); }}>
            <h2 className="mb-4">Shop details</h2>
            <div className="v-form !grid-cols-2 max-md:!grid-cols-1">
              <label className="v-field">Shop name<input value={f.businessName} onChange={put("businessName")} /></label>
              <label className="v-field">Owner name<input value={f.ownerName} onChange={put("ownerName")} /></label>
              <label className="v-field">Login number<input readOnly value={fmtPhone(v.contactPhone)} /></label>
              <label className="v-field">Login email<input readOnly value={v.contactEmail} /></label>
              <label className="v-field">Category
                <select value={f.category} onChange={put("category")}>{[...new Set([v.category || "General", ...VENDOR_CATEGORIES])].map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label className="v-field">GST number<input maxLength={15} value={f.gstNumber} onChange={put("gstNumber")} /></label>
              <label className="v-field wide">Address<textarea rows={2} value={f.businessAddress} onChange={put("businessAddress")} /></label>
              <label className="v-field wide">About the shop<textarea rows={2} value={f.description} onChange={put("description")} /></label>
              <label className="v-field">Delivers up to (km)<input inputMode="decimal" value={f.serviceAreaRadiusKm} onChange={put("serviceAreaRadiusKm")} /></label>
              <div className="v-field">Place on the map
                <span className="flex items-center gap-3 mt-2 h-[42px]"><span className={place ? "" : "text-[#b91c1c]"}>{place ? "Set" : "Not set"}</span><button type="button" className="v-btn small" onClick={() => setMap(true)}><MapPin size={16} /> {place ? "Change" : "Set now"}</button></span>
              </div>
            </div>
            <p className="mt-4 text-[14.5px] text-[#5b6b82]">Only the admin can change the login number, email and bank account.</p>
            <button type="submit" className="v-btn main mt-4" disabled={!!busy}>{busy === "details" ? "Saving" : "Save details"}</button>
          </form>

          <section className="v-card">
            <h2 className="px-[22px] pt-5 pb-3">Latest orders</h2>
            {d.orders.length === 0 ? <p className="v-empty">No orders yet</p> : d.orders.map((o) => {
              const st = orderState(o.fulfillmentStatus);
              return (
                <div key={o.id} className="v-item">
                  <div className="v-name"><b>{o.orderId}</b><span>{new Date(o.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></div>
                  <div className="v-price">{rupees(o.subtotal)}<small>{rupees(o.commissionAmount)} commission</small></div>
                  <div className="v-state"><span className={`v-pill ${st.tone}`}>{st.label}</span></div>
                </div>
              );
            })}
          </section>
        </div>

        <div className="v-gap">
          {isShop && (
            <section className="v-card v-pad">
              <h2 className="mb-1">Orders and items</h2>
              {switches.map(([key, title, on, off, value]) => (
                <div key={key} className="v-switch">
                  <div><b>{title}</b><span>{value ? on : off}</span></div>
                  <button type="button" role="switch" aria-checked={value} aria-label={title} disabled={!!busy} onClick={() => save(key, { [key]: !value }, value ? "Turned off" : "Turned on")} />
                </div>
              ))}
            </section>
          )}
          <section className="v-card v-pad">
            <div className="flex items-center justify-between gap-3"><h2>KYC</h2><span className={`v-pill ${v.kycStatus === "verified" ? "ok" : v.kycStatus === "rejected" ? "bad" : "wait"}`}>{v.kycStatus === "verified" ? "Done" : v.kycStatus === "submitted" ? "To check" : v.kycStatus === "rejected" ? "Sent back" : "Due"}</span></div>
            <p className="my-3 text-[15px] text-[#5b6b82]">{KYC[v.kycStatus] || KYC.pending} {v.kycStatus === "rejected" ? v.kycNotes : ""}</p>
            <Link href={`/cpo/leads?open=v_${v.id}`} className="v-btn"><FileCheck size={17} /> {v.kycStatus === "verified" ? "See papers" : "Add or check papers"}</Link>
          </section>
          {isShop && (
            <form className="v-card v-pad" onSubmit={(e) => { e.preventDefault(); if (!f.commissionRate || Number(f.commissionRate) > 50) return void toast.error("Commission must be 0 to 50"); save("commission", { commissionRate: Number(f.commissionRate) }, "Commission saved"); }}>
              <h2>Commission</h2>
              <p className="mt-1 text-[15px] text-[#5b6b82]">The vendor&apos;s rate stays the same. The customer price of their items changes.</p>
              <div className="flex items-end gap-3 mt-3">
                <label className="v-field flex-1">Percent<input inputMode="decimal" value={f.commissionRate} onChange={(e) => set("commissionRate", e.target.value.replace(/[^\d.]/g, ""))} /></label>
                <button type="submit" className="v-btn" disabled={!!busy || f.commissionRate === String(v.commissionRate)}>Save</button>
              </div>
            </form>
          )}
          <form className="v-card v-pad" onSubmit={(e) => { e.preventDefault(); save("notes", { internalNotes: f.internalNotes }, "Note saved"); }}>
            <label className="v-field"><h2>Notes</h2><textarea rows={3} aria-label="Notes" value={f.internalNotes} onChange={put("internalNotes")} /><small>The vendor does not see this.</small></label>
            <button type="submit" className="v-btn mt-3" disabled={!!busy || f.internalNotes === (v.internalNotes || "")}>Save note</button>
          </form>
          {isShop && (
            <div className="v-row">
              <Link href={`/cpo/activity?vendorId=${v.id}`} className="v-btn">Activity</Link>
              {!onHold && <a href={`/shop/vendor/${v.slug}`} target="_blank" rel="noopener" className="v-btn"><ExternalLink size={16} /> See shop</a>}
              {!onHold && <button type="button" className="v-btn red" onClick={() => setHolding(true)}>Put on hold</button>}
            </div>
          )}
        </div>
      </div>

      <WebMapPickerModal
        isOpen={map}
        onClose={() => setMap(false)}
        initialLat={v.latitude || 12.9716}
        initialLng={v.longitude || 77.5946}
        onConfirmLocation={(loc) => { setMap(false); save("map", { latitude: loc.latitude, longitude: loc.longitude }, "Place saved"); }}
      />
      {holding && (
        <div className="v-sheet" role="alertdialog" aria-modal="true" aria-label="Put the shop on hold">
          <form onSubmit={(e) => { e.preventDefault(); hold(true); }} className="bg-white rounded-[22px] w-full max-w-[440px] p-6">
            <h2>Put {v.businessName} on hold?</h2>
            <p className="mb-4">All its items leave the shop until you open it again.</p>
            <label className="v-field">Reason<textarea autoFocus rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <div className="v-row justify-end mt-5">
              <button type="button" className="v-btn" onClick={() => setHolding(false)}>Cancel</button>
              <button type="submit" className="v-btn red" disabled={!!busy || reason.trim().length < 3}>Put on hold</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
