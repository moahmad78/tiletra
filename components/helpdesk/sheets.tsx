"use client";

import { useEffect, useRef, useState } from "react";
import { api, Choice, ErrorLine, fieldClass, fmtPhone, inr, Label, PrimaryButton, Sheet, Spinner } from "./kit";
import { REASON_OPTIONS } from "./OrderView";

type Common = { order: any; onClose: () => void; onDone: () => void };
const area = `${fieldClass} py-4 leading-relaxed resize-y`;
const newKey = () => crypto.randomUUID();

// ── WhatsApp and email ──────────────────────────────────────────────────────

const presets = (order: any) => {
  const hi = `Hi ${String(order.customerName || "").split(" ")[0] || "there"},`;
  const id = `order #${order.id}`;
  return [
    { id: "delay", label: "Delay", text: `${hi} your IntriHub ${id} is running late. We are sorry. We will share the new time shortly.` },
    { id: "return", label: "Return", text: `${hi} we have your return request for ${id}. We will confirm the pickup time soon.` },
    { id: "photo", label: "Ask photo", text: `${hi} please send us a photo of the damaged or wrong item from ${id} so we can fix this quickly.` },
    { id: "solved", label: "Solved", text: `${hi} your issue with ${id} is now solved. Reply here if you need anything else.` },
  ];
};

export function MessageSheet({ channel, order, talk, staffName, onClose, onDone }: Common & { channel: "whatsapp" | "email"; talk: any; staffName: string }) {
  const email = channel === "email";
  const free = email || talk?.whatsapp.windowOpen;
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState(`Your IntriHub order #${order.id}`);
  const [templates, setTemplates] = useState<any[] | null>(null);
  const [picked, setPicked] = useState(0);
  const [values, setValues] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const key = useRef(newKey());

  const pick = (list: any[], i: number) => {
    setPicked(i);
    // The first two blanks are nearly always the name and the order ID; staff can change them.
    setValues((list[i]?.params || []).map((p: string) => (p === "name" || p === "1" ? order.customerName : p === "order_id" || p === "2" ? order.id : "")));
  };

  useEffect(() => {
    if (free) return;
    api("/api/help/whatsapp-templates").then((r) => {
      setTemplates(r.templates || []);
      if (r.error) setError(r.error);
      pick(r.templates || [], 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const template = templates?.[picked];
  const preview = template?.body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_: string, p: string) => values[template.params.indexOf(p)] || "…");
  const ready = free ? body.trim() && (!email || subject.trim()) : template && values.every((v) => v.trim());
  const waText = `https://wa.me/${talk?.whatsapp.phone}?text=${encodeURIComponent(body || presets(order)[0].text)}`;

  const send = async () => {
    setLoading(true);
    setError("");
    const r = await api(`/api/help/orders/${encodeURIComponent(order.id)}/messages`, "POST", {
      channel,
      body,
      subject,
      template: free ? null : { name: template.name, language: template.language, values },
      idempotencyKey: key.current,
      staffName,
    });
    setLoading(false);
    // Without a clear answer the key stays, so trying again cannot send the message twice.
    if (r.success) {
      onDone();
      return onClose();
    }
    if (r.message) {
      key.current = newKey();
      onDone();
    }
    setError(r.error || "Not sent.");
  };

  return (
    <Sheet title={email ? "Email" : "WhatsApp"} sub={email ? talk?.email : fmtPhone(talk?.whatsapp.phone)} onClose={onClose}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !loading) send();
        }}
      >
        {free ? (
          <>
            <Choice label="Ready messages" value="" options={presets(order).map(({ id, label }) => ({ id, label }))} onChange={(id) => setBody(presets(order).find((p) => p.id === id)!.text)} />
            {email ? (
              <label className="block">
                <Label>Subject</Label>
                <input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} className={`${fieldClass} h-14`} />
              </label>
            ) : null}
            <label className="block">
              <Label>Message</Label>
              <textarea autoFocus rows={7} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} className={area} />
            </label>
          </>
        ) : templates === null ? (
          <Spinner dark />
        ) : (
          <>
            <p className="text-[16px] text-[#5b6b82]">No message from the customer in 24 hours, so WhatsApp allows only approved messages.</p>
            {templates.length === 0 ? <p className="text-[17px] font-bold">No approved message yet.</p> : null}
            {templates.length > 1 ? (
              <select aria-label="Approved message" value={picked} onChange={(e) => pick(templates, Number(e.target.value))} className={`${fieldClass} h-14`}>
                {templates.map((t, i) => <option key={`${t.name}${t.language}`} value={i}>{t.name.replace(/_/g, " ")} ({t.language})</option>)}
              </select>
            ) : null}
            {template ? <p className="rounded-2xl bg-[#e7f6ec] p-5 text-[17px] whitespace-pre-wrap break-words">{preview}</p> : null}
            {template?.params.map((p: string, i: number) => (
              <label key={p} className="block">
                <Label>{/^\d+$/.test(p) ? `Blank ${p}` : p.replace(/_/g, " ")}</Label>
                <input value={values[i] || ""} maxLength={500} onChange={(e) => setValues(values.map((v, n) => (n === i ? e.target.value : v)))} className={`${fieldClass} h-14`} />
              </label>
            ))}
          </>
        )}
        <ErrorLine>{error}</ErrorLine>
        {free || template ? <PrimaryButton loading={loading} disabled={!ready}>Send</PrimaryButton> : null}
        {!email && !free ? (
          <a href={waText} target="_blank" rel="noreferrer" className="block text-center text-[16px] font-bold hover:underline">Open in my WhatsApp</a>
        ) : null}
      </form>
    </Sheet>
  );
}

