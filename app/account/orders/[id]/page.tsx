"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, MapPin, Package, Truck } from "lucide-react";
import { toast } from "sonner";
import { LoginNote } from "@/components/fresh/account/AccountPage";
import { EmptyNote, Road, Sheet } from "@/components/fresh/parts";
import { useMyOrders } from "@/components/fresh/account/use-my-orders";
import { timeText } from "@/components/fresh/checkout/TimePicker";
import OrderInvoiceModal from "@/components/orders/OrderInvoiceModal";
import WriteReviewModal from "@/components/reviews/WriteReviewModal";
import { SafeImage } from "@/components/ui/SafeImage";
import { cancelOrder } from "@/lib/actions/orders";
import { useAuthHydrated, useAuthStore } from "@/lib/auth-store";
import { canCancel, dateTime, stageOf, STEPS } from "@/lib/order-stage";
import { rs } from "@/lib/money";

function addressText(a: unknown): string {
  if (typeof a === "string") return a;
  const x = (a ?? {}) as Record<string, string | undefined>;
  const parts = [x.houseNumber, x.buildingName, x.street || x.line1, x.area || x.line2, x.city].filter((v, i, l) => v && l.indexOf(v) === i);
  return `${parts.join(", ")} ${x.pincode || x.postalCode || ""}`.trim();
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  // Site addresses are lower case, order numbers are not.
  const wanted = decodeURIComponent(use(params).id).toLowerCase();
  const { orders, reload } = useMyOrders();
  const ready = useAuthHydrated();
  const user = useAuthStore((s) => s.user);
  const [bill, setBill] = useState(false);
  const [review, setReview] = useState<{ id: string; name: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!ready) return <div className="f-wait" role="status">Loading</div>;
  if (!user) return <LoginNote text="Log in to see this order." />;
  if (!orders) return <div className="f-wait" role="status">Loading your order</div>;
  const order = orders.find((o) => o.id.toLowerCase() === wanted);
  if (!order) return <EmptyNote icon={<Package className="f-i" />} title="Order not found" text="It may belong to another account." href="/account/orders" action="See my orders" />;

  const id = order.id;
  const stage = stageOf(order.orderStatus);
  const times = [order.createdAt, order.confirmedAt, null, null, order.deliveredAt];
  const cancel = async () => {
    setBusy(true);
    try {
      const r = await cancelOrder({ orderId: id, reason: "Cancelled by customer on the website", cancelledBy: "customer", userId: user.id });
      if (r.success) { toast.success("Order cancelled"); await reload(); } else toast.error(r.error || "Could not cancel the order.");
    } catch { toast.error("Could not cancel the order. Please try again."); }
    finally { setBusy(false); setAsking(false); }
  };

  return (
    <>
      <Link className="f-back" href="/account/orders"><ArrowLeft className="f-i" />Orders</Link>
      <div className="f-split f-gapt">
        <div>
          <div className="f-card f-trk">
            <small className="f-mut">{order.id}</small>
            <h1 className="f-t" role="status">{stage.text}</h1>
            <p className="f-mut">{stage.note}</p>
            {stage.step >= 0 && (
              <>
                <Road at={stage.at} />
                <ol>
                  {STEPS.map((s, i) => (
                    <li key={s} className={i < stage.step || (stage.step === 4 && i === 4) ? "f-y" : i === stage.step ? "f-now" : ""} aria-current={i === stage.step ? "step" : undefined}>
                      <b>{s}</b><small>{i <= stage.step && times[i] ? dateTime(times[i]!) : ""}</small>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {order.trackingNumber && <p className="f-mut">{order.courierName || "Courier"}: <b>{order.trackingNumber}</b></p>}
            {order.refundStatus && <p className="f-mut">Refund: <b>{order.refundStatus === "processed" ? "Done" : order.refundStatus === "partially_refunded" ? "Part paid back" : order.refundStatus === "failed" ? "Please contact us" : "On its way"}</b></p>}
          </div>
          {stage.step >= 0 && stage.step < 4 && <div className="f-card f-to"><span><Truck className="f-i" /></span><div className="f-g"><b>{timeText(order.isScheduled ? order.deliverySlot : null)}</b><small>Delivery time</small></div></div>}
          <div className="f-card f-to"><span><MapPin className="f-i" /></span><div className="f-g"><b>{order.deliveryName || order.customerName}</b><small>{addressText(order.shippingAddress)}</small></div></div>
        </div>
        <aside className="f-card f-bill">
          <h2>Items</h2>
          {order.items.map((i) => (
            <div key={i.id} className="f-ln">
              <SafeImage src={i.image} variantSize={400} alt="" width={52} height={52} />
              <div className="f-g">
                <b>{i.productName}</b><small>{i.boxQuantity} × {rs(i.pricePerBox)}</small>
                {stage.step === 4 && i.productId && <button type="button" className="f-lnk" onClick={() => setReview({ id: i.productId!, name: i.productName })}>Rate this item</button>}
              </div>
              <b className="f-num">{rs(i.totalPrice)}</b>
            </div>
          ))}
          <dl>
            <dt>Items</dt><dd>{rs(order.subtotal)}</dd>
            {order.discount > 0 && <><dt>Coupon</dt><dd className="f-ok">−{rs(order.discount)}</dd></>}
            <dt>Delivery</dt><dd className={order.deliveryFee ? undefined : "f-ok"}>{order.deliveryFee ? rs(order.deliveryFee) : "Free"}</dd>
            <dt>Payment</dt><dd>{order.paymentMethod === "COD" ? "Cash on delivery" : order.paymentStatus === "Pending" ? "Payment pending" : "Paid online"}</dd>
          </dl>
          <dl className="f-sum"><dt>Total</dt><dd>{rs(order.total)}</dd></dl>
          <Link className="f-cta f-w100" href={`/contact?order=${encodeURIComponent(order.id)}`}>Get help</Link>
          <button type="button" className="f-cta f-ghost f-w100" onClick={() => setBill(true)}><FileText className="f-i" />Download bill</button>
          {canCancel(order) && <button type="button" className="f-lnk f-del f-cancel" onClick={() => setAsking(true)}>Cancel order</button>}
        </aside>
      </div>

      <OrderInvoiceModal order={order} isOpen={bill} onClose={() => setBill(false)} />
      {review && <WriteReviewModal isOpen productId={review.id} productName={review.name} orderId={order.id} onClose={() => setReview(null)} />}
      <Sheet open={asking} onClose={() => setAsking(false)} label="Cancel this order?" className="f-out" plain>
        <h1 className="f-t">Cancel this order?</h1>
        <p className="f-mut">{order.paymentStatus === "Paid" ? "Your money goes back to where you paid from." : order.id}</p>
        <div className="f-buy">
          <button type="button" className="f-cta f-ghost" onClick={() => setAsking(false)}>Keep it</button>
          <button type="button" className="f-cta f-outyes" disabled={busy} onClick={cancel}>{busy ? "Please wait" : "Cancel order"}</button>
        </div>
      </Sheet>
    </>
  );
}
