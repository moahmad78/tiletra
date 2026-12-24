"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileText, MapPin, Phone, Search } from "lucide-react";
import { toast } from "sonner";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import {
  getVendorAutoAcceptStatus,
  getVendorOrders,
  rejectVendorOrder,
  toggleVendorAutoAcceptOrders,
  updateVendorFulfillmentBulk,
  updateVendorFulfillmentStatus,
} from "@/lib/actions/vendor";
import { broadcastLiveEvent, useLiveSync } from "@/lib/live-sync";
import InvoiceModal from "@/components/admin/InvoiceModal";
import { rupees } from "@/components/vendor/parts";
import { orderState, type OrderStep } from "@/components/vendor/order-state";

type Order = Awaited<ReturnType<typeof getVendorOrders>>[number] & Record<string, any>;
type Move = { status: string; label: string };

const TABS: Array<{ id: "all" | OrderStep; label: string }> = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "accepted", label: "Accepted" },
  { id: "sent", label: "On the way" },
  { id: "done", label: "Delivered" },
  { id: "closed", label: "Closed" },
];
const WHY = ["Out of stock", "Cannot deliver there", "Price has changed", "Shop is closed"];
const isCash = (o: Order) => /cod|cash/i.test(o.parentOrder?.paymentMethod || "");
const byRider = (o: Order) => o.deliveryMethod === "platform";

/** The next steps the shop itself takes. IntriHub's rider does the rest of a "platform" order. */
function nextMoves(o: Order): Move[] {
  const s = orderState(o.fulfillmentStatus);
  if (s.step === "new") return [{ status: "confirmed", label: "Accept" }];
  if (s.step === "accepted") {
    if (byRider(o)) return s.ready ? [] : [{ status: "ready_for_pickup", label: "Mark packed" }];
    return s.ready ? [{ status: "dispatched", label: "Send out" }] : [{ status: "dispatched", label: "Send out" }, { status: "ready_for_pickup", label: "Mark packed" }];
  }
  if (s.step === "sent" && !byRider(o)) return s.out ? [{ status: "delivered", label: "Delivered" }] : [{ status: "delivered", label: "Delivered" }, { status: "out_for_delivery", label: "Out for delivery" }];
  return [];
}

