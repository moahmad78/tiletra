"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import AccountPage from "@/components/fresh/account/AccountPage";
import { AlertPicture } from "@/components/fresh/AlertPicture";
import { EmptyNote } from "@/components/fresh/parts";
import { getAlertChoices, saveAlertChoices, type AlertChoices } from "@/lib/actions/my-account";
import { useAuthStore } from "@/lib/auth-store";
import { useNotificationsStore } from "@/lib/notifications-store";
import { dateTime } from "@/lib/order-stage";
import { cn } from "@/lib/utils";

const CHOICES: [keyof AlertChoices, string, string][] = [["offers", "Offers", "Coupons and sales"], ["cart", "Cart reminders", "When items wait in your cart"]];

export default function AlertsPage() {
  const id = useAuthStore((s) => s.user?.id);
  const { notifications, isLoading, fetchForUser, markAsRead, markAllAsRead, unreadCount } = useNotificationsStore();
  const [on, setOn] = useState<AlertChoices | null>(null);
  useEffect(() => {
    if (!id) return;
    void fetchForUser(id);
    getAlertChoices().then(setOn).catch(() => {});
  }, [id, fetchForUser]);

  const flip = async (k: keyof AlertChoices) => {
    if (!on) return;
    const next = { ...on, [k]: !on[k] };
    setOn(next);
    if (!(await saveAlertChoices(next).catch(() => false))) { setOn(on); toast.error("Could not save. Please try again."); }
  };

  return (
    <AccountPage on="alerts" title="Alerts" action={unreadCount > 0 && <button type="button" className="f-lnk" onClick={() => void markAllAsRead()}>Mark all as read</button>}>
      {notifications.length ? (
        <div className="f-card f-list">
          {notifications.map((n) => (
            <Link key={n.id} className={cn("f-ln f-nl", !n.read && "f-new")} href={n.link || "/account/orders"} onClick={() => { if (!n.read) void markAsRead(n.id); }}>
              <AlertPicture alert={n} />
              <div className="f-g"><b>{n.title}</b><small>{n.body}</small><small>{dateTime(n.createdAt)}</small></div>
              {!n.read && <i className="f-dot" aria-label="New" />}
              <ChevronRight className="f-i" />
            </Link>
          ))}
        </div>
      ) : isLoading ? <div className="f-wait" role="status">Loading</div> : (
        <EmptyNote icon={<Bell className="f-i" />} title="No alerts yet" text="Order updates will show here." href="/shop" action="Shop now" />
      )}
      {on && (
        <>
          <h2 className="f-mt2">Send me</h2>
          <div className="f-card f-list">
            {CHOICES.map(([k, t, s]) => (
              <button key={k} type="button" className="f-ln f-w100" role="switch" aria-checked={on[k]} onClick={() => flip(k)}>
                <span className="f-g"><b>{t}</b><small>{s}</small></span><i className="f-sw" />
              </button>
            ))}
          </div>
          <p className="f-tiny">Order updates are always sent.</p>
        </>
      )}
    </AccountPage>
  );
}