// ── Refund ──────────────────────────────────────────────────────────────────

const METHODS = [
  { id: "original_payment", label: "Online" },
  { id: "upi", label: "UPI" },
  { id: "bank_transfer", label: "Bank" },
  { id: "cash", label: "Cash" },
];

export function RefundSheet({ order, money, returnId, staffName, onClose, onDone }: Common & { money: any; returnId?: string; staffName: string }) {
  const max = money.refundablePaise / 100;
  // For a return, start with the price of the returned items; staff can change it.
  const returned = (order.returnRequests || []).find((r: any) => r.id === returnId)?.items;
  const worth = Array.isArray(returned) ? returned.reduce((t: number, i: any) => t + (i.pricePerBox || 0) * (i.boxQuantity || 0), 0) : 0;
  const [amount, setAmount] = useState(String(worth >= 1 ? Math.min(max, Math.round(worth * 100) / 100) : max));
  const [method, setMethod] = useState(money.onlineAvailable ? "original_payment" : "upi");
  const [reference, setReference] = useState("");
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const key = useRef(newKey());

  const online = method === "original_payment";
  const n = Number(amount);
  const valid = /^\d+(\.\d{1,2})?$/.test(amount.trim()) && n >= 1 && n <= max && (online || reference.trim().length >= 4);
  // Any change needs a fresh "yes", and is a different refund.
  const edit = (fn: () => void) => {
    fn();
    setSure(false);
    setError("");
    key.current = newKey();
  };

  const submit = async () => {
    if (!sure) return setSure(true);
    setLoading(true);
    setError("");
    const r = await api("/api/help/refunds", "POST", {
      orderId: order.id,
      amount: amount.trim(),
      method,
      reference: online ? null : reference,
      returnRequestId: returnId || null,
      idempotencyKey: key.current,
      staffName,
    });
    setLoading(false);
    if (r.success) {
      onDone();
      return onClose();
    }
    setError(r.error || "Refund failed.");
    if (r.refund) {
      key.current = newKey();
      setSure(false);
      onDone();
    }
  };

  return (
    <Sheet title="Refund" sub={`${order.customerName} · up to ${inr(max)}`} onClose={onClose}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !loading) submit();
        }}
      >
        <label className="block">
          <Label>Amount</Label>
          <span className="relative block">
            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-[26px] font-extrabold">₹</span>
            <input inputMode="decimal" value={amount} disabled={loading} onChange={(e) => edit(() => setAmount(e.target.value))} className={`${fieldClass} h-[76px] !pl-12 !text-[30px] !font-extrabold`} />
          </span>
          {n > max ? <span className="block mt-2 text-[15px] font-bold text-[#c2410c]">Only {inr(max)} left to refund</span> : null}
        </label>
        <div>
          <Label>Pay by</Label>
          <Choice label="Pay by" value={method} options={METHODS.filter((m) => m.id !== "original_payment" || money.onlineAvailable)} onChange={(v) => edit(() => setMethod(v))} />
          <p className="mt-3 text-[15px] text-[#5b6b82]">{online ? "Goes back to the customer's card, UPI or bank." : "Pay the customer first, then save it here."}</p>
        </div>
        {!online ? (
          <label className="block">
            <Label>{method === "cash" ? "Receipt number" : "UTR / reference"}</Label>
            <input value={reference} maxLength={120} disabled={loading} onChange={(e) => edit(() => setReference(e.target.value))} className={`${fieldClass} h-14`} />
          </label>
        ) : null}
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading} disabled={!valid}>
          {sure ? (online ? `Yes, send ${inr(n)}` : `Yes, ${inr(n)} is paid`) : online ? `Refund ${inr(n || 0)}` : "Save refund"}
        </PrimaryButton>
        {sure && !loading ? <p className="text-center text-[15px] text-[#5b6b82]">{online ? "This cannot be undone." : "The customer will be told."}</p> : null}
      </form>
    </Sheet>
  );
}

