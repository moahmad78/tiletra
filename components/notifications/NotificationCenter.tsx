"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { useNotificationsStore } from "@/lib/notifications-store";
import { AlertPicture } from "@/components/fresh/AlertPicture";
import { cn } from "@/lib/utils";

const NUDGE_MS = 12_000;
const CARD_MS = 7_000;
const FRESH_MS = 60_000;

/** The bell: counts unread alerts, shakes while there are any, and shows a new one as a card below the header. */
export default function NotificationCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, openLoginModal } = useAuthStore();
  const { currentUserId, unreadCount, arrived, fetchForUser, clearArrived, reset, markAsRead } = useNotificationsStore();
  const [mounted, setMounted] = useState(false);
  const [shaking, setShaking] = useState(false);
  const lastFetch = useRef(0);
  const uid = isAuthenticated ? user?.id : undefined;
  const count = mounted && uid ? unreadCount : 0;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    if (!uid) { if (currentUserId !== null) reset(); return; }
    if (currentUserId !== uid) { lastFetch.current = Date.now(); void fetchForUser(uid); }
  }, [mounted, uid, currentUserId, fetchForUser, reset]);

  // Coming back to the tab looks for alerts that came in meanwhile.
  useEffect(() => {
    if (!uid) return;
    const back = () => {
      if (document.hidden || Date.now() - lastFetch.current < FRESH_MS) return;
      lastFetch.current = Date.now();
      void fetchForUser(uid);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [uid, fetchForUser]);

  useEffect(() => {
    if (!count) return;
    const t = setInterval(() => { if (!document.hidden) setShaking(true); }, NUDGE_MS);
    return () => clearInterval(t);
  }, [count]);

  useEffect(() => {
    if (!arrived) return;
    setShaking(true);
    const t = setTimeout(clearArrived, CARD_MS);
    return () => clearTimeout(t);
  }, [arrived, clearArrived]);

  const open = () => {
    if (!uid) return openLoginModal();
    router.push("/account/notifications");
  };

  return (
    <>
      <button
        type="button"
        className={cn("f-bell", shaking && "f-shk")}
        onClick={open}
        onAnimationEnd={() => setShaking(false)}
        aria-label={count ? `Alerts, ${count} new` : "Alerts"}
      >
        <Bell className="f-i" />
        {count > 0 && <i className="f-n f-bl-n">{count > 99 ? "99+" : count}</i>}
      </button>
      {mounted && !pathname?.startsWith("/account/notifications") && createPortal(
        <div className="fx" role="status">
          {arrived && (
            <Link className="f-nt f-up f-in-n" href={arrived.link || "/account/notifications"} onClick={() => { void markAsRead(arrived.id); clearArrived(); }}>
              <AlertPicture alert={arrived} />
              <span className="f-g"><b>{arrived.title}</b><small>{arrived.body}</small></span>
            </Link>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
