"use client";

import { useState, useEffect, useRef } from "react";
import { useVendorAuth } from "@/lib/vendor-auth";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { endWorkspaceSession } from "@/lib/vendor-workspace-auth";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Boxes, ExternalLink, Headphones, House, LogOut, MoreHorizontal, Package, Plus, ShoppingBag, Star, Store, Wallet } from "lucide-react";
import Link from "next/link";
import LanguageSelector from "@/components/translate/LanguageSelector";
import { useSocket } from "@/lib/socket";
import { toast } from "sonner";
import { broadcastLiveEvent, useLiveSync } from "@/lib/live-sync";
import { getVendorOnlineStatus, toggleVendorOnlineStatus, getVendorOrderAlertSnapshot, markVendorOrdersSeen, updateVendorFulfillmentStatus } from "@/lib/actions/vendor";
import { orderState } from "@/components/vendor/order-state";
import VendorOrderAlert, { useVendorOrderAlerts } from "@/components/vendor/VendorOrderAlert";

const PARTS = [
  { name: "Home", href: "/vendor", icon: House },
  { name: "Orders", href: "/vendor/orders", icon: ShoppingBag },
  { name: "Items", href: "/vendor/products", icon: Package },
  { name: "Stock", href: "/vendor/inventory", icon: Boxes },
  { name: "Payouts", href: "/vendor/payouts", icon: Wallet },
  { name: "Reviews", href: "/vendor/reviews", icon: Star },
  { name: "Shop", href: "/vendor/settings", icon: Store },
  { name: "Help", href: "/vendor/help", icon: Headphones },
];

