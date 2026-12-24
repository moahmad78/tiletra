"use client";

/** New vendors: read the form, check the papers, open the shop. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, FileText, Mail, MessageCircle, Phone, Search, Upload } from "lucide-react";
import { ago, api, Choice, ErrorLine, fieldClass, fmtPhone, Label, PrimaryButton, Sheet, Spinner, Tag } from "./kit";

type View = "new" | "kyc" | "done" | "rejected";
const VIEWS: { id: View; label: string }[] = [
  { id: "new", label: "New" },
  { id: "kyc", label: "KYC due" },
  { id: "done", label: "Done" },
  { id: "rejected", label: "Rejected" },
];
const TONE: Record<string, string> = { New: "warn", Contacted: "calm", "Check KYC": "warn", "KYC due": "warn", Done: "good", Rejected: "bad" };
const PAPERS: [string, string][] = [["aadharDocUrl", "Aadhaar"], ["panDocUrl", "PAN"], ["shopPhotoUrl", "Shop"], ["gstDocUrl", "GST"]];
const card = "rounded-[24px] bg-white border border-[#e3e9f2] p-5 sm:p-7";
const chip = "h-12 px-5 rounded-2xl border border-[#cfd8e5] bg-white text-[16px] font-bold flex items-center gap-2 hover:border-[#08264f]";

function Paper({ inquiryId, field, label, url, canAdd, onSaved }: { inquiryId: string; field: string; label: string; url?: string | null; canAdd: boolean; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [broken, setBroken] = useState(false);
  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    form.append("purpose", "vendor-kyc");
    const up = await fetch("/api/upload", { method: "POST", body: form }).then((r) => r.json()).catch(() => null);
    const r = up?.url ? await api(`/api/help/inquiries/${inquiryId}`, "POST", { action: "document", field, url: up.url }) : null;
    setBusy(false);
    if (!r?.success) return setError(up && !up.url && file.size > 10 * 1024 * 1024 ? "Max 10 MB" : "Not saved");
    setBroken(false);
    onSaved();
  };
  return (
    <div>
      <div className="relative aspect-[4/3] rounded-2xl border border-[#d9e1ec] bg-[#f3f7fc] overflow-hidden grid place-items-center">
        {busy ? <Spinner dark /> : url ? (
          <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${label}`} className="absolute inset-0 grid place-items-center">
            {broken || /\.pdf($|\?)/i.test(url) ? <FileText className="w-9 h-9 text-[#08264f]" /> : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={label} onError={() => setBroken(true)} className="w-full h-full object-cover" />
            )}
          </a>
        ) : <span className="text-[15px] text-[#5b6b82]">Missing</span>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[15px] font-bold">
        <span>{label}</span>
        {canAdd ? (
          <label className="flex items-center gap-1 text-[#5b6b82] hover:text-[#0b2447] cursor-pointer focus-within:underline">
            <Upload className="w-4 h-4" /> {url ? "Change" : "Add"}
            <input type="file" aria-label={`Add ${label}`} accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
          </label>
        ) : null}
      </div>
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}

function RejectSheet({ q, staffName, onClose, onDone }: { q: any; staffName: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <Sheet title={q.hasAccess ? "Reject KYC" : "Reject"} sub={q.shop} onClose={onClose}>
      <form
        className="space-y-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          const r = await api(`/api/help/inquiries/${q.id}`, "POST", { action: "reject", reason, staffName });
          setLoading(false);
          if (!r.success) return setError(r.error || "Not saved.");
          onDone();
        }}
      >
        <label className="block"><Label>Reason</Label><textarea autoFocus rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`${fieldClass} py-4`} /></label>
        <p className="text-[16px] text-[#5b6b82]">{q.hasAccess ? "The vendor sees this reason. The shop stays open." : "No message is sent."}</p>
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading} disabled={reason.trim().length < 3}>Reject</PrimaryButton>
      </form>
    </Sheet>
  );
}

function Detail({ id, staffName, message, onChanged, onApproved }: { id: string; staffName: string; message: string; onChanged: () => void; onApproved: (id: string, message: string) => void }) {
  const [q, setQ] = useState<any>(null);
  const [pan, setPan] = useState("");
  const [gst, setGst] = useState("");
  const [commission, setCommission] = useState("10");
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const load = useCallback(async (first?: boolean) => {
    const r = await api(`/api/help/inquiries/${id}`);
    if (!r.success) return setError(r.error || "Could not load.");
    setQ(r.inquiry);
    if (first) {
      setPan(r.inquiry.pan);
      setGst(r.inquiry.gst);
      setCommission(String(r.inquiry.commission));
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load(true);
  }, [load]);

  if (!q) return <div className="py-20 grid place-items-center">{error ? <ErrorLine>{error}</ErrorLine> : <Spinner dark />}</div>;
  const open = !["Done", "Rejected"].includes(q.state);
  const papers = Boolean(q.documents.aadharDocUrl && q.documents.panDocUrl);
  const contacted = () => {
    if (q.state === "New" && q.kind === "form") api(`/api/help/inquiries/${id}`, "POST", { action: "contacted", staffName }).then(() => { load(); onChanged(); });
  };

  return (
    <div className="max-w-[860px] mx-auto px-5 sm:px-8 py-8 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em] break-words">{q.shop}</h2>
          <p className="mt-2 text-[16px] text-[#5b6b82]">{[q.owner, q.category, ago(q.createdAt)].filter(Boolean).join(" · ")}</p>
        </div>
        <Tag tone={TONE[q.state]}>{q.state}</Tag>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`tel:+91${q.phone}`} onClick={contacted} className={chip}><Phone className="w-5 h-5 text-[#f26522]" /> {fmtPhone(q.phone)}</a>
        <a href={`https://wa.me/91${q.phone}`} target="_blank" rel="noreferrer" onClick={contacted} className={chip}><MessageCircle className="w-5 h-5 text-[#f26522]" /> WhatsApp</a>
        <a href={`mailto:${q.email}`} onClick={contacted} className={`${chip} min-w-0`}><Mail className="w-5 h-5 shrink-0 text-[#f26522]" /> <span className="truncate">{q.email}</span></a>
      </div>
      {message ? (
        <p role="status" className="rounded-2xl bg-[#e7f6ec] text-[#166534] px-5 py-4 text-[17px] font-bold flex items-center gap-3"><Check className="w-5 h-5 shrink-0" /> {message}</p>
      ) : null}
      {q.reason ? <p className="rounded-2xl bg-[#fdeaea] text-[#b42318] px-5 py-4 text-[16px] font-bold">{q.reason}</p> : null}
      {q.address || q.about ? (
        <section className={`${card} space-y-2 text-[16px]`}>
          {q.address ? <p>{q.address}</p> : null}
          {q.about ? <p className="text-[#5b6b82] whitespace-pre-line">{q.about}</p> : null}
        </section>
      ) : null}
      <section className={card}>
        <h3 className="text-[22px] font-extrabold tracking-[-0.02em] mb-5">Papers</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {PAPERS.filter(([f]) => f in q.documents).map(([field, label]) => (
            <Paper key={field} inquiryId={id} field={field} label={label} url={q.documents[field]} canAdd={open} onSaved={() => { setChecked(false); load(); }} />
          ))}
        </div>
      </section>
      {open ? (
        <form
          className={`${card} space-y-5`}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            const r = await api(`/api/help/inquiries/${id}`, "POST", { action: "approve", pan, gst, commission: Number(commission), staffName });
            setBusy(false);
            if (!r.success) return setError(r.error || "Not saved.");
            onApproved(r.id, q.hasAccess ? "KYC done." : r.sent?.length ? `Shop is open. Told by ${r.sent.join(" and ")}.` : "Shop is open. Message not sent, please call.");
            if (r.id === id) load();
          }}
        >
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block"><Label>PAN number</Label><input value={pan} maxLength={10} autoComplete="off" onChange={(e) => setPan(e.target.value.toUpperCase())} className={`${fieldClass} h-14`} /></label>
            <label className="block"><Label>GST number (optional)</Label><input value={gst} maxLength={15} autoComplete="off" onChange={(e) => setGst(e.target.value.toUpperCase())} className={`${fieldClass} h-14`} /></label>
            {q.hasAccess ? null : <label className="block"><Label>Commission %</Label><input inputMode="decimal" value={commission} maxLength={5} onChange={(e) => setCommission(e.target.value.replace(/[^\d.]/g, ""))} className={`${fieldClass} h-14`} /></label>}
          </div>
          <label className={`flex items-center gap-3 text-[17px] font-bold ${papers ? "cursor-pointer" : "opacity-50"}`}>
            <input type="checkbox" checked={checked} disabled={!papers} onChange={(e) => setChecked(e.target.checked)} className="w-5 h-5 accent-[#f26522]" /> I checked Aadhaar and PAN
          </label>
          <ErrorLine>{error}</ErrorLine>
          <PrimaryButton loading={busy} disabled={!checked || pan.length !== 10 || (!q.hasAccess && !commission)}>{q.hasAccess ? "KYC done" : "KYC done, open shop"}</PrimaryButton>
          <button type="button" onClick={() => setRejecting(true)} className="w-full text-[16px] font-bold text-[#b42318] hover:underline cursor-pointer">Reject</button>
        </form>
      ) : null}
      {rejecting ? <RejectSheet q={q} staffName={staffName} onClose={() => setRejecting(false)} onDone={() => { setRejecting(false); load(); onChanged(); }} /> : null}
    </div>
  );
}

export default function Inquiry({ staffName, onChanged, openFirst = null, title = "Inquiry" }: { staffName: string; onChanged: () => void; openFirst?: string | null; title?: string }) {
  const [view, setView] = useState<View>("new");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(openFirst);
  const [message, setMessage] = useState("");
  const run = useRef(0);

  const load = useCallback(async () => {
    const mine = ++run.current;
    const r = await api(`/api/help/inquiries?view=${view}&q=${encodeURIComponent(query.trim())}`);
    if (mine !== run.current) return;
    setError(r.success ? "" : "Could not load the list.");
    if (r.success) setRows(r.inquiries);
  }, [view, query]);
  useEffect(() => {
    const t = setTimeout(load, query ? 250 : 0);
    const every = setInterval(() => document.visibilityState === "visible" && load(), 60000);
    return () => {
      clearTimeout(t);
      clearInterval(every);
    };
  }, [load, query]);

  return (
    <div className="lg:grid lg:grid-cols-[420px_1fr] lg:h-[calc(100dvh-72px)]">
      <aside className={`${openId ? "hidden lg:flex" : "flex"} flex-col lg:min-h-0 lg:h-[calc(100dvh-72px)] lg:border-r border-[#e3e9f2]`}>
        <div className="px-6 pt-8 space-y-5">
          <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">{title}</h1>
          <label className="h-[60px] rounded-2xl bg-white border border-[#cfd8e5] px-5 flex items-center gap-3 focus-within:border-[#08264f] focus-within:shadow-[0_0_0_4px_#e3e9f2]">
            <Search className="w-5 h-5 shrink-0 text-[#5b6b82]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search vendors" placeholder="Shop, name or mobile" className="flex-1 min-w-0 bg-transparent outline-none text-[17px] font-semibold placeholder:font-medium placeholder:text-[#7d8aa0]" />
          </label>
          <Choice label="Show" value={view} options={VIEWS} onChange={(v) => { setView(v); setRows(null); }} />
        </div>
        <div className="flex-1 lg:overflow-y-auto px-6 py-5">
          {error ? <p className="py-10 text-center text-[16px] font-bold text-[#c2410c]">{error}</p> : !rows ? <div className="py-10 grid place-items-center"><Spinner dark /></div> : rows.length === 0 ? <p className="py-10 text-center text-[16px] text-[#5b6b82]">All clear</p> : (
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => { setOpenId(r.id); setMessage(""); window.scrollTo(0, 0); }} aria-current={r.id === openId ? "true" : undefined} className={`w-full text-left rounded-2xl bg-white border px-5 py-4 transition cursor-pointer hover:border-[#08264f] ${r.id === openId ? "border-[#08264f] shadow-[0_0_0_4px_#e3e9f2]" : "border-[#e3e9f2]"}`}>
                    <span className="flex items-center justify-between gap-3"><span className="font-bold text-[17px] truncate">{r.shop}</span><Tag tone={TONE[r.state]}>{r.state}</Tag></span>
                    <span className="mt-1 flex items-center justify-between gap-3 text-[15px] text-[#5b6b82]"><span className="truncate">{[r.owner, r.category].filter(Boolean).join(" · ")}</span><span className="shrink-0">{ago(r.createdAt)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      <main className={`${openId ? "block" : "hidden lg:block"} lg:h-[calc(100dvh-72px)] lg:overflow-y-auto`}>
        {openId ? (
          <>
            <button type="button" onClick={() => setOpenId(null)} className="lg:hidden flex items-center gap-2 h-12 mt-3 px-5 text-[16px] font-bold cursor-pointer"><ArrowLeft className="w-5 h-5" /> Back</button>
            <Detail key={openId} id={openId} staffName={staffName} message={message} onChanged={() => { load(); onChanged(); }} onApproved={(id, text) => { setOpenId(id); setMessage(text); load(); onChanged(); }} />
          </>
        ) : <div className="h-full grid place-items-center text-[18px] text-[#5b6b82]">Pick a vendor</div>}
      </main>
    </div>
  );
}
