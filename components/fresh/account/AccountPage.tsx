"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, FileText, Heart, HelpCircle, LogOut, MapPin, Package, Star, UserRound } from "lucide-react";
import { Heading, Sheet } from "@/components/fresh/parts";
import LanguageDialog from "@/components/fresh/LanguageDialog";
import { useAuthHydrated, useAuthStore } from "@/lib/auth-store";

const MENU = [
  ["profile", "Profile", "/account?tab=profile", UserRound],
  ["orders", "Orders", "/account/orders", Package],
  ["addresses", "Addresses", "/account?tab=addresses", MapPin],
  ["wishlist", "Wishlist", "/wishlist", Heart],
  ["reviews", "Reviews", "/account/reviews", Star],
  ["alerts", "Alerts", "/account/notifications", Bell],
  ["gst", "GST", "/account?tab=gst", FileText],
  ["help", "Help", "/account?tab=help", HelpCircle],
] as const;

const WAIT = 10;

/** Asks first. With no answer in ten seconds it closes, goes home, and the person stays logged in. */
export function LogoutButton({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(WAIT);
  const stay = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    stay.current?.focus();
    const end = Date.now() + WAIT * 1000;
    const t = setInterval(() => {
      const s = Math.ceil((end - Date.now()) / 1000);
      if (s > 0) return setLeft(s);
      setOpen(false);
      router.push("/");
    }, 200);
    return () => clearInterval(t);
  }, [open, router]);

  return (
    <>
      <button type="button" className={className} onClick={() => { setLeft(WAIT); setOpen(true); }}>{children}</button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Log out?" className="f-out" plain>
        <h1 className="f-t">Log out?</h1>
        <p className="f-mut">Closes in <b>{left}</b> sec</p>
        <div className="f-cd"><i /></div>
        <div className="f-buy">
          <button ref={stay} type="button" className="f-cta f-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="f-cta f-outyes" onClick={() => { setOpen(false); logout(); router.push("/"); }}>Log out</button>
        </div>
      </Sheet>
    </>
  );
}

function SideMenu({ on }: { on: string }) {
  return (
    <nav className="f-side f-card" aria-label="Account">
      {MENU.map(([key, label, href, Icon]) => <Link key={key} href={href} aria-current={key === on ? "page" : undefined}><Icon className="f-i" />{label}</Link>)}
      <LanguageDialog look="row" />
      <LogoutButton className="f-outr"><LogOut className="f-i" />Log out</LogoutButton>
    </nav>
  );
}

export function LoginNote({ text = "Your orders and addresses are kept in your account." }: { text?: string }) {
  const openLoginModal = useAuthStore((s) => s.openLoginModal);
  return (
    <div className="f-empty f-card">
      <span className="f-big"><UserRound className="f-i" /></span>
      <h1 className="f-t">Log in</h1>
      <p>{text}</p>
      <button type="button" className="f-cta" onClick={() => openLoginModal()}>Log in</button>
    </div>
  );
}

/** Frame of the account pages: side menu on a computer, back arrow and title on a phone. */
export default function AccountPage({ on, title, action, open = false, children }: { on: string; title: string; action?: ReactNode; /** Also for guests. */ open?: boolean; children: ReactNode }) {
  const ready = useAuthHydrated();
  const signedIn = useAuthStore((s) => s.isAuthenticated && !!s.user);
  if (!ready) return <div className="f-wait" role="status">Loading</div>;
  if (!signedIn && !open) return <LoginNote />;
  return (
    <div className="f-acc" data-guest={signedIn ? undefined : ""}>
      {signedIn && <SideMenu on={on} />}
      <div>
        <div className="f-ahead">
          <Link className="f-pback" href="/account" aria-label="Back to account"><ArrowLeft className="f-i" /></Link>
          <Heading title={title}>{action}</Heading>
        </div>
        {children}
      </div>
    </div>
  );
}
