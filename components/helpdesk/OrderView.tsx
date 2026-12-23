"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, IndianRupee, Mail, MessageCircle, Phone, RefreshCw, Undo2 } from "lucide-react";
import { ago, api, fmtPhone, inr, Spinner, statusTone, Tag, Truck } from "./kit";
import { CancelSheet, MessageSheet, NoteSheet, RefundSheet, ReturnSheet } from "./sheets";
import { isAutoNote } from "./HelpDesk";

const REASONS: Record<string, string> = {
  damaged: "Damaged",
  wrong_item: "Wrong item",
  quality_issue: "Quality",
  not_needed: "Not needed",
  other: "Other",
};
export const REASON_OPTIONS = Object.entries(REASONS).map(([id, label]) => ({ id, label }));
export const reasonLabel = (r: string) => REASONS[r] || r;

const PROGRESS: Record<string, number> = {
  pending: 8, processing: 15, confirmed: 30, packed: 45, dispatched: 65, shipped: 65, "out for delivery": 82, delivered: 100,
};

const REFUND_STATUS: Record<string, string> = { initiating: "Checking", unknown: "Checking", pending: "On the way", processed: "Refunded", failed: "Failed" };
const MESSAGE_STATUS: Record<string, string> = { sending: "Sending", accepted: "Sent", sent: "Sent", delivered: "Delivered", read: "Read", failed: "Failed" };
const RETURN_STEPS = ["Approved", "Pickup Scheduled", "Received"];

type SheetName = "whatsapp" | "email" | "return" | "exchange" | "refund" | "note" | "cancel";
type Event = { id: string; at: string; title: string; text?: string | null; tag?: string; tone?: string; by?: string | null; action?: React.ReactNode };

const quiet = "h-9 px-3 rounded-full border border-[#cfd8e5] bg-white text-[14px] font-bold hover:border-[#08264f] disabled:opacity-50 cursor-pointer";
const card = "rounded-[24px] bg-white border border-[#e3e9f2] p-5 sm:p-7";

