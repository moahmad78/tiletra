"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleAlert, Plus } from "lucide-react";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { getVendorDashboardStats, getVendorOrders, getVendorProducts, getVendorProfile } from "@/lib/actions/vendor";
import { getVendorOnboardingProgress, type OnboardingProgress } from "@/lib/actions/vendor-onboarding";
import { useLiveSync } from "@/lib/live-sync";
import type { Product } from "@/lib/data/products";
import AdminActivitySection from "@/components/vendor/AdminActivitySection";
import VendorKycBanner from "@/components/vendor/VendorKycBanner";
import VendorOnboardingChecklist from "@/components/vendor/VendorOnboardingChecklist";
import { fromPrice, itemState, rupees } from "@/components/vendor/parts";
import { orderState } from "@/components/vendor/order-state";

type Stats = Awaited<ReturnType<typeof getVendorDashboardStats>>;

export default function VendorDashboardPage() {
  const { vendor } = useEffectiveVendor();
  const [stats, setStats] = useState<Stats | null>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [steps, setSteps] = useState<OnboardingProgress | null>(null);

  const load = async () => {
    if (!vendor?.id) return;
    try {
      const [s, p, o, done, me] = await Promise.all([
        getVendorDashboardStats(vendor.id),
        getVendorProducts(vendor.id),
        getVendorOrders(vendor.id),
        getVendorOnboardingProgress(vendor.id),
        getVendorProfile(vendor.id),
      ]);
      setStats(s);
      setItems(p);
      setOrders(o);
      setSteps(done);
      setProfile(me);
    } catch (e) {
      console.error("Error loading vendor dashboard:", e);
    }
  };
  useLiveSync({ eventTypes: ["order:new", "order:status-updated", "product:updated", "data:refresh"], onSync: load, pollIntervalMs: 30000, enableFocusRefresh: true });

  const waiting = orders.filter((o) => orderState(o.fulfillmentStatus).step === "new");
  return (
    <div className="v-gap">
      <VendorKycBanner vendor={profile} />
      {steps && <VendorOnboardingChecklist progress={steps} />}
      <div className="v-top">
        <h1>{vendor?.businessName}</h1>
        <Link href="/vendor/products/new" className="v-btn main"><Plus size={18} /> Add item</Link>
      </div>
      {waiting.length > 0 && (
        <div className="v-note">
          <CircleAlert size={20} /> {waiting.length === 1 ? "1 new order is waiting for you" : `${waiting.length} new orders are waiting for you`}
          <Link href="/vendor/orders" className="v-btn small">Open orders</Link>
        </div>
      )}
      <div className="v-stats">
        <Link href="/vendor/products"><span>On sale</span><b>{stats?.activeProducts ?? "–"}</b></Link>
        <Link href="/vendor/products?show=pending"><span>Being checked</span><b>{stats?.pendingApprovals ?? "–"}</b></Link>
        <Link href="/vendor/inventory?show=low"><span>Low stock</span><b>{stats?.lowStockCount ?? "–"}</b></Link>
        <Link href="/vendor/orders"><span>Orders</span><b>{stats?.totalOrders ?? "–"}</b></Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <section className="v-card">
          <div className="v-row justify-between v-pad"><h2>Latest orders</h2><Link href="/vendor/orders" className="v-link">See all</Link></div>
          {orders.length === 0 ? <p className="v-empty">Your orders will show here.</p> : orders.slice(0, 5).map((o) => (
            <Link key={o.id} href={`/vendor/orders?order=${o.orderId}`} className="v-item !border-t">
              <span className="v-name"><b>{o.parentOrder?.customerName || "Customer"}</b><span>{o.orderId}</span></span>
              <span className="v-price !w-auto">{rupees(o.vendorPayoutAmount)}</span>
              <span className={`v-pill ${orderState(o.fulfillmentStatus).tone}`}>{orderState(o.fulfillmentStatus).label}</span>
            </Link>
          ))}
        </section>
        <section className="v-card">
          <div className="v-row justify-between v-pad"><h2>Your items</h2><Link href="/vendor/products" className="v-link">See all</Link></div>
          {items.length === 0 ? <p className="v-empty">Add your first item to start selling.</p> : items.slice(0, 5).map((p) => (
            <Link key={p.id} href={`/vendor/products/${p.id}/edit`} className="v-item !border-t">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="v-pic" src={p.images[0] || "/placeholders/product.svg"} alt="" />
              <span className="v-name"><b className="truncate">{p.name}</b><span>{fromPrice(p)}</span></span>
              <span className={`v-pill ${itemState(p).tone}`}>{itemState(p).label}</span>
            </Link>
          ))}
        </section>
      </div>
      {vendor?.id && <AdminActivitySection vendorId={vendor.id} />}
    </div>
  );
}
