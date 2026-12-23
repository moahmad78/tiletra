"use client";

/** Orders, problems, messages and calls as charts. Plain HTML bars, with a table behind each. */
import { useEffect, useState } from "react";
import { api, Choice, inr, Spinner } from "./kit";
import { CALL_RESULTS } from "./Calls";
import { reasonLabel } from "./OrderView";

const BLUE = "#2370cd";
const card = "rounded-[24px] bg-white border border-[#e3e9f2] p-5 sm:p-7 min-w-0";
const h = "text-[20px] font-extrabold tracking-[-0.02em]";
const num = (n: number) => n.toLocaleString("en-IN");
const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(n && n / of < 0.1 ? 1 : 0)}%` : "0%");
const dayName = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
/** Read is the darkest: the further a message got, the stronger the blue. */
const STATES = [
  { id: "read", label: "Read", color: "#0f4a96" },
  { id: "delivered", label: "Delivered", color: "#338ced" },
  { id: "sent", label: "Sent", color: "#84b9f3" },
  { id: "waiting", label: "Waiting", color: "#c9d3e0" },
  { id: "failed", label: "Failed", color: "#dc3c3d" },
] as const;

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-5 text-[15px]">
      <summary className="font-bold text-[#5b6b82] cursor-pointer w-fit">Table</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full tabular-nums">
          <thead><tr>{head.map((x, i) => <th key={x} className={`py-2 font-bold ${i ? "text-right" : "text-left"}`}>{x}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-[#eef2f8]">{r.map((c, i) => <td key={i} className={`py-2 ${i ? "text-right" : ""}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Horizontal bars with the number beside each; `max` is what a full bar means. */
function Bars({ rows, max }: { rows: { label: string; value: number; note: string }[]; max: number }) {
  return (
    <ul className="mt-5 space-y-4">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${r.note}`}>
          <div className="flex justify-between gap-3 text-[16px]"><span className="font-semibold truncate">{r.label}</span><span className="shrink-0 text-[#5b6b82]">{r.note}</span></div>
          <div className="mt-1.5 h-3 bg-[#eef3f9] rounded-r"><div className="h-full rounded-r transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${max ? (r.value / max) * 100 : 0}%`, minWidth: r.value ? 3 : 0, background: BLUE }} /></div>
        </li>
      ))}
    </ul>
  );
}