// ── Return and replace ──────────────────────────────────────────────────────

export function ReturnSheet({ type, order, onClose, onDone }: Common & { type: "return" | "exchange" }) {
  const items: any[] = order.items || [];
  const [qty, setQty] = useState<Record<string, number>>(items.length === 1 ? { [items[0].id]: items[0].boxQuantity } : {});
  const [reason, setReason] = useState("damaged");
  const [wants, setWants] = useState("Same item");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const chosen = items.filter((i) => qty[i.id] > 0);

  const save = async () => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/returns", "POST", {
      orderId: order.id,
      type,
      reason,
      orderItemId: chosen.length === 1 ? chosen[0].id : null,
      items: chosen.map((i) => ({ orderItemId: i.id, productName: i.productName, boxQuantity: qty[i.id], pricePerBox: i.pricePerBox, totalPrice: i.pricePerBox * qty[i.id] })),
      notes: notes.trim() || null,
      exchangeVariant: type === "exchange" ? wants.trim() : null,
    });
    setLoading(false);
    if (!r.success) return setError(r.network ? "No connection. Check History before you try again." : r.error || "Not saved.");
    onDone();
    onClose();
  };

  return (
    <Sheet title={type === "exchange" ? "Replace" : "Return"} sub={`#${order.id}`} onClose={onClose}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (chosen.length && !loading) save();
        }}
      >
        <div>
          <Label>Items</Label>
          <ul className="space-y-2">
            {items.map((i) => {
              const on = qty[i.id] > 0;
              return (
                <li key={i.id} className={`rounded-2xl border px-5 py-4 flex items-center gap-4 ${on ? "border-[#08264f]" : "border-[#cfd8e5]"}`}>
                  <label className="flex-1 min-w-0 flex items-center gap-4 cursor-pointer">
                    <input type="checkbox" checked={on} onChange={() => setQty({ ...qty, [i.id]: on ? 0 : i.boxQuantity })} className="w-5 h-5 accent-[#08264f]" />
                    <span className="text-[16px] font-semibold">{i.productName}</span>
                  </label>
                  {on ? (
                    <input
                      type="number"
                      min={1}
                      max={i.boxQuantity}
                      aria-label={`Quantity of ${i.productName}`}
                      value={qty[i.id]}
                      onChange={(e) => setQty({ ...qty, [i.id]: Math.max(1, Math.min(i.boxQuantity, Math.floor(Number(e.target.value)) || 1)) })}
                      className="w-16 h-10 rounded-xl border border-[#cfd8e5] text-center text-[16px] font-bold"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <Label>Reason</Label>
          <Choice label="Reason" value={reason} options={REASON_OPTIONS} onChange={setReason} />
        </div>
        {type === "exchange" ? (
          <label className="block">
            <Label>Send instead</Label>
            <input required value={wants} maxLength={200} onChange={(e) => setWants(e.target.value)} className={`${fieldClass} h-14`} />
          </label>
        ) : null}
        <label className="block">
          <Label>Note</Label>
          <textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className={area} />
        </label>
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading} disabled={!chosen.length}>Save</PrimaryButton>
      </form>
    </Sheet>
  );
}

// ── Complaint ───────────────────────────────────────────────────────────────

const TOPICS = ["Delivery", "Product Quality", "Payment", "Other"].map((id) => ({ id, label: id === "Product Quality" ? "Quality" : id }));

export function NoteSheet({ order, staffName, onClose, onDone }: Common & { staffName: string }) {
  const [note, setNote] = useState("");
  const [category, setCategory] = useState("Delivery");
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/complaints", "POST", { orderId: order.id, note, category, priority: urgent ? "Urgent" : "Medium", status: "Open", createdBy: staffName });
    setLoading(false);
    if (!r.success) return setError(r.error || "Not saved.");
    onDone();
    onClose();
  };

  return (
    <Sheet title="Complaint" sub={order.customerName} onClose={onClose}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim() && !loading) save();
        }}
      >
        <Choice label="About" value={category} options={TOPICS} onChange={setCategory} />
        <label className="block">
          <Label>What happened?</Label>
          <textarea autoFocus rows={5} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={area} />
        </label>
        <label className="flex items-center gap-3 text-[17px] font-bold cursor-pointer">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="w-5 h-5 accent-[#f26522]" /> Urgent
        </label>
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading} disabled={!note.trim()}>Save</PrimaryButton>
      </form>
    </Sheet>
  );
}

