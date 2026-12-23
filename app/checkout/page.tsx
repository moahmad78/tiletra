"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Banknote, CreditCard, MapPin, Plus, ShoppingCart, Truck, UserRound } from "lucide-react";
import { toast } from "sonner";
import ShopPage from "@/components/fresh/ShopPage";
import { Brand, EmptyNote, Heading, Road } from "@/components/fresh/parts";
import AddressForm, { addressLine } from "@/components/fresh/AddressForm";
import Bill, { Coupon } from "@/components/fresh/checkout/Bill";
import TimePicker, { SOONEST, timeText, type DeliveryTime } from "@/components/fresh/checkout/TimePicker";
import { checkCoupon, usePlaceOrder } from "@/components/fresh/checkout/use-place-order";
import InAppBrowserBanner from "@/components/InAppBrowserBanner";
import { useAuthHydrated, useAuthStore, type AuthIntent, type CustomerAddress } from "@/lib/auth-store";
import { useCartStore } from "@/lib/cart-store";
import { useMounted } from "@/components/fresh/CartControl";
import { rs } from "@/lib/money";

const PAYS: [string, string][] = [["upi", "UPI"], ["gpay", "Google Pay"], ["phonepe", "PhonePe"], ["paytm", "Paytm"], ["visa", "Visa"], ["mastercard", "Mastercard"], ["rupay", "RuPay"]];
const same = (a: CustomerAddress, b: CustomerAddress) => a.id === b.id || (a.line1 === b.line1 && a.pincode === b.pincode && a.name === b.name && a.phone === b.phone);

