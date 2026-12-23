"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSocket } from "@/lib/socket";
import ShopPage from "@/components/fresh/ShopPage";
import { Road } from "@/components/fresh/parts";
import { timeText } from "@/components/fresh/checkout/TimePicker";
import { rs } from "@/lib/money";

function Done() {
  const q = useSearchParams();
  // Never invent an order number: a wrong one would send the customer to support with someone else's order.
  const id = q.get("orderId") || "";
  const total = q.get("total");
  const to = q.get("to");
  const [status, setStatus] = useState("");
  useSocket(id ? `order:${id}` : null, {
    "order-status-updated": (d: { orderStatus?: string }) => { if (d?.orderStatus) setStatus(d.orderStatus); },
  });
  return (
    <div className="f-empty f-card f-done">
      <Road at={1} />
      <h1 className="f-t">Order placed</h1>
      <p>{id || "You will find it in your orders."}</p>
      <dl className="f-spec">
        {total && <><dt>Total</dt><dd>{rs(total)}</dd></>}
        <dt>Payment</dt><dd>{q.get("method") === "cod" ? "Cash on delivery" : "Paid online"}</dd>
        {to && <><dt>Deliver to</dt><dd>{to}</dd></>}
        <dt>Arrives</dt><dd>{timeText(q.get("isScheduled") === "true" ? q.get("slot") : null)}</dd>
        {status && <><dt>Status</dt><dd role="status">{status}</dd></>}
      </dl>
      <Link className="f-cta f-w100" href={id ? `/account/orders/${encodeURIComponent(id.toLowerCase())}` : "/account/orders"}>Track order</Link>
      <Link className="f-cta f-ghost f-w100" href="/shop">Keep shopping</Link>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <ShopPage page="done">
      <Suspense fallback={<div className="f-wait" role="status">Loading</div>}><Done /></Suspense>
    </ShopPage>
  );
}
