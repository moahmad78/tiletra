"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthStore, type AuthIntent, type CustomerAddress } from "@/lib/auth-store";
import { lineTotal, lineUnitPrice, type CartItem } from "@/lib/cart-store";
import { detectInAppBrowser, openInSystemBrowser } from "@/lib/in-app-browser";
import type { DeliveryTime } from "@/components/fresh/checkout/TimePicker";
import { choiceOf } from "@/components/fresh/CartLines";
import { realPhone } from "@/lib/phone";

const RAZORPAY = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpay(): Promise<boolean> {
  return new Promise((done) => {
    if ((window as any).Razorpay) return done(true);
    const old = document.getElementById("razorpay-checkout-script");
    // A script that failed before never fires again, so it is replaced.
    if (old?.dataset.failed) old.remove();
    else if (old) {
      old.addEventListener("load", () => done(true), { once: true });
      old.addEventListener("error", () => done(false), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.id = "razorpay-checkout-script";
    s.src = RAZORPAY;
    s.onload = () => done(true);
    s.onerror = () => { s.dataset.failed = "1"; done(false); };
    document.body.appendChild(s);
  });
}

const forPayment = (items: CartItem[]) => items.map((i) => ({ productId: i.product.id, variantId: i.variant.id, quantity: i.quantity, pricePerBox: i.variant.pricePerBox }));

const askServer = (items: CartItem[], couponCode?: string) =>
  fetch("/api/checkout-v2/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: forPayment(items), couponCode }) });

/** Returns the rupees taken off, or an error text. The server works the discount out. */
export async function checkCoupon(items: CartItem[], code: string): Promise<{ discount: number } | { error: string }> {
  try {
    const j = await (await askServer(items, code)).json();
    if (j.requiresLogin) return { error: "Please log in to use a coupon." };
    const discount = Number(j.breakdown?.discount) || 0;
    return discount > 0 ? { discount } : { error: j.error || "This coupon does not work for this order." };
  } catch {
    return { error: "Could not check the coupon. Please try again." };
  }
}

/** Places the order: cash on delivery directly, online after Razorpay takes the money and the server has checked it. */
export function usePlaceOrder({ items, address, time, coupon, discount, loginIntent, onPlaced }: {
  items: CartItem[]; address: CustomerAddress | null; time: DeliveryTime; coupon: string; discount: number; loginIntent: AuthIntent; onPlaced: () => void;
}) {
  const { user, isAuthenticated, openLoginModal } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [orderId] = useState(() => `IH-${Math.floor(100000 + Math.random() * 900000)}`);
  const subtotal = items.reduce((n, i) => n + lineTotal(i), 0);
  const total = Math.max(1, subtotal - discount);

  useEffect(() => { void loadRazorpay(); }, []);

  const work = (on: boolean) => { busyRef.current = on; setBusy(on); };

  const save = async (method: "Online" | "COD", paid?: { orderId: string; paymentId: string; signature: string }) => {
    if (!address) throw new Error("Please choose an address.");
    const phone = realPhone(address.phone) || realPhone(user?.phone);
    const { createOrder } = await import("@/lib/actions/orders");
    const res = await createOrder({
      id: orderId,
      userId: user?.id,
      customerName: address.name?.trim() || user?.name || "Customer",
      customerPhone: phone,
      customerEmail: user?.email && !user.email.endsWith("@local.dev") ? user.email : "customer@intrihub.com",
      shippingAddress: {
        fullName: address.name || user?.name || "Customer",
        phone,
        street: [address.line1, address.line2].filter(Boolean).join(", "),
        city: address.city || "Bangalore",
        state: address.state || "Karnataka",
        pincode: address.pincode,
        landmark: address.landmark,
        label: address.label,
        deliveryInstructions: address.deliveryInstructions,
      } as any,
      items: items.map((i) => ({
        productId: i.product.id,
        productName: i.product.name,
        variantId: i.variant.id,
        variantDetails: choiceOf(i),
        boxQuantity: i.quantity,
        pricePerBox: lineUnitPrice(i),
        totalPrice: lineTotal(i),
        image: i.variant.image || i.product.images[0] || "/placeholders/product.svg",
      })),
      subtotal,
      deliveryFee: 0,
      discount,
      couponCode: coupon || undefined,
      total,
      paymentStatus: paid ? "Paid" : "Pending",
      paymentMethod: method,
      codConfirmed: method === "COD",
      paymentId: paid?.paymentId || `cod_ref_${Date.now().toString().slice(-6)}`,
      razorpayOrderId: paid?.orderId,
      razorpayPaymentId: paid?.paymentId,
      razorpaySignature: paid?.signature,
      isScheduled: time.isScheduled,
      scheduledFor: time.scheduledFor || undefined,
      slotId: time.slotId || undefined,
      deliverySlot: time.deliverySlot || undefined,
    });
    if (!res.success && (res as { requiresLogin?: boolean }).requiresLogin) {
      openLoginModal(loginIntent);
      throw new Error("Please log in again to place your order.");
    }
    if (!res.success || !res.order) throw new Error(res.error || "Could not place the order. Please try again.");

    const q = new URLSearchParams({ orderId, method: method.toLowerCase(), total: String(res.order.total ?? total), to: [address.line2 || address.city, address.pincode].filter(Boolean).join(" ") });
    if (time.isScheduled) { q.set("isScheduled", "true"); q.set("slot", time.deliverySlot || ""); }
    onPlaced();
    window.location.assign(`/checkout/success?${q}`);
  };

  const place = async (method: "online" | "cod") => {
    if (busyRef.current) return;
    if (!isAuthenticated) return openLoginModal(loginIntent);
    if (!address) return void toast.error("Please choose an address.");
    work(true);
    if (method === "cod") {
      try { await save("COD"); }
      catch (e) { toast.error(e instanceof Error ? e.message : "Could not place the order."); work(false); }
      return;
    }
    try {
      if (!(await loadRazorpay())) throw new Error("The payment window did not load. Please check your internet.");
      const r = await askServer(items, coupon || undefined);
      const o = await r.json();
      if (o?.requiresLogin) {
        // The login ran out: sign in again before any money is taken.
        openLoginModal(loginIntent);
        throw new Error("Please log in again to place your order.");
      }
      if (!r.ok || !o.order_id) throw new Error(o.error || "Could not start the payment. Please try again.");
      const key = o.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!key) throw new Error("Online payment is not ready. Please choose Cash on delivery.");

      let taken = false;
      const rzp = new (window as any).Razorpay({
        key,
        amount: o.amount,
        currency: o.currency || "INR",
        name: "IntriHub",
        description: `Order ${orderId}`,
        image: "/logo/intri-web-logo.png",
        order_id: o.order_id,
        prefill: { name: address.name || user?.name || "", email: user?.email || "", contact: realPhone(address.phone) || realPhone(user?.phone) || undefined },
        theme: { color: "#08264f" },
        handler: async (p: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
          taken = true;
          try {
            const v = await fetch("/api/checkout-v2/verify-payment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
            const j = await v.json();
            if (!v.ok || !j.success) throw new Error(j.error || "The payment could not be checked.");
            await save("Online", { orderId: p.razorpay_order_id, paymentId: p.razorpay_payment_id, signature: p.razorpay_signature });
          } catch (e) {
            console.error("[Checkout] order after payment:", e);
            // Money may already be taken: say so, and give the number support needs. Never invite a second payment.
            toast.error(`${e instanceof Error ? e.message : "Something went wrong."} Payment ${p.razorpay_payment_id}. Please WhatsApp us on 70901 20211 before you pay again.`, { duration: 60000 });
            work(false);
          }
        },
        modal: { ondismiss: () => { if (!taken) work(false); } },
      });
      rzp.on("payment.failed", (x: any) => {
        console.error("[Checkout] payment failed:", x?.error?.code, x?.error?.reason);
        toast.error(x?.error?.description || "The payment did not go through. Please try again.");
      });
      try { rzp.open(); }
      catch {
        if (detectInAppBrowser().isInApp) { openInSystemBrowser(); throw new Error("This app blocks payments. Please open IntriHub in Chrome or Safari."); }
        throw new Error("The payment window did not open. Please allow popups.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      work(false);
    }
  };

  return { place, busy, subtotal, total };
}