// ── Cancel ──────────────────────────────────────────────────────────────────

const CANCEL_REASONS = ["Customer asked", "Out of stock", "Cannot deliver", "Wrong order"].map((id) => ({ id, label: id }));

export function CancelSheet({ order, staffName, onClose, onDone }: Common & { staffName: string }) {
  const [reason, setReason] = useState("Customer asked");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const paid = order.paymentStatus === "Paid" && String(order.paymentMethod).toUpperCase() !== "COD";
  const save = async () => {
    setLoading(true);
    setError("");
    const r = await api(`/api/help/orders/${encodeURIComponent(order.id)}/cancel`, "POST", { reason, staffName });
    setLoading(false);
    onDone();
    if (r.success) onClose();
    else setError(r.error || "Not cancelled.");
  };
  return (
    <Sheet title="Cancel order" sub={`${order.customerName} · ${inr(order.total)}`} onClose={onClose}>
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (!loading) save(); }}>
        <div><Label>Reason</Label><Choice label="Reason" value={reason} options={CANCEL_REASONS} onChange={setReason} /></div>
        <p className="text-[16px] text-[#5b6b82]">{paid ? "What the customer paid online goes back to them. This cannot be undone." : "This cannot be undone."}</p>
        <ErrorLine>{error}</ErrorLine>
        <PrimaryButton loading={loading}>{paid ? "Cancel and refund" : "Cancel order"}</PrimaryButton>
      </form>
    </Sheet>
  );
}
