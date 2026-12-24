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
import { Bell, Volume2, VolumeX, X } from "lucide-react";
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
  onSeen,
}: {
  /** Accept the order's split; resolves true on success. */
  onAccept: (item: VendorOrderAlertItem) => Promise<boolean>;
  /** The vendor pressed a button on the alert, so a person has seen this order. */
  onSeen: (item: VendorOrderAlertItem) => void;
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
      document.title = on ? `New order #${current.orderId}` : original;
    }, 1000);
    try {
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const n = new Notification(`New order #${current.orderId}`, {
          body: current.needsApproval ? `${rupees(current.amount)}: please accept it` : `${rupees(current.amount)}: accepted for you`,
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
      toast.success(`${current.orderId}: Accepted`);
      remove(current.orderId);
    } else {
      toast.error("Could not accept it. Please try again.");
    }
  };

  const view = () => {
    if (!current.needsApproval) onSeen(current);
    remove(current.orderId);
    router.push(`/vendor/orders?order=${encodeURIComponent(current.orderId)}`);
  };

  // Snooze: move to the end of the line. Orders that need approval come back after the others.
  const later = () => {
    if (!current.needsApproval) onSeen(current);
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
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 text-[#0b2447] animate-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#fff1ea] text-[#f26522]">
            <Bell size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="vendor-order-alert-title" className="text-xl font-semibold">New order</h2>
            <p className="truncate text-[15px] text-[#5b6b82]">{current.orderId}</p>
          </div>
          <button type="button" onClick={later} className="vp-icon" aria-label="Remind me later" title="Remind me later">
            <X size={20} />
          </button>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3 border-t border-[#e3e9f2] pt-5">
          <div>
            <p className="text-2xl font-semibold">{rupees(current.amount)}</p>
            <p className="text-[15px] text-[#5b6b82]">Order value{current.customerName ? ` · ${current.customerName}` : ""}</p>
          </div>
          <span className="text-[15px] text-[#5b6b82]">{minutesAgo(current.createdAt)}</span>
        </div>
        {!current.needsApproval && <p className="mt-3 text-[15px] text-[#0b7a4b]">Accepted for you</p>}
        {more > 0 && <p className="mt-3 text-[15px] font-medium text-[#c2410c]">{more} more {more === 1 ? "order is" : "orders are"} waiting</p>}

        <div className="mt-5 grid grid-cols-2 gap-3">
          {current.needsApproval && current.splitId ? (
            <>
              <button type="button" onClick={view} className="v-btn">See order</button>
              <button type="button" onClick={accept} disabled={busy} className="v-btn main">Accept</button>
            </>
          ) : (
            <button type="button" onClick={view} className="v-btn main col-span-2">See order</button>
          )}
        </div>

        <button
          type="button"
          onClick={soundBlocked && !muted ? enableSound : () => setMuted((m) => !m)}
          className="mx-auto mt-4 flex items-center gap-1.5 text-[15px] text-[#5b6b82]"
        >
          {muted || soundBlocked ? <VolumeX size={16} /> : <Volume2 size={16} />}
          {muted || soundBlocked ? "Turn sound on" : "Turn sound off"}
        </button>
      </div>
    </div>
  );
}
