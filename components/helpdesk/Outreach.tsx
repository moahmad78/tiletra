"use client";

/** Bulk WhatsApp, email and SMS. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Mail, MessageCircle, MessageSquareText } from "lucide-react";
import { ago, api, Choice, ErrorLine, fieldClass, Label, PrimaryButton, Sheet, Spinner, Tag } from "./kit";
import { AudiencePicker, firstPick, toAudience } from "./audience";

type Channel = "whatsapp" | "email" | "sms";
const NAMES: Record<Channel, string> = { whatsapp: "WhatsApp", email: "Email", sms: "SMS" };
const ICONS = { whatsapp: MessageCircle, email: Mail, sms: MessageSquareText };
const card = "rounded-[24px] bg-white border border-[#e3e9f2] p-5 sm:p-7";
const num = (n: number) => n.toLocaleString("en-IN");

export function useOptions() {
  const [options, setOptions] = useState<any>(null);
  const reload = useCallback(async () => {
    const r = await api("/api/help/outreach/options");
    if (r.success) setOptions(r);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    reload();
  }, [reload]);
  return { options, reload };
}

export default function Outreach({ staffName }: { staffName: string }) {
  const { options, reload } = useOptions();
  const [who, setWho] = useState(firstPick);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [picked, setPicked] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [group, setGroup] = useState<any>(null);
  const [confirming, setConfirming] = useState<"send" | "test" | null>(null);
  const [campaigns, setCampaigns] = useState<any[] | null>(null);

  const loadCampaigns = useCallback(async () => {
    const r = await api("/api/help/outreach/campaigns");
    if (r.success) setCampaigns(r.campaigns);
  }, []);
  const sending = campaigns?.some((c) => c.status === "sending");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    loadCampaigns();
    const id = setInterval(() => document.visibilityState === "visible" && loadCampaigns(), sending ? 4000 : 60000);
    return () => clearInterval(id);
  }, [loadCampaigns, sending]);

  // How many people this really reaches.
  const audience = JSON.stringify(toAudience(who));
  const noList = who.type === "list" && !who.listId;
  useEffect(() => {
    if (noList) return;
    let live = true;
    const t = setTimeout(async () => {
      setGroup(null);
      const r = await api("/api/help/outreach/preview", "POST", { audience: JSON.parse(audience), channel });
      if (live) setGroup(r);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [audience, channel, noList]);

  const templates: any[] = channel === "whatsapp" ? options?.whatsapp.templates || [] : channel === "sms" ? options?.sms.templates || [] : [];
  const template = templates.find((t) => `${t.name}|${t.language || ""}` === picked) || templates[0];
  const valueOf = (p: string, i: number) => values[p] ?? (i === 0 || /name/i.test(p) ? "{name}" : "");
  const filled: string[] = (template?.params || []).map(valueOf);
  const preview: string = template ? template.body.replace(/\{\{\s*(\w+)\s*\}\}|##(\w+)##/g, (_: string, a: string, b: string) => filled[template.params.indexOf(a || b)] || "…") : "";
  const ready = channel === "email" ? Boolean(subject.trim() && body.trim()) : Boolean(template && filled.every((v) => v.trim()));
  const count = noList ? 0 : group?.count || 0;
  const message = { channel, audience: JSON.parse(audience), subject, body, template: template ? { name: template.name, language: template.language, values: filled } : null };

  return (
    <div className="max-w-[1180px] mx-auto px-5 sm:px-8 py-8 grid gap-6 xl:grid-cols-[1fr_440px] items-start">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ready && count) setConfirming("send"); }}>
        <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">New message</h1>

        <section className={card}>
          <h2 className="mb-4 text-[20px] font-extrabold tracking-[-0.02em]">To</h2>
          <AudiencePicker value={who} onChange={setWho} options={options} staffName={staffName} reload={reload} />
        </section>

        <section className={`${card} space-y-6`}>
          <Choice label="Send by" value={channel} onChange={(c) => { setChannel(c); setPicked(""); setValues({}); }} options={(Object.keys(NAMES) as Channel[]).map((id) => ({ id, label: NAMES[id] }))} />
          {channel === "email" ? (
            <>
              <label className="block"><Label>Subject</Label><input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} className={`${fieldClass} h-14`} /></label>
              <label className="block">
                <Label>Message. {"{name}"} becomes their name.</Label>
                <textarea rows={8} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} className={`${fieldClass} py-4 leading-relaxed resize-y`} placeholder={"Hi {name},"} />
              </label>
            </>
          ) : !options ? <Spinner dark /> : channel === "sms" && !options.sms.ready ? (
            <p className="text-[17px]"><b>SMS is not set up yet.</b> <span className="text-[#5b6b82]">It needs a provider account and DLT approval.</span></p>
          ) : !template ? (
            <p className="text-[17px]"><b>No approved message yet.</b> <span className="text-[#5b6b82]">{options.whatsapp.error || "Meta must approve one first."}</span></p>
          ) : (
            <>
              {templates.length > 1 ? (
                <select aria-label="Approved message" value={`${template.name}|${template.language || ""}`} onChange={(e) => { setPicked(e.target.value); setValues({}); }} className={`${fieldClass} h-14`}>
                  {templates.map((t) => <option key={`${t.name}|${t.language || ""}`} value={`${t.name}|${t.language || ""}`}>{(t.label || t.name).replace(/_/g, " ")}{t.language ? ` (${t.language})` : ""}</option>)}
                </select>
              ) : null}
              <p className="rounded-2xl bg-[#e7f6ec] p-5 text-[17px] whitespace-pre-wrap break-words">{preview}</p>
              {template.params.map((p: string, i: number) => (
                <label key={p} className="block">
                  <Label>{/^\d+$/.test(p) ? `Blank ${p}` : p.replace(/_/g, " ")}</Label>
                  <input value={valueOf(p, i)} maxLength={500} onChange={(e) => setValues({ ...values, [p]: e.target.value })} className={`${fieldClass} h-14`} />
                </label>
              ))}
            </>
          )}
        </section>

        <div className="space-y-3">
          <p className="text-[16px] text-[#5b6b82] min-h-6" aria-live="polite">
            {noList ? "Pick or upload a list." : !group ? "Counting…" : !group.success ? group.error : (
              <>
                <b className="text-[#0b2447]">{num(count)} {count === 1 ? "person" : "people"}</b>
                {group.missing ? ` · ${num(group.missing)} have no ${channel === "email" ? "email" : "mobile"}` : ""}
                {group.stopped ? ` · ${num(group.stopped)} asked to stop` : ""}
              </>
            )}
          </p>
          <PrimaryButton disabled={!ready || !count}>Send to {num(count)}</PrimaryButton>
          <button type="button" disabled={!ready} onClick={() => setConfirming("test")} className="w-full h-11 text-[16px] font-bold hover:underline disabled:opacity-40 cursor-pointer">Send a test first</button>
        </div>
      </form>

      <section className="space-y-3 xl:pt-1">
        <h2 className="text-[24px] font-extrabold tracking-[-0.02em]">Sent</h2>
        {campaigns === null ? <Spinner dark /> : campaigns.length === 0 ? <p className="text-[16px] text-[#5b6b82]">Nothing sent yet</p> : campaigns.map((c) => <Campaign key={c.id} c={c} reload={loadCampaigns} />)}
      </section>

      {confirming ? (
        <ConfirmSheet test={confirming === "test"} channel={channel} count={count} message={message} text={channel === "email" ? body : preview} staffName={staffName} onClose={() => setConfirming(null)} onDone={() => { setConfirming(null); loadCampaigns(); }} />
      ) : null}
    </div>
  );
}

function ConfirmSheet({ test, channel, count, message, text, staffName, onClose, onDone }: { test: boolean; channel: Channel; count: number; message: any; text: string; staffName: string; onClose: () => void; onDone: () => void }) {
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const key = useRef(crypto.randomUUID());
  const send = async () => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/outreach/campaigns", "POST", { ...message, expected: count, ...(test ? { testTo: to } : {}), idempotencyKey: key.current, staffName });
    setLoading(false);
    // The key stays after an unclear answer, so trying again cannot send everything twice.
    if (r.success) onDone();
    else setError(r.error || "Not sent.");
  };
  return (
    <Sheet title={test ? "Send a test" : `Send to ${num(count)}?`} sub={NAMES[channel]} onClose={onClose}>
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (!loading) send(); }}>
        <p className="rounded-2xl bg-[#f3f7fc] p-5 text-[17px] whitespace-pre-wrap break-words max-h-[40vh] overflow-y-auto">{text}</p>
        {test ? <label className="block"><Label>{channel === "email" ? "Your email" : "Your mobile"}</Label><input autoFocus required type={channel === "email" ? "email" : "tel"} value={to} onChange={(e) => { setTo(e.target.value); key.current = crypto.randomUUID(); }} className={`${fieldClass} h-14`} /></label> : <p className="text-[16px] text-[#5b6b82]">Goes out one by one. You can pause it.</p>}
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading}>{test ? "Send test" : "Yes, send"}</PrimaryButton>
      </form>
    </Sheet>
  );
}

function Campaign({ c, reload }: { c: any; reload: () => Promise<void> }) {
  const [failed, setFailed] = useState<any[] | null>(null);
  const n = (s: string) => c.counts[s] || 0;
  const total = Object.values<number>(c.counts).reduce((a, b) => a + b, 0);
  const out = n("accepted") + n("sent") + n("delivered") + n("read");
  const done = total - n("queued") - n("sending");
  const bad = n("failed") + n("skipped");
  const Icon = ICONS[c.channel as Channel];
  const act = async (action: string) => {
    await api(`/api/help/outreach/campaigns/${c.id}`, "PATCH", { action });
    reload();
  };
  const facts = [`${num(out)} sent`, n("delivered") + n("read") ? `${num(n("delivered") + n("read"))} delivered` : "", n("read") ? `${num(n("read"))} read` : ""].filter(Boolean).join(" · ");
  return (
    <article className="rounded-[20px] bg-white border border-[#e3e9f2] p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 min-w-0"><Icon className="w-5 h-5 shrink-0 text-[#f26522]" /><b className="text-[17px] truncate">{c.audience}</b></span>
        <Tag tone={c.status === "done" ? "good" : c.status === "paused" ? "bad" : "warn"}>{c.status === "done" ? "Done" : c.status === "paused" ? "Paused" : "Sending"}</Tag>
      </div>
      <p className="mt-2 text-[15px] text-[#33475f] line-clamp-2 whitespace-pre-wrap">{c.subject || c.body}</p>
      {c.status !== "done" ? (
        <div className="mt-3 h-2 rounded-full bg-[#e3e9f2] overflow-hidden" role="progressbar" aria-label="Progress" aria-valuenow={done} aria-valuemax={total}>
          <div className="h-full bg-[#f26522] transition-all duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      ) : null}
      {c.pauseReason ? <p className="mt-3 text-[15px] font-bold text-[#c2410c]">{c.pauseReason}</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#5b6b82]">
        <span>{facts} · {ago(c.createdAt)} · {c.createdBy.replace(/ \(.*\)$/, "")}</span>
        {c.status !== "done" ? <button type="button" onClick={() => act(c.status === "sending" ? "pause" : "continue")} className="h-9 px-4 rounded-full border border-[#cfd8e5] font-bold text-[#0b2447] hover:border-[#08264f] cursor-pointer">{c.status === "sending" ? "Pause" : "Continue"}</button> : null}
      </div>
      {bad ? (
        <details className="mt-2 text-[15px]" onToggle={(e) => { if (e.currentTarget.open && !failed) api(`/api/help/outreach/campaigns/${c.id}`).then((r) => setFailed(r.failed || [])); }}>
          <summary className="font-bold text-[#c2410c] cursor-pointer">{num(bad)} not sent</summary>
          <ul className="mt-2 space-y-2">{(failed || []).map((f) => <li key={f.id}><b>{f.name || f.address}</b> <span className="text-[#5b6b82]">{f.error}</span></li>)}</ul>
        </details>
      ) : null}
    </article>
  );
}
