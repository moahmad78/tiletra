"use client";

import { useState, type ReactNode } from "react";
import { CartLine } from "@/components/fresh/CartLines";
import type { CartItem } from "@/lib/cart-store";
import { rs } from "@/lib/money";

/** "Have a coupon?" is plain text until it is tapped. */
export function Coupon({ code, onApply, onRemove }: { code: string; onApply: (code: string) => Promise<boolean>; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  if (code) {
    return (
      <p className="f-cpn f-cpnon"><b>{code}</b> applied <button type="button" className="f-lnk" onClick={onRemove}>Remove</button></p>
    );
  }
  if (!open) {
    return <div className="f-cpn"><button type="button" className="f-lnk" onClick={() => setOpen(true)}>Have a coupon?</button></div>;
  }
  return (
    <form
      className="f-cpn"
      onSubmit={async (e) => {
        e.preventDefault();
        const c = text.trim().toUpperCase();
        if (!c || busy) return;
        setBusy(true);
        if (await onApply(c)) { setOpen(false); setText(""); }
        setBusy(false);
      }}
    >
      <div className="f-coup">
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter coupon code" aria-label="Coupon code" autoComplete="off" />
        <button className="f-lnk" disabled={busy || !text.trim()}>{busy ? "Checking" : "Apply"}</button>
      </div>
    </form>
  );
}

export default function Bill({ items, subtotal, discount = 0, arrives = "Soonest", listItems = false, coupon, action, note }: {
  items: CartItem[]; subtotal: number; discount?: number; arrives?: string; listItems?: boolean; coupon?: ReactNode; action?: ReactNode; note?: ReactNode;
}) {
  return (
    <aside className="f-card f-bill">
      <h2>Bill</h2>
      {listItems && items.map((i) => <CartLine key={i.variant.id} item={i} />)}
      <dl>
        <dt>Items</dt><dd>{rs(subtotal)}</dd>
        {discount > 0 && <><dt>Coupon</dt><dd className="f-ok">−{rs(discount)}</dd></>}
        <dt>Delivery</dt><dd className="f-ok">Free</dd>
        <dt>GST</dt><dd>Included</dd>
        <dt>Arrives</dt><dd>{arrives}</dd>
      </dl>
      <dl className="f-sum"><dt>Total</dt><dd>{rs(Math.max(0, subtotal - discount))}</dd></dl>
      {coupon}
      {action}
      {note}
    </aside>
  );
}
