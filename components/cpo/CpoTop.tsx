"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleCheck, ExternalLink, FileText, History, House, Layers, LogOut, MoreHorizontal, Package, Store, UserPlus } from "lucide-react";
import { exitCpoVendor, getActiveCpoWorkspaceStatus, logoutCpo } from "@/lib/cpo/auth";
import { getCpoCounts } from "@/lib/actions/cpo";

const PARTS = [
  { name: "Home", href: "/cpo", icon: House },
  { name: "Vendors", href: "/cpo/vendors", icon: Store },
  { name: "New vendors", short: "New", href: "/cpo/leads", icon: UserPlus, count: "leads" as const },
  { name: "Items", href: "/cpo/catalog", icon: Package },
  { name: "Approve", href: "/cpo/approvals", icon: CircleCheck, count: "approve" as const },
  { name: "Categories", href: "/cpo/categories", icon: Layers },
  { name: "Bills", href: "/cpo/invoices", icon: FileText },
  { name: "Activity", href: "/cpo/activity", icon: History },
];

/** The bar on top of the CPO panel, and the line that says which vendor's items are being changed. */
export default function CpoTop({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname() || "";
  const [more, setMore] = useState(false);
  const [counts, setCounts] = useState({ leads: 0, approve: 0 });
  const [working, setWorking] = useState<string | null>(null);
  const isOn = (href: string) => (href === "/cpo" ? pathname === href : pathname.startsWith(href));

  const load = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    getCpoCounts().then(setCounts).catch(() => {});
    getActiveCpoWorkspaceStatus().then((w) => setWorking(w.active ? w.vendorName || null : null)).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    window.addEventListener("cpo:changed", load);
    return () => { clearInterval(t); window.removeEventListener("cpo:changed", load); };
  }, [load, pathname]);

  const logout = async () => {
    await logoutCpo().catch(() => {});
    window.location.assign(isAdmin ? "/admin" : "/vendor/login");
  };
  const badge = (p: (typeof PARTS)[number]) => p.count && counts[p.count] > 0 && <span className="vp-count">{counts[p.count]}</span>;

  return (
    <>
      <header className="vp-head">
        <div className="vp-bar">
          <Link href="/cpo" className="vp-logo" aria-label="Home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/intri-web-logo.png" alt="IntriHub" />
          </Link>
          <nav className="vp-nav vp-nav-long" aria-label="CPO panel">
            {PARTS.map((p) => (
              <Link key={p.href} href={p.href} aria-current={isOn(p.href) ? "page" : undefined}><p.icon /> {p.name}{badge(p)}</Link>
            ))}
          </nav>
          <div className="vp-side">
            <a href="/shop" target="_blank" rel="noopener" className="vp-icon" aria-label="See the shop" title="See the shop"><ExternalLink size={19} /></a>
            <button type="button" className="vp-icon red" aria-label={isAdmin ? "Back to admin" : "Log out"} title={isAdmin ? "Back to admin" : "Log out"} onClick={logout}><LogOut size={19} /></button>
          </div>
        </div>
        {working && (
          <div className="vp-work">
            <span>Working for <b>{working}</b></span>
            <button type="button" className="v-link" onClick={async () => { await exitCpoVendor(); setWorking(null); }}>Finish</button>
          </div>
        )}
      </header>
      <nav className="vp-tabs" aria-label="CPO panel">
        {PARTS.slice(0, 4).map((p) => (
          <Link key={p.href} href={p.href} aria-current={isOn(p.href) ? "page" : undefined}><p.icon /> {p.short || p.name}{badge(p)}</Link>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-current={PARTS.slice(4).some((p) => isOn(p.href)) ? "page" : undefined}><MoreHorizontal /> More{counts.approve > 0 && <span className="vp-count">{counts.approve}</span>}</button>
      </nav>
      {more && (
        <div className="v-sheet" role="dialog" aria-modal="true" aria-label="More" onClick={() => setMore(false)}>
          <div className="v-more" onClick={(e) => e.stopPropagation()}>
            {PARTS.slice(4).map((p) => <Link key={p.href} href={p.href} onClick={() => setMore(false)}><p.icon /> {p.name}{badge(p)}</Link>)}
            <a href="/shop" target="_blank" rel="noopener"><ExternalLink /> See the shop</a>
            <button type="button" className="red" onClick={logout}><LogOut /> {isAdmin ? "Back to admin" : "Log out"}</button>
          </div>
        </div>
      )}
    </>
  );
}