export default function OrderView({ orderId, staffName, onOpen, onChanged }: { orderId: string; staffName: string; onOpen: (id: string) => void; onChanged: () => void }) {
  const [order, setOrder] = useState<any>(null);
  const [money, setMoney] = useState<any>(null);
  const [vendors, setVendors] = useState<any[]>([]);
  const [talk, setTalk] = useState<any>(null);
  const [others, setOthers] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<{ name: SheetName; returnId?: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const id = encodeURIComponent(orderId);
    const [o, m, t] = await Promise.all([api(`/api/help/orders/${id}`), api(`/api/help/refunds?orderId=${id}`), api(`/api/help/orders/${id}/messages`)]);
    if (!o.success) return setError(o.error || "Could not open the order.");
    setError(m.success && t.success ? "" : "Refunds or messages did not load.");
    setOrder(o.order);
    setVendors(o.vendors || []);
    if (m.success) setMoney(m);
    if (t.success) setTalk(t);
    const phone = String(o.order.customerPhone || "").replace(/\D/g, "").slice(-10);
    if (phone.length === 10) {
      const s = await api(`/api/help/search?q=${phone}`);
      if (s.success) setOthers(s.orders.filter((x: any) => x.id !== orderId));
    }
  }, [orderId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    load();
    // Delivery ticks and refund status arrive later, so look again now and then.
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible" || document.querySelector("dialog[open]")) return;
      const q = encodeURIComponent(orderId);
      const [m, t] = await Promise.all([api(`/api/help/refunds?orderId=${q}`), api(`/api/help/orders/${q}/messages`)]);
      if (m.success) setMoney(m);
      if (t.success) setTalk(t);
    }, 30000);
    return () => clearInterval(id);
  }, [load, orderId]);

  const changed = () => {
    load();
    onChanged();
  };

  const patch = async (key: string, url: string, body: unknown) => {
    setBusy(key);
    const r = await api(url, "PATCH", body);
    setBusy("");
    if (!r.success) return setError(r.error || "Could not save.");
    changed();
  };

  if (!order) {
    return <div className="py-24 grid place-items-center">{error ? <p className="font-bold text-[#c2410c]">{error}</p> : <Spinner dark />}</div>;
  }

  const status = String(order.orderStatus || "Processing");
  const cancelled = status.toLowerCase() === "cancelled";
  const address = [order.deliveryAddress, order.deliveryCity, order.deliveryPostalCode].filter(Boolean).join(", ");
  const track = [order.courierName, order.trackingNumber].filter(Boolean).join(" · ");
  const refunded = (money?.refunds || []).filter((r: any) => r.status === "processed").reduce((t: number, r: any) => t + r.amountPaise, 0);
  const canRefund = (money?.refundablePaise || 0) >= 100;

  const events: Event[] = [
    ...(money?.refunds || []).map((r: any): Event => ({
      id: r.id,
      at: r.createdAt,
      title: `Refund ${inr(r.amountPaise / 100)}`,
      text: r.status === "failed" ? r.error : r.reference ? `Ref ${r.reference}` : r.notes,
      tag: REFUND_STATUS[r.status] || r.status,
      tone: statusTone(r.status),
      by: r.createdBy,
      action: ["initiating", "unknown", "pending"].includes(r.status) ? (
        <button type="button" className={quiet} disabled={busy === r.id} onClick={() => patch(r.id, "/api/help/refunds", { id: r.id })}>
          Check status
        </button>
      ) : null,
    })),
    ...(talk?.messages || []).map((m: any): Event => ({
      id: m.id,
      at: m.createdAt,
      title: m.channel === "email" ? "Email" : "WhatsApp",
      text: m.status === "failed" ? `${m.body}\n${m.error || ""}` : m.body,
      tag: MESSAGE_STATUS[m.status] || m.status,
      tone: m.status === "failed" ? "bad" : m.status === "read" || m.status === "delivered" ? "good" : "calm",
      by: m.sentBy,
    })),
    ...(order.returnRequests || []).map((r: any): Event => {
      const items = Array.isArray(r.items) ? r.items.map((i: any) => `${i.boxQuantity || 1} × ${i.productName}`).join(", ") : "";
      const closed = ["Refunded", "Rejected", "Completed"].includes(r.status);
      const next = RETURN_STEPS[RETURN_STEPS.indexOf(r.status) + 1];
      const set = (to: string) => patch(r.id, "/api/help/returns", { id: r.id, status: to });
      return {
        id: r.id,
        at: r.createdAt,
        title: `${r.type === "exchange" ? "Replace" : "Return"} · ${reasonLabel(r.reason)}`,
        text: [items, r.exchangeVariant ? `Wants: ${r.exchangeVariant}` : "", r.notes].filter(Boolean).join("\n"),
        tag: r.status,
        tone: statusTone(r.status),
        action: closed ? null : (
          <span className="flex flex-wrap gap-2">
            {next ? (
              <button type="button" className={quiet} disabled={busy === r.id} onClick={() => set(next)}>
                {next === "Approved" ? "Approve" : next === "Pickup Scheduled" ? "Pickup set" : "Received"}
              </button>
            ) : r.type === "exchange" ? (
              <button type="button" className={quiet} disabled={busy === r.id} onClick={() => set("Completed")}>Replaced</button>
            ) : null}
            {r.type === "return" && canRefund && r.status !== "Requested" ? (
              <button type="button" className={quiet} onClick={() => setSheet({ name: "refund", returnId: r.id })}>Refund</button>
            ) : null}
            {r.status === "Requested" ? (
              <button type="button" className={quiet} disabled={busy === r.id} onClick={() => set("Rejected")}>Reject</button>
            ) : null}
          </span>
        ),
      };
    }),
    ...(order.complaints || []).filter((c: any) => !isAutoNote(c.note)).map((c: any): Event => ({
      id: c.id,
      at: c.createdAt,
      title: c.category === "General" || !c.category ? "Complaint" : `Complaint · ${c.category}`,
      text: c.note,
      tag: c.status,
      tone: statusTone(c.status),
      by: c.createdBy,
      action: c.status === "Resolved" ? null : (
        <button type="button" className={quiet} disabled={busy === c.id} onClick={() => patch(c.id, "/api/help/complaints", { id: c.id, status: "Resolved" })}>
          Mark solved
        </button>
      ),
    })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const actions: { name: SheetName; label: string; icon: any; off?: string }[] = [
    { name: "whatsapp", label: "WhatsApp", icon: MessageCircle, off: talk && !talk.whatsapp.phone ? "No mobile number" : undefined },
    { name: "email", label: "Email", icon: Mail, off: talk && !talk.email ? "No email given" : undefined },
    { name: "return", label: "Return", icon: Undo2 },
    { name: "exchange", label: "Replace", icon: RefreshCw },
    { name: "refund", label: "Refund", icon: IndianRupee, off: money && !canRefund ? (money.paidPaise ? "Fully refunded" : "Not paid yet") : undefined },
    { name: "note", label: "Complaint", icon: FileText },
  ];

  return (
    <div className="max-w-[920px] mx-auto px-5 sm:px-8 pt-4 lg:pt-10 pb-16 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-[34px] sm:text-[40px] leading-[1.05] font-extrabold tracking-[-0.03em] break-words">{order.customerName || "Customer"}</h2>
          <a href={`tel:+91${String(order.customerPhone).replace(/\D/g, "").slice(-10)}`} className="mt-2 inline-flex items-center gap-2 text-[18px] font-bold hover:underline">
            <Phone className="w-[18px] h-[18px] text-[#f26522]" /> {fmtPhone(order.customerPhone)}
          </a>
        </div>
        <div className="text-right max-sm:text-left">
          <p className="text-[26px] font-extrabold tracking-[-0.02em]">{inr(order.total)}</p>
          <p className="text-[15px] text-[#5b6b82]">
            {order.paymentMethod} · {money?.refundedEarlier || order.paymentStatus === "Refunded" ? "Refunded" : order.paymentStatus}
            {refunded > 0 && order.paymentStatus !== "Refunded" ? ` · ${inr(refunded / 100)} refunded` : ""}
          </p>
        </div>
      </header>

      {error ? <p role="alert" className="font-bold text-[#c2410c]">{error}</p> : null}

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
        {actions.map((a) => (
          <button
            key={a.name}
            type="button"
            disabled={Boolean(a.off)}
            title={a.off}
            onClick={() => setSheet({ name: a.name })}
            className="h-[88px] rounded-2xl bg-white border border-[#e3e9f2] flex flex-col items-center justify-center gap-2 text-[15px] font-bold transition enabled:cursor-pointer enabled:hover:border-[#08264f] enabled:active:scale-[.98] disabled:opacity-45"
          >
            <a.icon className="w-6 h-6 text-[#f26522]" strokeWidth={2.2} />
            {a.label}
          </button>
        ))}
      </div>

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[20px] font-extrabold tracking-[-0.02em]">{status}</h3>
          <span className="text-[14px] text-[#5b6b82] truncate" title={order.id}>#{order.id} · {ago(order.createdAt)}</span>
        </div>
        {cancelled ? (
          order.cancelReason ? <p className="mt-2 text-[16px] text-[#5b6b82]">{order.cancelReason}</p> : null
        ) : (
          <div className="mt-2"><Truck value={PROGRESS[status.toLowerCase()] ?? 15} /></div>
        )}
        {track ? <p className="mt-4 text-[16px] font-semibold">{track}</p> : null}
        {order.deliveryPartner ? <p className="mt-4 text-[16px] font-semibold">{order.deliveryPartner.name} · {fmtPhone(order.deliveryPartner.phone)}</p> : null}
        {vendors.map((v) => (
          <p key={v.id} className="mt-4 text-[16px]">
            <span className="text-[#5b6b82]">Vendor </span>
            <span className="font-semibold">{v.businessName}</span>{" "}
            <a href={`tel:+91${String(v.contactPhone).replace(/\D/g, "").slice(-10)}`} className="font-semibold hover:underline">· {fmtPhone(v.contactPhone)}</a>{" "}
            <a href={`https://wa.me/91${String(v.contactPhone).replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`IntriHub order #${order.id}: `)}`} target="_blank" rel="noreferrer" className="font-bold text-[#c2410c] hover:underline">WhatsApp</a>
          </p>
        ))}
        {address ? <p className="mt-4 text-[16px] text-[#5b6b82]">{address}</p> : null}
        {order.deliveryInstructions ? <p className="mt-2 text-[16px]">{order.deliveryInstructions}</p> : null}

        <ul className="mt-5 pt-2 border-t border-[#e3e9f2] divide-y divide-[#eef2f8]">
          {(order.items || []).map((i: any) => (
            <li key={i.id} className="py-3 flex items-baseline justify-between gap-4 text-[16px]">
              <span className="min-w-0">
                <span className="font-semibold">{i.productName}</span>
                <span className="text-[#5b6b82]"> × {i.boxQuantity}</span>
                {i.variantDetails && i.variantDetails !== "Standard" ? <span className="block text-[14px] text-[#5b6b82]">{i.variantDetails}</span> : null}
              </span>
              <span className="shrink-0 font-bold">{inr(i.totalPrice)}</span>
            </li>
          ))}
          {order.deliveryFee > 0 ? <li className="py-3 flex justify-between text-[16px] text-[#5b6b82]"><span>Delivery</span><span>{inr(order.deliveryFee)}</span></li> : null}
          {order.discount > 0 ? <li className="py-3 flex justify-between text-[16px] text-[#5b6b82]"><span>Discount</span><span>−{inr(order.discount)}</span></li> : null}
        </ul>
        {/^(pending|processing|confirmed|packed)$/i.test(status) ? (
          <button type="button" onClick={() => setSheet({ name: "cancel" })} className="mt-3 h-11 text-[16px] font-bold text-[#b42318] hover:underline cursor-pointer">Cancel order</button>
        ) : null}
      </section>

      <section className={card}>
        <h3 className="text-[20px] font-extrabold tracking-[-0.02em]">History</h3>
        {events.length === 0 ? (
          <p className="mt-3 text-[16px] text-[#5b6b82]">Nothing yet</p>
        ) : (
          <ol className="mt-2 divide-y divide-[#eef2f8]">
            {events.map((e) => (
              <li key={e.id} className="py-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[17px] font-bold">{e.title}</span>
                  {e.tag ? <Tag tone={e.tone}>{e.tag}</Tag> : null}
                </div>
                {e.text ? <p className="mt-1 text-[16px] text-[#33475f] whitespace-pre-wrap break-words">{e.text}</p> : null}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] text-[#5b6b82]">{[ago(e.at), e.by?.replace(/ \(.*\)$/, "")].filter(Boolean).join(" · ")}</span>
                  {e.action}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {others.length > 0 ? (
        <section className={card}>
          <h3 className="text-[20px] font-extrabold tracking-[-0.02em]">Other orders</h3>
          <ul className="mt-2 divide-y divide-[#eef2f8]">
            {others.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onOpen(o.id)} className="w-full py-3 flex items-center justify-between gap-3 text-left text-[16px] hover:underline cursor-pointer">
                  <span className="min-w-0 truncate font-semibold">{inr(o.total)} <span className="font-normal text-[#5b6b82]">· #{o.id} · {ago(o.createdAt)}</span></span>
                  <Tag tone={statusTone(o.orderStatus)}>{o.orderStatus}</Tag>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {sheet?.name === "whatsapp" || sheet?.name === "email" ? (
        <MessageSheet channel={sheet.name} order={order} talk={talk} staffName={staffName} onClose={() => setSheet(null)} onDone={changed} />
      ) : null}
      {sheet?.name === "return" || sheet?.name === "exchange" ? (
        <ReturnSheet type={sheet.name} order={order} onClose={() => setSheet(null)} onDone={changed} />
      ) : null}
      {sheet?.name === "refund" && money ? (
        <RefundSheet order={order} money={money} returnId={sheet.returnId} staffName={staffName} onClose={() => setSheet(null)} onDone={changed} />
      ) : null}
      {sheet?.name === "cancel" ? <CancelSheet order={order} staffName={staffName} onClose={() => setSheet(null)} onDone={changed} /> : null}
      {sheet?.name === "note" ? <NoteSheet order={order} staffName={staffName} onClose={() => setSheet(null)} onDone={changed} /> : null}
    </div>
  );
}