/** The bar on top: the parts of the panel, open/closed, new orders. `nav` is off until the shop is approved. */
export default function VendorHeader({ nav = true }: { nav?: boolean }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const isOn = (href: string) => (href === "/vendor" ? pathname === href : pathname.startsWith(href));
  const { vendor: directVendor, logout, setVendor } = useVendorAuth();
  const { vendor: effectiveVendor, isWorkspace } = useEffectiveVendor();
  const vendor = effectiveVendor || directVendor;
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOnline, setIsOnline] = useState<boolean>(vendor?.isOnline ?? true);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);

  // Sync initial online status directly from database
  useEffect(() => {
    if (!vendor?.id) return;
    getVendorOnlineStatus(vendor.id).then((res) => {
      if (res.success && typeof res.isOnline === "boolean") {
        setIsOnline(res.isOnline);
      }
    });
  }, [vendor?.id]);

  const handleToggleOnline = async () => {
    if (!vendor?.id || updatingStatus) return;
    const targetStatus = !isOnline;
    setUpdatingStatus(true);
    // Optimistic UI update
    setIsOnline(targetStatus);

    try {
      const res = await toggleVendorOnlineStatus(vendor.id, targetStatus);
      if (res.success) {
        const finalStatus = Boolean(res.isOnline);
        setIsOnline(finalStatus);
        if (directVendor && setVendor) {
          setVendor({ ...directVendor, isOnline: finalStatus });
        }
        broadcastLiveEvent("vendor:status-changed", { vendorId: vendor.id, isOnline: finalStatus });
        if (finalStatus) {
          toast.success("Your shop is open", {
            description: "Customers can see and buy your items.",
          });
        } else {
          toast.warning("Your shop is closed", {
            description: "Your items are hidden. Open the shop again to get orders.",
          });
        }
      } else {
        setIsOnline(!targetStatus);
        toast.error("Failed to update status", { description: res.error });
      }
    } catch (e: any) {
      setIsOnline(!targetStatus);
      toast.error("Network error while updating store status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Play a soft notification chime on new order
  const playChime = () => {
    try {
      if (typeof window !== "undefined" && (window.AudioContext || (window as any).webkitAudioContext)) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.12); // A5
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.45);
      }
    } catch {}
  };

  const pollRef = useRef<(() => void) | null>(null);
  useLiveSync({ eventTypes: ["order:status-updated"], onSync: () => pollRef.current?.(), pollIntervalMs: 0, enableFocusRefresh: false });
  // Order ids already alerted (socket or poll), so one order never rings twice.
  const seenOrderIdsRef = useRef<Set<string> | null>(null);

  // ── Backup poll every 30s: catches orders whose socket event was missed (Wi-Fi drop,
  // socket server restart, laptop asleep). The first poll only records what already exists.
  useEffect(() => {
    if (!vendor?.id) return;
    let cancelled = false;
    // cameBack: a person just opened the panel or returned to its tab.
    const poll = async (cameBack = false) => {
      const res = await getVendorOrderAlertSnapshot(vendor.id).catch(() => null);
      if (cancelled || !res?.success) return;
      const alerts = useVendorOrderAlerts.getState();
      const waiting = (o: { status: string }) => o.status === "pending_vendor_approval";
      // An order accepted or rejected elsewhere (the app, another tab) stops ringing here.
      for (const q of alerts.queue) {
        const live = res.orders.find((o) => o.orderId === q.orderId);
        if (q.needsApproval && (!live || !waiting(live))) alerts.remove(q.orderId);
      }
      const first = !seenOrderIdsRef.current;
      setUnreadCount(res.orders.filter(waiting).length);
      if (first) seenOrderIdsRef.current = new Set();
      for (const o of res.orders) {
        if (seenOrderIdsRef.current!.has(o.orderId)) continue;
        seenOrderIdsRef.current!.add(o.orderId);
        // On opening the panel, only orders still waiting for approval are announced.
        if (first && !waiting(o)) continue;
        broadcastLiveEvent("order:new", { orderId: o.orderId, total: o.subtotal });
        alerts.push({ orderId: o.orderId, splitId: o.splitId, amount: o.subtotal, needsApproval: waiting(o), createdAt: o.createdAt });
      }
      // Accepted orders on the list count as seen, except the ones an alert is still showing.
      if (cameBack) {
        const showing = new Set(useVendorOrderAlerts.getState().queue.map((q) => q.orderId));
        const seen = res.orders.filter((o) => !waiting(o) && !showing.has(o.orderId)).map((o) => o.orderId);
        if (seen.length) markVendorOrdersSeen(seen, vendor.id).catch(() => {});
      }
    };
    pollRef.current = () => poll();
    poll(document.visibilityState === "visible");
    const timer = setInterval(poll, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") poll(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.id]);

  // ── Real-Time Socket.IO Listener for Vendor Room ──
  const vendorRoom = vendor?.id ? `vendor:${vendor.id}` : null;
  useSocket(vendorRoom, {
    "new-order": (data: any) => {
      const incomingId = String(data?.orderId || data?.id || "");
      if (incomingId && seenOrderIdsRef.current?.has(incomingId)) return;
      if (incomingId) seenOrderIdsRef.current?.add(incomingId);
      setUnreadCount((c) => c + 1);
      broadcastLiveEvent("order:new", data);
      if (!incomingId) {
        playChime();
        return;
      }
      const needsApproval =
        data?.requiresManualApproval === true ||
        data?.isAutoAccepted === false ||
        String(data?.status || data?.fulfillmentStatus || "").toLowerCase() === "pending_vendor_approval";
      useVendorOrderAlerts.getState().push({
        orderId: incomingId,
        splitId: data?.splitId,
        amount: Number(data?.subtotal ?? data?.total ?? 0),
        customerName: data?.customerName,
        needsApproval,
        createdAt: data?.createdAt,
      });
      // The socket payload may lack the split id: fetch it so "Accept" works from the alert.
      if (!data?.splitId && vendor?.id) {
        getVendorOrderAlertSnapshot(vendor.id)
          .then((r) => {
            const sp = r?.success ? r.orders.find((o) => o.orderId === incomingId) : null;
            if (sp) useVendorOrderAlerts.getState().push({ orderId: incomingId, splitId: sp.splitId, needsApproval: sp.status === "pending_vendor_approval" });
          })
          .catch(() => {});
      }
    },
    "order-status-updated": (data: any) => {
      const changedId = String(data?.orderId || data?.id || "");
      if (changedId) useVendorOrderAlerts.getState().remove(changedId);
      broadcastLiveEvent("order:status-updated", data);
      toast.info(`${data.orderId || data.id}: ${orderState(data.status || data.newStatus).label}`);
    },
    "low-stock": (data: any) => {
      toast.warning(`${data.productName}: only ${data.quantity} left`);
    },
  });

  const handleLogout = async () => {
    if (isWorkspace) {
      await endWorkspaceSession();
      router.push("/admin");
      router.refresh();
      return;
    }
    logout();
    // The login itself is a server cookie: without this the shop stays open in this browser for 7 days.
    await fetch("/api/auth/logout?scope=vendor", { method: "POST" }).catch(() => {});
    // A full page load: a soft move here leaves the router on /vendor, and the next email login jumps back.
    window.location.assign("/vendor/login");
  };

  return (
    <>
    <VendorOrderAlert
      onSeen={(item) => { markVendorOrdersSeen([item.orderId], vendor?.id).catch(() => {}); }}
      onAccept={async (item) => {
        if (!item.splitId || !vendor?.id) return false;
        const r: any = await updateVendorFulfillmentStatus(item.splitId, vendor.id, "confirmed");
        if (r?.success) broadcastLiveEvent("order:status-updated", { orderId: item.orderId, status: "confirmed" });
        return Boolean(r?.success);
      }}
    />
    <header className="vp-head">
      <div className="vp-bar">
        <Link href="/vendor" className="vp-logo" aria-label="Home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/intri-web-logo.png" alt="IntriHub" />
        </Link>
        {nav && (
          <nav className="vp-nav" aria-label="Vendor panel">
            {PARTS.map((p) => (
              <Link key={p.href} href={p.href} aria-current={isOn(p.href) ? "page" : undefined}>
                <p.icon /> {p.name}
                {p.name === "Orders" && unreadCount > 0 && <span className="vp-count">{unreadCount}</span>}
              </Link>
            ))}
          </nav>
        )}
        <div className="vp-side">
          {nav && (
            <button type="button" className="vp-open" aria-pressed={isOnline} disabled={updatingStatus} onClick={handleToggleOnline} title={isOnline ? "Tap to close your shop" : "Tap to open your shop"}>
              <i /> {isOnline ? "Open" : "Closed"}
            </button>
          )}
          <span className="max-sm:hidden"><LanguageSelector variant="navbar" /></span>
          {nav && (
            <button type="button" className="vp-icon relative" aria-label="New orders" onClick={() => router.push("/vendor/orders")}>
              <Bell size={20} />
              {unreadCount > 0 && <span className="vp-count absolute top-0 right-0">{unreadCount}</span>}
            </button>
          )}
          <button type="button" className={`vp-icon red ${nav ? "max-md:hidden" : ""}`} aria-label="Log out" title="Log out" onClick={handleLogout}>
            <LogOut size={19} />
          </button>
        </div>
      </div>
    </header>
    {nav && (
      <nav className="vp-tabs" aria-label="Vendor panel">
        {PARTS.slice(0, 4).map((p) => (
          <Link key={p.href} href={p.href} aria-current={isOn(p.href) ? "page" : undefined}>
            <p.icon /> {p.name}
            {p.name === "Orders" && unreadCount > 0 && <span className="vp-count">{unreadCount}</span>}
          </Link>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-current={PARTS.slice(4).some((p) => isOn(p.href)) ? "page" : undefined}>
          <MoreHorizontal /> More
        </button>
      </nav>
    )}
    {more && (
      <div className="v-sheet" role="dialog" aria-modal="true" aria-label="More" onClick={() => setMore(false)}>
        <div className="v-more" onClick={(e) => e.stopPropagation()}>
          {PARTS.slice(4).map((p) => (
            <Link key={p.href} href={p.href} onClick={() => setMore(false)}><p.icon /> {p.name}</Link>
          ))}
          <Link href="/vendor/products/new" onClick={() => setMore(false)}><Plus /> Add item</Link>
          <a href="/shop" target="_blank" rel="noopener"><ExternalLink /> See the shop</a>
          <button type="button" className="red" onClick={handleLogout}><LogOut /> Log out</button>
        </div>
      </div>
    )}
    </>
  );
}
