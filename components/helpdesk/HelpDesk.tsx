"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import { ago, api, C, fmtPhone, inr, Spinner, statusTone, Tag } from "./kit";
import OrderView, { reasonLabel } from "./OrderView";

type Row = { key: string; orderId: string | null; name: string; line: string; tag: string; when: string; phone?: string | null };
type Tab = "returns" | "complaints" | "orders";

/** Notes the system writes next to a return or refund; the return or refund itself is already listed. */
export const isAutoNote = (note: string) => /^\[(Auto-Logged|Refund)/.test(note);

const orderRow = (o: any): Row => ({
  key: o.id,
  orderId: o.id,
  name: o.customerName,
  line: `${fmtPhone(o.customerPhone)} · ${inr(o.total)}`,
  tag: o.orderStatus,
  when: o.createdAt,
});

function List({ rows, active, onOpen, onDone, empty }: { rows: Row[]; active: string | null; onOpen: (id: string) => void; onDone?: () => void; empty: string }) {
  if (rows.length === 0) return <p className="py-10 text-center text-[16px] text-[#5b6b82]">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key}>
          {!r.orderId && onDone ? <Message row={r} onDone={onDone} /> : <button
            type="button"
            disabled={!r.orderId}
            onClick={() => r.orderId && onOpen(r.orderId)}
            aria-current={r.orderId === active ? "true" : undefined}
            className={`w-full text-left rounded-2xl bg-white border px-5 py-4 transition enabled:cursor-pointer enabled:hover:border-[#08264f] ${
              r.orderId && r.orderId === active ? "border-[#08264f] shadow-[0_0_0_4px_#e3e9f2]" : "border-[#e3e9f2]"
            }`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="font-bold text-[17px] text-[#0b2447] truncate">{r.name || "Customer"}</span>
              <Tag tone={statusTone(r.tag)}>{r.tag}</Tag>
            </span>
            <span className="mt-1 flex items-center justify-between gap-3 text-[15px] text-[#5b6b82]">
              <span className="truncate">{r.line}</span>
              <span className="shrink-0">{ago(r.when)}</span>
            </span>
          </button>}
        </li>
      ))}
    </ul>
  );
}