function DailyOrders({ daily }: { daily: { date: string; count: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const peak = Math.max(...daily.map((d) => d.count));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => peak / s <= 4) || Math.ceil(peak / 4);
  const top = Math.max(step, Math.ceil(peak / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return (
    <div className="mt-6 flex gap-3">
      <div className="relative w-7 h-[200px] text-[13px] text-[#5b6b82] tabular-nums" aria-hidden="true">
        {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="relative h-[200px]" onMouseLeave={() => setAt(null)}>
          {ticks.map((t) => <span key={t} className="absolute inset-x-0 border-t" style={{ bottom: `${(t / top) * 100}%`, borderColor: t ? "#e7ecf3" : "#b9c6d8" }} />)}
          <div className="absolute inset-0 flex">
            {daily.map((d, i) => (
              <button key={d.date} type="button" tabIndex={-1} aria-label={`${dayName(d.date)}: ${d.count} orders`} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)} className={`flex-1 h-full flex items-end justify-center px-px ${at === i ? "bg-[#f3f7fc]" : ""}`}>
                <span className="w-full max-w-6 rounded-t" style={{ height: `${(d.count / top) * 100}%`, background: BLUE }} />
              </button>
            ))}
          </div>
          {at !== null ? (
            <div role="status" className="absolute -top-3 -translate-x-1/2 -translate-y-1/2 pointer-events-none whitespace-nowrap rounded-xl bg-[#0b2447] text-white px-3 py-2 text-[14px]" style={{ left: `clamp(60px, ${((at + 0.5) / daily.length) * 100}%, calc(100% - 60px))` }}>
              <b>{num(daily[at].count)}</b> · {dayName(daily[at].date)}
            </div>
          ) : null}
        </div>
        <div className="mt-2 flex justify-between text-[13px] text-[#5b6b82]" aria-hidden="true">
          {[0, Math.floor((daily.length - 1) / 2), daily.length - 1].map((i) => <span key={i}>{dayName(daily[i].date)}</span>)}
        </div>
      </div>
    </div>
  );
}

export default function Report() {
  const [days, setDays] = useState("30");
  const [r, setR] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api(`/api/help/report?days=${days}`).then((x) => {
      if (!live) return;
      setError(x.success ? "" : x.error || "Could not load the report.");
      if (x.success) setR(x);
    });
    return () => {
      live = false;
    };
  }, [days]);

  const n = r?.orders.count || 0;
  const share = (v: number) => `${pct(v, n)} · ${num(v)}`;
  const problems = r
    ? [["Returned", r.returns], ["Replaced", r.replacements], ["Complained", r.complaints.count], ["Refunded", r.refunds.count], ["Cancelled", r.orders.cancelled]].map(([label, value]) => ({ label, value, note: share(value) }))
    : [];
  const calls = r ? Object.entries(CALL_RESULTS).map(([id, label]) => ({ label, value: r.calls[id] || 0 })) : [];
  const callTotal = calls.reduce((t, c) => t + c.value, 0);
  const channels = r ? (["whatsapp", "email", "sms"] as const).filter((c) => r.messages[c]).map((c) => ({ id: c, label: c === "sms" ? "SMS" : c === "email" ? "Email" : "WhatsApp", b: r.messages[c], total: STATES.reduce((t, s) => t + r.messages[c][s.id], 0) })) : [];
  const reasonTotal = r ? r.reasons.reduce((t: number, x: any) => t + x.count, 0) : 0;

  return (
    <div className="max-w-[1180px] mx-auto px-5 sm:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">Report</h1>
        <Choice label="Period" value={days} onChange={setDays} options={["7", "30", "90"].map((id) => ({ id, label: `${id} days` }))} />
      </div>
      {error ? <p role="alert" className="font-bold text-[#c2410c]">{error}</p> : null}
      {!r ? (error ? null : <Spinner dark />) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[["Orders", num(n), ""], ["Refunds", inr(r.refunds.amount), `${num(r.refunds.count)} orders`], ["Complaints solved", pct(r.complaints.solved, r.complaints.total), `${num(r.complaints.solved)} of ${num(r.complaints.total)}`], ["Calls", num(callTotal), callTotal ? `${pct(r.calls.interested || 0, callTotal)} interested` : ""]].map(([label, value, note]) => (
              <div key={label} className={card}>
                <p className="text-[15px] text-[#5b6b82]">{label}</p>
                <p className="mt-1 text-[32px] leading-tight font-extrabold tracking-[-0.03em]">{value}</p>
                <p className="mt-1 text-[14px] text-[#5b6b82] min-h-5">{note}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <section className={`${card} lg:col-span-2`}>
              <h2 className={h}>Orders per day</h2>
              {n ? <DailyOrders daily={r.orders.daily} /> : <p className="mt-3 text-[16px] text-[#5b6b82]">No orders in this period</p>}
              <Table head={["Day", "Orders"]} rows={[...r.orders.daily].reverse().map((d: any) => [dayName(d.date), d.count])} />
            </section>

            <section className={card}>
              <h2 className={h}>Share of orders</h2>
              <Bars rows={problems} max={Math.max(n, 1)} />
              <p className="mt-5 text-[14px] text-[#5b6b82]">A full bar is all {num(n)} orders. Returns and refunds are counted on the day they were made.</p>
            </section>

            <section className={card}>
              <h2 className={h}>Return reasons</h2>
              {reasonTotal ? <Bars rows={r.reasons.map((x: any) => ({ label: reasonLabel(x.reason), value: x.count, note: `${pct(x.count, reasonTotal)} · ${num(x.count)}` }))} max={reasonTotal} /> : <p className="mt-3 text-[16px] text-[#5b6b82]">No returns</p>}
            </section>

            <section className={card}>
              <h2 className={h}>Messages</h2>
              {channels.length ? (
                <>
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-[#5b6b82]">
                    {STATES.map((s) => <li key={s.id} className="flex items-center gap-2"><span className="w-3 h-3 rounded-[3px]" style={{ background: s.color }} />{s.label}</li>)}
                  </ul>
                  <ul className="mt-5 space-y-5">
                    {channels.map((c) => (
                      <li key={c.id}>
                        <div className="flex justify-between text-[16px]"><span className="font-semibold">{c.label}</span><span className="text-[#5b6b82]">{num(c.total)}</span></div>
                        <div className="mt-1.5 h-5 flex gap-[2px] rounded overflow-hidden">
                          {STATES.filter((s) => c.b[s.id]).map((s) => <span key={s.id} title={`${s.label}: ${num(c.b[s.id])} (${pct(c.b[s.id], c.total)})`} style={{ background: s.color, flexGrow: c.b[s.id], flexBasis: 0, minWidth: 3 }} />)}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <Table head={["", ...STATES.map((s) => s.label)]} rows={channels.map((c) => [c.label, ...STATES.map((s) => c.b[s.id])])} />
                </>
              ) : <p className="mt-3 text-[16px] text-[#5b6b82]">No messages sent</p>}
            </section>

            <section className={card}>
              <h2 className={h}>Call results</h2>
              {callTotal ? <Bars rows={calls.map((c) => ({ ...c, note: `${pct(c.value, callTotal)} · ${num(c.value)}` }))} max={callTotal} /> : <p className="mt-3 text-[16px] text-[#5b6b82]">No calls yet</p>}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