export default function VendorOrdersPage() {
  const { vendor } = useEffectiveVendor();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("all");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [ask, setAsk] = useState<{ kind: "send" | "done" | "reject"; order: Order } | null>(null);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [cash, setCash] = useState(true);
  const [why, setWhy] = useState(WHY[0]);
  const [bill, setBill] = useState<any | null>(null);

  const load = async () => {
    if (!vendor?.id) return;
    try {
      const [rows, a] = await Promise.all([getVendorOrders(vendor.id), getVendorAutoAcceptStatus(vendor.id).catch(() => null)]);
      setOrders(rows as Order[]);
      if (typeof a?.autoAcceptOrders === "boolean") setAuto(a.autoAcceptOrders);
    } catch (e) {
      console.error("Error loading vendor orders:", e);
      setOrders((o) => o || []);
    }
  };
  useLiveSync({ eventTypes: ["order:new", "order:status-updated", "data:refresh"], onSync: load, pollIntervalMs: 15000, enableFocusRefresh: true });

  // A new-order alert or the home screen opens one order directly.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (asked.current === null) asked.current = new URLSearchParams(window.location.search).get("order") || "";
    const hit = asked.current && orders?.find((o) => o.orderId === asked.current);
    if (!hit) return;
    asked.current = "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the order named in the address once
    setOpen(hit.id);
    setTimeout(() => document.getElementById(hit.id)?.scrollIntoView({ block: "center" }), 60);
  }, [orders]);

  const finish = (r: { success: boolean; error?: string; message?: string }, said: string) => {
    if (r.success) {
      toast.success(said);
      broadcastLiveEvent("order:status-updated", {});
      setAsk(null);
    } else toast.error(r.error || "Could not save. Please try again.");
    load();
  };
  const move = async (o: Order, status: string, extra: { tracking?: string; carrier?: string; paid?: boolean } = {}) => {
    setBusy(true);
    const r: any = await updateVendorFulfillmentStatus(o.id, vendor!.id!, status, extra.tracking, extra.carrier, extra.paid).catch(() => ({ success: false }));
    setBusy(false);
    finish(r, `${o.orderId}: ${orderState(status).label}`);
  };
  const start = (o: Order, m: Move) => {
    if (m.status === "dispatched") {
      setCarrier(o.courierName || "Own delivery");
      setTracking(o.trackingNumber || "");
      setAsk({ kind: "send", order: o });
    } else if (m.status === "delivered") {
      setCash(true);
      setAsk({ kind: "done", order: o });
    } else move(o, m.status);
  };
  const reject = async () => {
    setBusy(true);
    const r = await rejectVendorOrder(ask!.order.id, vendor!.id!, why).catch(() => ({ success: false as const, error: "" }));
    setBusy(false);
    finish(r, "Order rejected");
  };
  const flipAuto = async () => {
    const next = !auto;
    setAuto(next);
    const r = await toggleVendorAutoAcceptOrders(vendor!.id!, next).catch(() => null);
    if (r?.success) return void toast.success(next ? "New orders are accepted for you" : "You accept each order yourself");
    setAuto(!next);
    toast.error("Could not save. Please try again.");
  };

  const q = find.trim().toLowerCase();
  const found = (orders || []).filter((o) => !q || `${o.orderId} ${o.parentOrder?.customerName || ""} ${o.parentOrder?.customerPhone || ""}`.toLowerCase().includes(q));
  const list = found.filter((o) => tab === "all" || orderState(o.fulfillmentStatus).step === tab);

  // Many at once: only the steps that need no further question.
  const chosen = (orders || []).filter((o) => picked.includes(o.id));
  const canMove = (status: string) => chosen.filter((o) => nextMoves(o).some((m) => m.status === status));
  const moveMany = async (status: string) => {
    setBusy(true);
    const rows = canMove(status);
    // Accepting one by one starts each order's packing time.
    const r: any = status === "confirmed"
      ? { success: (await Promise.all(rows.map((o) => updateVendorFulfillmentStatus(o.id, vendor!.id!, status)))).every((x: any) => x.success), error: "Some orders could not be accepted" }
      : await updateVendorFulfillmentBulk(rows.map((o) => o.id), vendor!.id!, status).catch(() => ({ success: false }));
    setBusy(false);
    setPicked([]);
    finish(r, `${rows.length} ${rows.length === 1 ? "order" : "orders"}: ${orderState(status).label}`);
  };

  return (
    <div className="v-gap">
      <div className="v-top">
        <h1>Orders</h1>
        <label className="v-row text-[15px]"><input type="checkbox" className="w-5 h-5 accent-[#08264f]" checked={auto} onChange={flipAuto} /> Accept new orders for me</label>
      </div>
      <div className="v-row justify-between">
        <div className="v-chips">
          {TABS.map((t) => {
            const n = t.id === "new" ? (orders || []).filter((o) => orderState(o.fulfillmentStatus).step === "new").length : 0;
            return <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}{n ? ` ${n}` : ""}</button>;
          })}
        </div>
        <label className="v-find"><Search size={18} /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by order or customer" aria-label="Search by order or customer" /></label>
      </div>

      {picked.length > 0 && (
        <div className="v-note sticky top-[84px] z-20">
          {picked.length} chosen
          <div className="v-row ml-auto">
            {[["confirmed", "Accept"], ["ready_for_pickup", "Mark packed"], ["dispatched", "Send out"]].map(([status, label]) => canMove(status).length > 0 && (
              <button key={status} type="button" disabled={busy} className="v-btn small !ml-0" onClick={() => moveMany(status)}>{label} {canMove(status).length}</button>
            ))}
            <button type="button" className="v-link" onClick={() => setPicked([])}>Clear</button>
          </div>
        </div>
      )}

      {!orders ? <p className="v-card v-empty">Loading</p> : list.length === 0 ? (
        <div className="v-card v-empty"><b>No orders here</b>{orders.length === 0 ? "New orders will show here with a sound." : "Try another tab or search."}</div>
      ) : (
        <div>
          {list.map((o) => {
            const state = orderState(o.fulfillmentStatus);
            const p: any = o.parentOrder;
            const to: any = p?.shippingAddress || {};
            const items: any[] = p?.items || [];
            const isOpen = open === o.id;
            const place = [to.street || to.line1 || to.address, to.landmark, to.city, to.state, to.pincode].filter(Boolean).join(", ");
            const phone = String(p?.customerPhone || "").replace(/[^+\d]/g, "");
            return (
              <article key={o.id} id={o.id} className="v-card v-order">
                <div className="v-row justify-between">
                  <label className="v-row"><input type="checkbox" className="w-5 h-5 accent-[#08264f]" checked={picked.includes(o.id)} onChange={() => setPicked((x) => (x.includes(o.id) ? x.filter((id) => id !== o.id) : [...x, o.id]))} aria-label={`Choose order ${o.orderId}`} /><b className="font-semibold">{o.orderId}</b></label>
                  <span className={`v-pill ${state.tone}`}>{state.label}</span>
                </div>
                {(isOpen ? items : items.slice(0, 2)).map((it) => (
                  <div key={it.id} className="v-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="v-pic" src={it.image || "/placeholders/product.svg"} alt="" />
                    <div className="v-name"><b>{it.productName}</b><span>{it.variant && it.variant !== "Standard" ? `${it.variant} · ` : ""}Qty {it.boxQuantity}</span></div>
                  </div>
                ))}
                {!isOpen && items.length > 2 && <button type="button" className="v-link mt-3" onClick={() => setOpen(o.id)}>{items.length - 2} more</button>}
                {isOpen && (
                  <dl>
                    <div><dt>Deliver to</dt><dd>{p?.customerName}<br />{place || "Address not given"}</dd></div>
                    <div><dt>Payment</dt><dd>{isCash(o) ? "Cash on delivery" : "Paid online"}{isCash(o) && (o.paymentCollected ? ", collected" : ", to collect")}<br />Order value {rupees(o.subtotal)}</dd></div>
                    <div><dt>Delivery</dt><dd>{byRider(o) ? "IntriHub rider" : "Your own delivery"}{p?.isScheduled && p?.deliverySlot ? <><br />{p.deliverySlot}</> : null}{o.courierName ? <><br />{o.courierName}{o.trackingNumber ? `, ${o.trackingNumber}` : ""}</> : null}</dd></div>
                    {o.cancelReason && <div><dt>Why it was closed</dt><dd>{o.cancelReason}</dd></div>}
                  </dl>
                )}
                <div className="v-row justify-between mt-4 pt-4 border-t border-[#e3e9f2]">
                  <div><b className="font-semibold text-[18px]">{rupees(o.vendorPayoutAmount)}</b> <span className="text-[#5b6b82] text-[15px]">for you · {new Date(o.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></div>
                  <div className="v-row max-md:w-full">
                    {nextMoves(o).map((m, i) => <button key={m.status} type="button" disabled={busy} className={`v-btn small ${i === 0 ? "main" : ""}`} onClick={() => start(o, m)}>{m.label}</button>)}
                    {state.step === "new" && <button type="button" disabled={busy} className="v-btn small red" onClick={() => { setWhy(WHY[0]); setAsk({ kind: "reject", order: o }); }}>Reject</button>}
                    {state.ready && byRider(o) && <span className="v-pill">Waiting for the rider</span>}
                    {phone && state.step !== "closed" && <a className="vp-icon" href={`tel:${phone}`} aria-label={`Call ${p?.customerName || "the customer"}`} title="Call the customer"><Phone size={18} /></a>}
                    {place && state.step !== "closed" && <a className="vp-icon" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`} target="_blank" rel="noopener" aria-label="Open the address in maps" title="Open in maps"><MapPin size={18} /></a>}
                    <button type="button" className="vp-icon" aria-label="Invoice" title="Invoice" onClick={() => setBill(p || o)}><FileText size={18} /></button>
                    <button type="button" className="vp-icon" aria-expanded={isOpen} aria-label={isOpen ? "Hide details" : "Show details"} onClick={() => setOpen(isOpen ? null : o.id)}>{isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {ask && (
        <div className="v-sheet" role="dialog" aria-modal="true" aria-label={ask.order.orderId}>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (ask.kind === "send") move(ask.order, "dispatched", { tracking, carrier });
            else if (ask.kind === "done") move(ask.order, "delivered", isCash(ask.order) ? { paid: cash } : {});
            else reject();
          }}>
            <div className="bg-white rounded-[22px] max-md:rounded-b-none w-[440px] max-w-[100vw] p-6 v-gap">
              <h2>{ask.kind === "send" ? "Send out this order" : ask.kind === "done" ? "Is it delivered?" : "Why are you rejecting it?"}</h2>
              {ask.kind === "send" && <>
                <label className="v-field">Who is taking it<input value={carrier} onChange={(e) => setCarrier(e.target.value)} required maxLength={80} /></label>
                <label className="v-field">Vehicle, driver or tracking number<input value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} /></label>
              </>}
              {ask.kind === "done" && (isCash(ask.order)
                ? <label className="v-row"><input type="checkbox" className="w-5 h-5 accent-[#08264f]" checked={cash} onChange={(e) => setCash(e.target.checked)} /> I have collected the cash</label>
                : <p>The customer will get a message that the order has arrived.</p>)}
              {ask.kind === "reject" && <div className="v-row">{WHY.map((x) => <label key={x} className="v-row w-full"><input type="radio" name="why" className="w-5 h-5 accent-[#08264f]" checked={why === x} onChange={() => setWhy(x)} /> {x}</label>)}</div>}
              <div className="v-row justify-end">
                <button type="button" className="v-btn" onClick={() => setAsk(null)}>Back</button>
                <button type="submit" disabled={busy} className={`v-btn ${ask.kind === "reject" ? "red" : "main"}`}>{ask.kind === "send" ? "Send out" : ask.kind === "done" ? "Yes, delivered" : "Reject order"}</button>
              </div>
            </div>
          </form>
        </div>
      )}
      {bill && <InvoiceModal order={bill} isOpen onClose={() => setBill(null)} />}
    </div>
  );
}