/** A message from the website that is not about a known order: read it, answer it, tick it off. */
function Message({ row, onDone }: { row: Row; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const phone = (row.phone || "").replace(/\D/g, "").slice(-10);
  const done = async () => {
    setBusy(true);
    const r = await api("/api/help/complaints", "PATCH", { id: row.key, status: "Resolved" });
    setBusy(false);
    if (r.success) onDone();
  };
  const act = "text-[15px] font-bold text-[#c2410c] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50";
  return (
    <div className="rounded-2xl bg-white border border-[#e3e9f2] px-5 py-4">
      <p className="flex items-center justify-between gap-3">
        <span className="font-bold text-[17px] text-[#0b2447] truncate">{row.name || "Customer"}</span>
        <span className="shrink-0 text-[15px] text-[#5b6b82]">{ago(row.when)}</span>
      </p>
      <p className="mt-1 text-[15px] text-[#0b2447] whitespace-pre-line break-words">{row.line}</p>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {phone ? <a className={act} href={`tel:+91${phone}`}>Call {fmtPhone(phone)}</a> : null}
        {phone ? <a className={act} href={`https://wa.me/91${phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
        <button type="button" className={act} disabled={busy} onClick={done}>Done</button>
      </p>
    </div>
  );
}

export default function HelpDesk({ staffName }: { staffName: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Row[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [tab, setTab] = useState<Tab>("returns");
  const [queues, setQueues] = useState<Record<Tab, Row[]> | null>(null);
  const [error, setError] = useState("");
  // /help?order=<id> opens that order (links in the admin panel).
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("order"));
  const searchBox = useRef<HTMLInputElement>(null);

  const loadQueues = useCallback(async () => {
    const [ret, comp, over] = await Promise.all([
      api("/api/help/returns?status=Requested,Approved,Pickup Scheduled,Received"),
      api("/api/help/complaints?status=Open,In Progress"),
      api("/api/help/overview"),
    ]);
    const failed = [ret, comp, over].find((r) => !r.success);
    setError(failed ? "Could not load the lists." : "");
    if (failed) return;
    setQueues({
      returns: ret.returns.map((r: any) => ({
        key: r.id,
        orderId: r.orderId,
        name: r.order?.customerName,
        line: `${r.type === "exchange" ? "Replace" : "Return"} · ${reasonLabel(r.reason)}`,
        tag: r.status,
        when: r.createdAt,
      })),
      complaints: comp.complaints
        .filter((c: any) => !isAutoNote(c.note) || c.note.startsWith("[Refund FAILED]"))
        .map((c: any) => ({ key: c.id, orderId: c.orderId, name: c.customerName, line: c.note, tag: c.status, when: c.createdAt, phone: c.customerPhone })),
      orders: over.recentOrders.map(orderRow),
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    loadQueues();
    const id = setInterval(() => document.visibilityState === "visible" && loadQueues(), 60000);
    return () => clearInterval(id);
  }, [loadQueues]);

  // Search while typing; an older, slower answer never replaces a newer one.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      setSearching(true);
      const r = await api(`/api/help/search?q=${encodeURIComponent(q)}`);
      if (!live) return;
      setSearching(false);
      setError(r.success ? "" : "Search failed. Try again.");
      setResults(r.success ? r.orders.map(orderRow) : null);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
      setSearching(false);
    };
  }, [query]);

  // "/" jumps to search, like in most support tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpenId((id) => (window.innerWidth < 1024 ? null : id));
      requestAnimationFrame(() => searchBox.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "returns", label: "Returns", count: queues?.returns.length },
    { id: "complaints", label: "Complaints", count: queues?.complaints.length },
    { id: "orders", label: "Recent" },
  ];

  return (
    <div className="lg:grid lg:grid-cols-[420px_1fr] lg:h-[calc(100dvh-72px)]">
      <aside className={`${openId ? "hidden lg:flex" : "flex"} flex-col lg:min-h-0 lg:h-[calc(100dvh-72px)] lg:border-r border-[#e3e9f2]`}>
        <div className="px-6 pt-8">
          <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">Find an order</h1>
          <label className="mt-5 h-[60px] rounded-2xl bg-white border border-[#cfd8e5] px-5 flex items-center gap-3 transition-shadow focus-within:border-[#08264f] focus-within:shadow-[0_0_0_4px_#e3e9f2]">
            <Search className="w-5 h-5 shrink-0 text-[#5b6b82]" />
            <input
              ref={searchBox}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search orders"
              placeholder="Mobile, name or order ID"
              className="flex-1 min-w-0 bg-transparent outline-none text-[17px] font-semibold placeholder:font-medium placeholder:text-[#7d8aa0]"
            />
            {searching ? <Spinner dark /> : query ? (
              <button type="button" aria-label="Clear" onClick={() => setQuery("")} className="p-1 text-[#5b6b82] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            ) : null}
          </label>
        </div>

        {query.trim().length < 2 ? (
          <div role="tablist" aria-label="Lists" className="flex gap-6 px-6 mt-7 border-b border-[#e3e9f2]">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`pb-3 -mb-px text-[16px] font-bold border-b-[3px] transition-colors cursor-pointer ${tab === t.id ? "border-[#f26522]" : "border-transparent text-[#5b6b82] hover:text-[#0b2447]"}`}
              >
                {t.label}
                {t.count ? <span className="ml-1.5" style={{ color: C.orange }}>{t.count}</span> : null}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex-1 lg:overflow-y-auto px-6 py-5">
          {error ? (
            <p className="py-10 text-center text-[16px] font-bold text-[#c2410c]">{error}</p>
          ) : results && query.trim().length >= 2 ? (
            <List rows={results} active={openId} onOpen={setOpenId} empty="No order found" />
          ) : queues && query.trim().length < 2 ? (
            <List rows={queues[tab]} active={openId} onOpen={setOpenId} onDone={loadQueues} empty="All clear" />
          ) : (
            <div className="py-10 grid place-items-center"><Spinner dark /></div>
          )}
        </div>
      </aside>

      <main className={`${openId ? "block" : "hidden lg:block"} lg:h-[calc(100dvh-72px)] lg:overflow-y-auto`}>
        {openId ? (
          <>
            <button type="button" onClick={() => setOpenId(null)} className="lg:hidden flex items-center gap-2 h-12 mt-3 px-5 text-[16px] font-bold cursor-pointer">
              <ArrowLeft className="w-5 h-5" /> Back
            </button>
            <OrderView key={openId} orderId={openId} staffName={staffName} onOpen={setOpenId} onChanged={loadQueues} />
          </>
        ) : (
          <div className="h-full grid place-items-center text-[18px] text-[#5b6b82]">Pick an order</div>
        )}
      </main>
    </div>
  );
}
