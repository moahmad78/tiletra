"use client";

/**
 * Full-screen incoming-order alert for the vendor web panel (the web twin of the business app's
 * IncomingOrderAlertModal).
 *
 * - Orders waiting for approval ring in a loop until the vendor accepts, opens or snoozes them.
 * - Several orders at once wait in a line; "+N more" shows how many are behind the current one.
 * - When the tab is in the background the vendor also gets a system notification and a
 *   blinking tab title, so an order is not missed while they work in another window.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { create } from "zustand";
import { Bell, Clock, Package, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";

export interface VendorOrderAlertItem {
  orderId: string;
  splitId?: string;
  amount?: number;
  customerName?: string;
  /** true while the vendor still has to accept (stock-check orders): rings until handled. */
  needsApproval: boolean;
  createdAt?: string;
}

interface AlertStore {
  queue: VendorOrderAlertItem[];
  push: (item: VendorOrderAlertItem) => void;
  remove: (orderId: string) => void;
}

export const useVendorOrderAlerts = create<AlertStore>((set, get) => ({
  queue: [],
  push: (item) => {
    const q = get().queue;
    const i = q.findIndex((x) => x.orderId === item.orderId);
    set({ queue: i >= 0 ? q.map((x, k) => (k === i ? { ...x, ...item } : x)) : [...q, item] });
  },
  remove: (orderId) => set({ queue: get().queue.filter((x) => x.orderId !== orderId) }),
}));

const RING_URL = "/sounds/ring.mp3";

function rupees(n?: number) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

function minutesAgo(iso?: string) {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(m) || m < 1) return "just now";
  return m === 1 ? "1 min ago" : `${m} min ago`;
}

export default function VendorOrderAlert({
  onAccept,
}: {
  /** Accept the order's split; resolves true on success. */
  onAccept: (item: VendorOrderAlertItem) => Promise<boolean>;
}) {
  const router = useRouter();
  const { queue, remove } = useVendorOrderAlerts();
  const current = queue[0];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  // Each new order starts with sound on.
  useEffect(() => {
    setMuted(false);
  }, [current?.orderId]);

  // Ring: loops for orders waiting on approval, one ring for auto-accepted ones.
  useEffect(() => {
    if (!current) return;
    const audio = audioRef.current || new Audio(RING_URL);
    audioRef.current = audio;
    audio.loop = current.needsApproval;
    audio.currentTime = 0;
    if (!muted) {
      audio
        .play()
        .then(() => setSoundBlocked(false))
        // Browsers block sound until the page has been clicked once.
        .catch(() => setSoundBlocked(true));
    }
    return () => {
      audio.pause();
    };
  }, [current?.orderId, current?.needsApproval, muted]);

  // Background tab: system notification + blinking title.
  useEffect(() => {
    if (!current) return;
    const original = document.title;
    let on = false;
    const blink = setInterval(() => {
      if (document.visibilityState === "visible") {
        document.title = original;
        return;
      }
      on = !on;
      document.title = on ? `🔔 New order #${current.orderId}` : original;
    }, 1000);
    try {
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const n = new Notification(`New order #${current.orderId}`, {
          body: current.needsApproval ? `${rupees(current.amount)}: please accept it` : `${rupees(current.amount)}: auto-accepted, start packing`,
          tag: `order-${current.orderId}`,
          requireInteraction: current.needsApproval,
        });
        n.onclick = () => window.focus();
      }
    } catch {}
    return () => {
      clearInterval(blink);
      document.title = original;
    };
  }, [current?.orderId]);

  // Refresh "x min ago" while an alert is up.
  useEffect(() => {
    if (!current) return;
    const t = setInterval(() => tick((v) => v + 1), 30000);
    return () => clearInterval(t);
  }, [current?.orderId]);

  if (!current) return null;
  const more = queue.length - 1;

  const enableSound = () => {
    setMuted(false);
    audioRef.current?.play().then(() => setSoundBlocked(false)).catch(() => {});
    try {
      if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    } catch {}
  };

  const accept = async () => {
    setBusy(true);
    const ok = await onAccept(current).catch(() => false);
    setBusy(false);
    if (ok) {
      toast.success(`Order #${current.orderId} accepted. Start packing.`);
      remove(current.orderId);
    } else {
      toast.error("Could not accept the order. Open it to try again.");
    }
  };

  const view = () => {
    remove(current.orderId);
    router.push(`/vendor/orders?order=${encodeURIComponent(current.orderId)}`);
  };

  // Snooze: move to the end of the line. Orders that need approval come back after the others.
  const later = () => {
    remove(current.orderId);
    if (current.needsApproval) setTimeout(() => useVendorOrderAlerts.getState().push(current), 60000);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-[#031d38]/70 backdrop-blur-sm p-0 sm:p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="vendor-order-alert-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200">
        <div className={`relative px-6 pt-6 pb-5 text-white ${current.needsApproval ? "bg-gradient-to-br from-[#F26522] to-[#d9480f]" : "bg-gradient-to-br from-emerald-600 to-emerald-700"}`}>
          <button
            type="button"
            onClick={later}
            className="absolute right-4 top-4 p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
            aria-label="Remind me later"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-3">
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
              {current.needsApproval && <span className="absolute inset-0 rounded-2xl bg-white/30 animate-ping" />}
              <Bell size={26} className="relative" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-widest text-white/80">
                {current.needsApproval ? "Accept this order" : "Auto-accepted"}
              </p>
              <h2 id="vendor-order-alert-title" className="text-2xl font-black leading-tight">
                New order!
              </h2>
              <p className="text-sm font-semibold text-white/90 truncate">#{current.orderId}</p>
            </div>
          </div>
          {more > 0 && (
            <span className="mt-4 inline-flex items-center rounded-full bg-[#052a51] px-3 py-1 text-xs font-black">
              +{more} more {more === 1 ? "order" : "orders"} waiting
            </span>
          )}
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-orange-50/70 border border-orange-100 px-4 py-3">
            <div className="flex items-center gap-3">
              <Package size={20} className="text-[#F26522]" />
              <div>
                <p className="text-lg font-black text-[#052a51]">{rupees(current.amount)}</p>
                {current.customerName && <p className="text-xs font-semibold text-gray-500">{current.customerName}</p>}
              </div>
            </div>
            <span className="flex items-center gap-1 text-xs font-bold text-gray-500">
              <Clock size={13} /> {minutesAgo(current.createdAt)}
            </span>
          </div>

          {soundBlocked && !muted && (
            <button
              type="button"
              onClick={enableSound}
              className="w-full rounded-2xl border-2 border-dashed border-[#F26522] py-2.5 text-sm font-bold text-[#F26522] hover:bg-orange-50"
            >
              Tap to turn on the order sound
            </button>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={view}
              className="h-12 rounded-2xl border border-gray-200 text-sm font-bold text-[#052a51] hover:bg-gray-50"
            >
              View order
            </button>
            {current.needsApproval && current.splitId ? (
              <button
                type="button"
                onClick={accept}
                disabled={busy}
                className="h-12 rounded-2xl bg-emerald-600 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? "Accepting..." : "Accept order"}
              </button>
            ) : (
              <button
                type="button"
                onClick={view}
                className="h-12 rounded-2xl bg-[#052a51] text-sm font-black text-white hover:bg-[#031d38]"
              >
                Start packing
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-gray-600"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {muted ? "Sound off for this order" : "Mute sound"}
          </button>
        </div>
      </div>
    </div>
  );
}