function Checkout() {
  const router = useRouter();
  const direct = useSearchParams().get("mode") === "direct";
  const ready = useAuthHydrated();
  const mounted = useMounted();
  const { user, isAuthenticated, openLoginModal } = useAuthStore();
  const { items: cart, buyNowItem, clearCart, clearBuyNowItem, refreshLines } = useCartStore();
  const now = direct ? buyNowItem : null;
  const items = now ? [now] : cart;

  const [step, setStep] = useState<"address" | "payment">("address");
  const [picked, setPicked] = useState<CustomerAddress | null>(null);
  const [form, setForm] = useState<CustomerAddress | "new" | null>(null);
  const [time, setTime] = useState<DeliveryTime>(SOONEST);
  const [coupon, setCoupon] = useState({ code: "", discount: 0 });
  const [pay, setPay] = useState<"online" | "cod">("online");
  const [placed, setPlaced] = useState(false);

  const saved = user?.addresses ?? [];
  const address = (picked && saved.find((a) => same(a, picked))) || saved.find((a) => a.isDefault) || saved[0] || null;
  const intent: AuthIntent = now ? { type: "buy_now", data: { productId: now.product.id, variantId: now.variant.id, quantity: now.quantity } } : { type: "checkout" };

  const { place, busy, subtotal, total } = usePlaceOrder({
    items, address, time, coupon: coupon.code, discount: coupon.discount, loginIntent: intent,
    onPlaced: () => { setPlaced(true); if (now) clearBuyNowItem(); else clearCart(); },
  });

  // A coupon depends on what is being bought, so it is checked again when that changes.
  const basket = items.map((i) => `${i.variant.id}:${i.quantity}`).join();
  useEffect(() => { setCoupon({ code: "", discount: 0 }); }, [basket]);
  useEffect(() => { if (mounted) void refreshLines(); }, [mounted, refreshLines]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step, form]);

  if (!ready || !mounted || placed) return <div className="f-wait" role="status">{placed ? "Placing your order" : "Loading"}</div>;
  if (!items.length) return <EmptyNote icon={<ShoppingCart className="f-i" />} title="Your cart is empty" text="Find something you like." href="/shop" action="Shop now" />;
  if (!isAuthenticated || !user) {
    return (
      <div className="f-empty f-card">
        <span className="f-big"><UserRound className="f-i" /></span>
        <h1 className="f-t">Log in to order</h1>
        <p>Your cart is saved.</p>
        <button type="button" className="f-cta" onClick={() => openLoginModal(intent)}>Log in</button>
      </div>
    );
  }

  const back = () => {
    if (form && saved.length) return setForm(null);
    if (step === "payment") return setStep("address");
    router.push(now ? `/product/${now.product.slug}` : "/cart");
  };
  const applyCoupon = async (code: string) => {
    const r = await checkCoupon(items, code);
    if ("error" in r) { toast.error(r.error); return false; }
    setCoupon({ code, discount: r.discount });
    return true;
  };
  const editing = form ?? (step === "address" && !saved.length ? "new" : null);
  const arrives = timeText(time.deliverySlot);

  return (
    <>
      <InAppBrowserBanner context="checkout" />
      <button type="button" className="f-back" onClick={back}><ArrowLeft className="f-i" />Back</button>
      <div className="f-steps">
        <Road at={step === "address" ? 0.04 : 0.55} />
        <div><b>Address</b><b className={step === "address" ? "f-off" : undefined}>Payment</b><b className="f-off">Done</b></div>
      </div>
      <div className="f-split">
        {editing ? (
          <AddressForm
            key={editing === "new" ? "new" : editing.id}
            address={editing === "new" ? undefined : editing}
            onSaved={(a) => { setPicked(a); setForm(null); }}
            onCancel={saved.length ? () => setForm(null) : undefined}
          />
        ) : step === "address" ? (
          <div>
            <Heading title="Deliver to" />
            <div className="f-opts" role="radiogroup" aria-label="Address">
              {saved.map((a) => (
                <div key={a.id} className="f-optrow">
                  <button type="button" className="f-opt" role="radio" aria-checked={a === address} onClick={() => setPicked(a)}>
                    <i /><span className="f-g"><b>{a.label}</b><small>{addressLine(a)}</small></span>
                  </button>
                  <button type="button" className="f-lnk" aria-label={`Edit ${a.label}`} onClick={() => setForm(a)}>Edit</button>
                </div>
              ))}
            </div>
            <button type="button" className="f-cta f-ghost f-w100 f-mt" onClick={() => setForm("new")}><Plus className="f-i" />New address</button>
            <h2 className="f-mt2">When</h2>
            <TimePicker value={time} onChange={setTime} />
          </div>
        ) : (
          <div>
            <Heading title="Pay with" />
            <div className="f-opts" role="radiogroup" aria-label="Payment">
              <button type="button" className="f-opt" role="radio" aria-checked={pay === "online"} onClick={() => setPay("online")}>
                <i /><span className="f-g"><b>Online</b><small>UPI, card or net banking</small><span className="f-pays">{PAYS.map(([n, alt]) => <Brand key={n} name={n} alt={alt} />)}</span></span><CreditCard className="f-i" />
              </button>
              <button type="button" className="f-opt" role="radio" aria-checked={pay === "cod"} onClick={() => setPay("cod")}>
                <i /><span className="f-g"><b>Cash on delivery</b><small>Pay when it arrives</small></span><Banknote className="f-i" />
              </button>
            </div>
            {address && <div className="f-card f-to"><span><MapPin className="f-i" /></span><div className="f-g"><b>{address.label}</b><small>{addressLine(address)}</small></div><button type="button" className="f-lnk" onClick={() => setStep("address")}>Change</button></div>}
            <div className="f-card f-to"><span><Truck className="f-i" /></span><div className="f-g"><b>{arrives}</b><small>Delivery time</small></div><button type="button" className="f-lnk" onClick={() => setStep("address")}>Change</button></div>
          </div>
        )}
        <Bill
          items={items} subtotal={subtotal} discount={coupon.discount} arrives={arrives} listItems
          coupon={<Coupon code={coupon.code} onApply={applyCoupon} onRemove={() => setCoupon({ code: "", discount: 0 })} />}
          action={editing ? null : step === "address"
            ? <button type="button" className="f-cta f-w100" disabled={!address} onClick={() => setStep("payment")}>Continue</button>
            : <button type="button" className="f-cta f-w100" disabled={busy} onClick={() => place(pay)}>{busy ? "Please wait" : pay === "online" ? `Pay ${rs(total)}` : "Place order"}</button>}
          note={step === "payment" && !editing && <p className="f-tiny">By ordering, you accept our <Link href="/terms">Terms</Link> and <Link href="/returns-policy">Returns</Link>.</p>}
        />
      </div>
    </>
  );
}

export default function CheckoutPage() {
  return (
    <ShopPage page="checkout">
      <Suspense fallback={<div className="f-wait" role="status">Loading</div>}><Checkout /></Suspense>
    </ShopPage>
  );
}
