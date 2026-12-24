"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, Plus } from "lucide-react";
import { getCpoDashboardStats } from "@/lib/actions/cpo";
import { ago, fmtPhone } from "@/components/helpdesk/kit";

type Stats = Awaited<ReturnType<typeof getCpoDashboardStats>>;

export default function CpoHomePage() {
  const [s, setS] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => getCpoDashboardStats().then((r) => { setS(r); setFailed(false); }).catch(() => setFailed(true));
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 60000);
    return () => clearInterval(t);
  }, []);
  const n = (v?: number) => (s ? v : "–");

  return (
    <div className="v-gap">
      <div className="v-top">
        <h1>Home</h1>
        <div className="v-row">
          <Link href="/cpo/vendors?add=1" className="v-btn"><Plus size={17} /> Add vendor</Link>
          <Link href="/cpo/catalog/new" className="v-btn main"><Plus size={18} /> Add item</Link>
        </div>
      </div>
      {failed && <p className="v-note">Could not load the numbers. Trying again.</p>}
      <div className="v-stats">
        <Link href="/cpo/leads"><span>New vendors to check</span><b>{n(s?.newVendors)}</b></Link>
        <Link href="/cpo/approvals"><span>Items to approve</span><b>{n(s?.toApprove)}</b></Link>
        <Link href="/cpo/catalog?photo=missing"><span>Items without a photo</span><b>{n(s?.noPhoto)}</b></Link>
        <Link href="/cpo/vendors?show=suspended"><span>Shops on hold</span><b>{n(s?.onHold)}</b></Link>
        <Link href="/cpo/vendors?show=approved"><span>Open shops</span><b>{n(s?.vendors)}</b></Link>
        <Link href="/cpo/catalog?show=active"><span>Items on sale</span><b>{n(s?.live)}</b></Link>
      </div>
      <section className="v-card">
        <h2 className="px-[22px] pt-5 pb-3">Orders no vendor has accepted yet</h2>
        {!s ? <p className="v-empty">Loading</p> : s.waiting.length === 0 ? <p className="v-empty">All orders are accepted</p> : s.waiting.map((w) => (
          <div key={w.id} className="v-item">
            <div className="v-name"><b>{w.vendor.businessName}</b><span>Order {w.orderId} · {ago(w.createdAt)}</span></div>
            <a className="v-btn small" href={`tel:+91${w.vendor.contactPhone}`}><Phone size={15} /> {fmtPhone(w.vendor.contactPhone)}</a>
          </div>
        ))}
      </section>
    </div>
  );
}
