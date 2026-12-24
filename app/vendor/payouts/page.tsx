"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { getVendorProfile } from "@/lib/actions/vendor";
import { getVendorPayoutSummary } from "@/lib/actions/payouts";
import { rupees } from "@/components/vendor/parts";

const day = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function VendorPayoutsPage() {
  const { vendor, isWorkspace } = useEffectiveVendor();
  const [profile, setProfile] = useState<any>(null);
  const [sum, setSum] = useState<Awaited<ReturnType<typeof getVendorPayoutSummary>>>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!vendor?.id) return;
    Promise.all([getVendorProfile(vendor.id), getVendorPayoutSummary(vendor.id)])
      .then(([p, s]) => { setProfile(p); setSum(s); })
      .catch((e) => console.error("Error loading payouts:", e))
      .finally(() => setReady(true));
  }, [vendor?.id]);

  const past: any[] = sum?.pastPayouts || [];
  const money = (n?: number) => (ready ? rupees(Math.round((n || 0) * 100) / 100) : "–");
  return (
    <div className="v-gap">
      <div className="v-top"><h1>Payouts</h1></div>
      <div className="v-stats three">
        <div><span>Next payout</span><b>{money(sum?.readyForPayoutAmount)}</b><small>{sum?.unsettledSplitsCount || 0} delivered</small></div>
        <div><span>Still on the way</span><b>{money(sum?.inProgressEstimatedPayout)}</b><small>{sum?.inProgressCount || 0} open</small></div>
        <div><span>Paid so far</span><b>{money(sum?.lifetimePaidOut)}</b><small>Sent every week to your bank</small></div>
      </div>
      <section className="v-card v-pad">
        <div className="v-row justify-between">
          <h2>Bank account</h2>
          {isWorkspace ? <span className="v-pill">Only the shop can change this</span> : <Link href="/vendor/settings?tab=bank" className="v-btn small">{profile?.bankAccountNumber ? "Change" : "Add bank account"}</Link>}
        </div>
        {profile?.bankAccountNumber ? (
          <p className="v-row mt-4"><Landmark size={22} className="text-[#5b6b82]" /> <span>{profile.bankName || "Bank"} ending {String(profile.bankAccountNumber).slice(-4)}<br /><span className="text-[#5b6b82]">{profile.bankAccountHolder}{profile.bankIfscCode ? `, ${profile.bankIfscCode}` : ""}</span></span></p>
        ) : ready && <p className="mt-2 text-[#5b6b82]">Add your bank account so we can pay you.</p>}
      </section>
      <section className="v-card v-pad">
        <h2>Past payouts</h2>
        {past.length === 0 ? <p className="mt-2 text-[#5b6b82]">{ready ? "Your payouts will show here." : "Loading"}</p> : (
          <div className="overflow-x-auto mt-2">
            <table className="v-table">
              <thead><tr><th>Dates</th><th>Orders</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>{past.map((p) => (
                <tr key={p.id}>
                  <td>{day(p.periodStart)} to {day(p.periodEnd)}</td>
                  <td>{p.splits?.length || 0}</td>
                  <td className="font-semibold">{rupees(p.amount)}</td>
                  <td><span className={`v-pill ${p.status === "completed" ? "ok" : p.status === "held" ? "bad" : "wait"}`}>{p.status === "completed" ? "Paid" : p.status === "held" ? "On hold" : "Coming"}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
