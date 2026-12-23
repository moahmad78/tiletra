"use client";

/** One person at a time: call, note what happened, next. */
import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { ago, api, ErrorLine, fieldClass, fmtPhone, Label, Spinner, Tag } from "./kit";
import { AudiencePicker, firstPick, toAudience } from "./audience";
import { useOptions } from "./Outreach";

export const CALL_RESULTS: Record<string, string> = { interested: "Interested", call_back: "Call back", no_answer: "No answer", not_interested: "Not interested", do_not_contact: "Do not contact" };
const TONE: Record<string, string> = { interested: "good", call_back: "warn", not_interested: "calm", no_answer: "calm", do_not_contact: "bad" };
const card = "rounded-[24px] bg-white border border-[#e3e9f2] p-5 sm:p-7";

/** Tomorrow at 11, in the form the date box wants. */
const tomorrow = () => {
  const d = new Date(Date.now() + 864e5);
  d.setHours(11, 0, 0, 0);
  return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
};

export default function Calls({ staffName }: { staffName: string }) {
  const { options, reload } = useOptions();
  const [who, setWho] = useState(firstPick);
  const [data, setData] = useState<any>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [later, setLater] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const audience = JSON.stringify(toAudience(who));
  const noList = who.type === "list" && !who.listId;
  const load = useCallback(async () => {
    const r = await api("/api/help/calls", "POST", { audience: JSON.parse(audience) });
    if (r.success) setData(r);
    else setError(r.error || "Could not load the list.");
  }, [audience]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load();
  }, [load]);

  const person = noList ? null : data?.queue.find((p: any) => !skipped.includes(p.phone));
  const clear = () => {
    setNote("");
    setLater("");
    setError("");
  };
  const save = async (result: string) => {
    setBusy(true);
    setError("");
    const r = await api("/api/help/calls", "POST", { action: "log", phone: person.phone, name: person.name, result, note, callBackAt: later ? new Date(later).toISOString() : null, staffName });
    if (r.success) {
      clear();
      await load();
    } else setError(r.error || "Not saved.");
    setBusy(false);
  };

  return (
    <div className="max-w-[1180px] mx-auto px-5 sm:px-8 py-8 grid gap-6 xl:grid-cols-[1fr_440px] items-start">
      <div className="space-y-5">
        <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">Calls</h1>
        <section className={card}><AudiencePicker value={who} onChange={(p) => { setWho(p); setSkipped([]); clear(); }} options={options} staffName={staffName} reload={reload} /></section>

        {!data ? <Spinner dark /> : !person ? (
          <section className={`${card} text-center text-[18px] text-[#5b6b82] py-14`}>{noList ? "Pick or upload a list" : "No calls left"}</section>
        ) : (
          <section className={card}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em] break-words">{person.name || "No name"}</h2>
                <p className="mt-2 text-[16px] text-[#5b6b82]">{person.last ? `Last: ${CALL_RESULTS[person.last]}` : "First call"}{person.note ? ` · ${person.note}` : ""}</p>
              </div>
              <span className="shrink-0 text-[15px] text-[#5b6b82]">{data.left} left</span>
            </div>
            <div className="mt-6 grid sm:grid-cols-[1fr_auto] gap-3">
              <a href={`tel:+${person.phone}`} className="h-[60px] rounded-2xl bg-[#08264f] text-white text-[20px] font-bold flex items-center justify-center gap-3 hover:opacity-95"><Phone className="w-5 h-5" /> {fmtPhone(person.phone)}</a>
              <a href={`https://wa.me/${person.phone}`} target="_blank" rel="noreferrer" className="h-[60px] px-6 rounded-2xl border border-[#cfd8e5] text-[17px] font-bold flex items-center justify-center gap-3 hover:border-[#08264f]"><MessageCircle className="w-5 h-5 text-[#f26522]" /> WhatsApp</a>
            </div>
            <label className="block mt-6"><Label>Note</Label><input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={`${fieldClass} h-14`} /></label>
            {later ? (
              <label className="block mt-4"><Label>Call back at</Label><input type="datetime-local" value={later} onChange={(e) => setLater(e.target.value)} className={`${fieldClass} h-14`} /></label>
            ) : null}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(CALL_RESULTS).map(([id, label]) => (
                <button key={id} type="button" disabled={busy} onClick={() => (id === "call_back" && !later ? setLater(tomorrow()) : save(id))} className={`h-14 rounded-2xl border text-[16px] font-bold transition disabled:opacity-50 cursor-pointer hover:border-[#08264f] ${id === "call_back" && later ? "bg-[#08264f] text-white border-[#08264f]" : "bg-white border-[#cfd8e5]"} ${id === "do_not_contact" ? "text-[#b42318]" : ""}`}>
                  {id === "call_back" && later ? "Save call back" : label}
                </button>
              ))}
              <button type="button" disabled={busy} onClick={() => { setSkipped([...skipped, person.phone]); clear(); }} className="h-14 text-[16px] font-bold text-[#5b6b82] hover:underline cursor-pointer">Skip</button>
            </div>
            <div className="mt-4"><ErrorLine>{error}</ErrorLine></div>
          </section>
        )}
      </div>

      <section className="space-y-3 xl:pt-1">
        <h2 className="text-[24px] font-extrabold tracking-[-0.02em]">Last calls</h2>
        {data?.recent.length === 0 ? <p className="text-[16px] text-[#5b6b82]">No calls yet</p> : null}
        {(data?.recent || []).map((c: any) => (
          <article key={c.id} className="rounded-[20px] bg-white border border-[#e3e9f2] px-5 py-4">
            <div className="flex items-center justify-between gap-3"><b className="text-[17px] truncate">{c.name || fmtPhone(c.phone)}</b><Tag tone={TONE[c.result]}>{CALL_RESULTS[c.result]}</Tag></div>
            {c.note ? <p className="mt-1 text-[15px] text-[#33475f]">{c.note}</p> : null}
            <p className="mt-1 text-[14px] text-[#5b6b82]">
              {ago(c.createdAt)} · {c.calledBy.replace(/ \(.*\)$/, "")}
              {c.callBackAt ? ` · back ${new Date(c.callBackAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
