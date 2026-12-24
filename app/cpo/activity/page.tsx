"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getCpoActivityLogs, getCpoVendors } from "@/lib/actions/cpo";
import { actionWords, changeWords } from "@/components/cpo/parts";

function Activity() {
  const [vendorId, setVendorId] = useState(useSearchParams().get("vendorId") || "all");
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof getCpoActivityLogs>> | null>(null);
  const [vendors, setVendors] = useState<{ id: string; businessName: string }[]>([]);
  useEffect(() => { getCpoVendors().then((v) => setVendors(v)).catch(() => {}); }, []);
  useEffect(() => { getCpoActivityLogs({ vendorId, limit: 100 }).then(setLogs).catch(() => setLogs([])); }, [vendorId]);
  return (
    <div className="v-gap">
      <div className="v-top">
        <div><h1>Activity</h1><p>What the IntriHub team changed</p></div>
        <label className="v-find !flex-none"><select aria-label="Vendor" className="bg-transparent outline-0 text-[16px] text-[#0b2447] max-w-[240px]" value={vendorId} onChange={(e) => { setLogs(null); setVendorId(e.target.value); }}><option value="all">All vendors</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.businessName}</option>)}</select></label>
      </div>
      <section className="v-card">
        {!logs ? <p className="v-empty">Loading</p> : logs.length === 0 ? <p className="v-empty">Nothing yet</p> : logs.map((l) => (
          <div key={l.id} className="v-item">
            <div className="v-name"><b>{actionWords(l.action)}</b><span>{[l.vendorId && l.vendorName, changeWords(l.before, l.after)].filter(Boolean).join(" · ")}</span></div>
            <div className="v-price !w-auto text-right">{l.actor}<small>{new Date(l.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small></div>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function CpoActivityPage() {
  return <Suspense><Activity /></Suspense>;
}
