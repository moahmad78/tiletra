"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, ChevronRight, CircleHelp, FileText, Heart, HelpCircle, LocateFixed, LogOut, Mail, MapPin, Package, Phone, Plus, RotateCcw, Star, Store, Truck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/fresh/parts";
import AccountPage, { LogoutButton } from "@/components/fresh/account/AccountPage";
import Photo from "@/components/fresh/account/Photo";
import AddressForm, { addressLine } from "@/components/fresh/AddressForm";
import LanguageDialog from "@/components/fresh/LanguageDialog";
import { useAuthStore, type CustomerAddress } from "@/lib/auth-store";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";
import { useDeliveryArea } from "@/lib/use-delivery-area";
import { saveGstDetails } from "@/lib/actions/customer-gst";
import { realPhone, showPhone } from "@/lib/phone";

/** What the person logged in with. */
const useWho = () => { const u = useAuthStore((s) => s.user); return showPhone(u?.phone) || u?.email || ""; };

export function ProfileTab() {
  const { user, updateProfile, updateUserPhone } = useAuthStore();
  const who = useWho();
  const [draft, setDraft] = useState<{ name?: string; phone?: string; email?: string; birthday?: string }>({});
  const [busy, setBusy] = useState(false);
  const f = { name: user?.name ?? "", phone: realPhone(user?.phone), email: user?.email ?? "", birthday: user?.birthday?.slice(0, 10) ?? "", ...draft };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return void toast.error("Enter your name.");
    if (f.phone && !/^[6-9]\d{9}$/.test(f.phone)) return void toast.error("Enter a 10-digit mobile number.");
    setBusy(true);
    try {
      const r = await updateProfile({ name: f.name.trim(), email: f.email.trim() || undefined, birthday: f.birthday || null });
      if (!r.success) return void toast.error(r.message || "Could not save your profile.");
      if (f.phone && f.phone !== realPhone(user?.phone)) {
        const p = await updateUserPhone(f.phone);
        if (!p.success) return void toast.error(p.message || "Could not save the mobile number.");
      }
      setDraft({});
      toast.success("Profile saved");
    } finally { setBusy(false); }
  };

  return (
    <AccountPage on="profile" title="Profile">
      <form className="f-card f-form" onSubmit={save}>
        <div className="f-dp f-full">
          <Photo size={92} />
          <div className="f-g">
            <b>{user?.name || "Your name"}</b>
            <small className="f-who">{who}</small>
            {user?.avatar && <button type="button" className="f-lnk" onClick={async () => { const r = await updateProfile({ avatar: null }); if (!r.success) toast.error(r.message || "Could not remove the photo."); }}>Remove photo</button>}
          </div>
        </div>
        <label className="f-f"><span>Name</span><input value={f.name} autoComplete="name" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <label className="f-f"><span>Mobile</span><input type="tel" inputMode="numeric" value={f.phone} placeholder="Enter mobile number" autoComplete="tel-national" onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, "").slice(-10) })} /></label>
        <label className="f-f"><span>Email</span><input type="email" value={f.email} placeholder="Enter email" autoComplete="email" onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
        <label className="f-f"><span>Birthday</span><input type="date" value={f.birthday} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDraft({ ...draft, birthday: e.target.value })} /></label>
        <button className="f-cta f-full" disabled={busy}>{busy ? "Saving" : "Save"}</button>
      </form>
    </AccountPage>
  );
}

export function AddressesTab() {
  const { user, deleteAddress, setDefaultAddress } = useAuthStore();
  const [form, setForm] = useState<CustomerAddress | "new" | null>(null);
  const [asking, setAsking] = useState("");
  const list = user?.addresses ?? [];
  if (form) {
    return (
      <AccountPage on="addresses" title="Addresses">
        <AddressForm address={form === "new" ? undefined : form} onSaved={() => { setForm(null); toast.success("Address saved"); }} onCancel={() => setForm(null)} />
      </AccountPage>
    );
  }
  return (
    <AccountPage on="addresses" title="Addresses" action={<button type="button" className="f-soft" onClick={() => setForm("new")}><Plus className="f-i" />New</button>}>
      {list.length ? (
        <div className="f-opts" role="radiogroup" aria-label="Main address">
          {list.map((a) => (
            <div key={a.id} className="f-optrow">
              <button type="button" className="f-opt" role="radio" aria-checked={!!a.isDefault} onClick={() => setDefaultAddress(a.id)}>
                <i /><span className="f-g"><b>{a.label}</b><small>{addressLine(a)}</small></span>
              </button>
              <span className="f-optact">
                <button type="button" className="f-lnk" aria-label={`Edit ${a.label}`} onClick={() => setForm(a)}>Edit</button>
                <button type="button" className="f-lnk f-del" onBlur={() => setAsking("")} onClick={() => (asking === a.id ? deleteAddress(a.id) : setAsking(a.id))}>{asking === a.id ? "Sure?" : "Delete"}</button>
              </span>
            </div>
          ))}
        </div>
      ) : <div className="f-card f-pad"><p className="f-mut">No address saved yet.</p></div>}
    </AccountPage>
  );
}

export function GstTab() {
  const user = useAuthStore((s) => s.user);
  const [draft, setDraft] = useState<{ businessName?: string; gstNumber?: string; panNumber?: string }>({});
  const [busy, setBusy] = useState(false);
  const f = { businessName: user?.businessName ?? "", gstNumber: user?.gstNumber ?? "", panNumber: user?.panNumber ?? "", ...draft };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await saveGstDetails(f);
      if (!r.ok) return void toast.error(r.error);
      useAuthStore.setState((s) => ({ user: s.user && { ...s.user, ...r.saved } }));
      setDraft({});
      toast.success("GST details saved");
    } catch { toast.error("Could not save. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <AccountPage on="gst" title="GST">
      <form className="f-card f-form" onSubmit={save}>
        <label className="f-f"><span>Business name</span><input value={f.businessName} autoComplete="organization" onChange={(e) => setDraft({ ...draft, businessName: e.target.value })} /></label>
        <label className="f-f"><span>GST number</span><input value={f.gstNumber} maxLength={15} autoCapitalize="characters" onChange={(e) => setDraft({ ...draft, gstNumber: e.target.value.toUpperCase() })} /></label>
        <label className="f-f"><span>PAN</span><input value={f.panNumber} maxLength={10} autoCapitalize="characters" onChange={(e) => setDraft({ ...draft, panNumber: e.target.value.toUpperCase() })} /></label>
        <button className="f-cta f-full" disabled={busy}>{busy ? "Saving" : "Save"}</button>
      </form>
    </AccountPage>
  );
}

function HelpRow({ icon, title, text, href }: { icon: React.ReactNode; title: string; text: string; href: string }) {
  const inside = <><span className="f-big f-sm">{icon}</span><div className="f-g"><b>{title}</b><small>{text}</small></div><ChevronRight className="f-i" /></>;
  return href.startsWith("/") ? <Link className="f-ln" href={href}>{inside}</Link> : <a className="f-ln" href={href} {...(href.startsWith("https") && { target: "_blank", rel: "noopener" })}>{inside}</a>;
}

export function HelpTab() {
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  return (
    <AccountPage on="help" title="Help" open>
      <div className="f-card f-list">
        <HelpRow icon={<Brand name="whatsapp" />} title="WhatsApp or call" text="+91 70901 20211" href="https://wa.me/917090120211" />
        <HelpRow icon={<Phone className="f-i" />} title="Call" text="+91 94489 20192" href="tel:+919448920192" />
        <HelpRow icon={<Mail className="f-i" />} title="Email" text="support@intrihub.com" href="mailto:support@intrihub.com" />
      </div>
      <div className="f-card f-list f-gapt">
        <HelpRow icon={<CircleHelp className="f-i" />} title="Questions" text="Quick answers" href="/faq" />
        <HelpRow icon={<Truck className="f-i" />} title="Shipping" text="Time and charges" href="/shipping-policy" />
        <HelpRow icon={<RotateCcw className="f-i" />} title="Returns" text="Within 7 days" href="/returns-policy" />
      </div>
      {signedIn && <div className="f-card f-hl f-hout"><LogoutButton className="f-hr f-outr"><LogOut className="f-i" /><span className="f-g"><b>Log out</b></span></LogoutButton></div>}
    </AccountPage>
  );
}

/** The phone's account page: tiles and lists. A computer shows Profile with the side menu instead. */
export function Hub() {
  const { user, isAuthenticated, openLoginModal } = useAuthStore();
  const openArea = useDeliveryAddressStore((s) => s.openAddressModal);
  const area = useDeliveryArea();
  const who = useWho();
  const on = isAuthenticated && !!user;
  const labels = [...new Set((user?.addresses ?? []).map((a) => a.label))].slice(0, 3).join(", ");
  const tiles = [
    [Package, "Orders", "Track and return", "/account/orders"],
    [Heart, "Wishlist", "Saved items", "/wishlist"],
    [Star, "Reviews", "Rate your items", "/account/reviews"],
    [Bell, "Alerts", "Latest updates", "/account/notifications"],
  ] as const;
  return (
    <div className="f-hub">
      <div className="f-me2">
        {on ? <Photo size={58} /> : <span className="f-av f-big2 f-no"><UserRound className="f-i" /></span>}
        <div className="f-g"><small>Hello</small><h1>{on ? user.name || "there" : "Guest"}</h1>{on && <small className="f-who">{who}</small>}</div>
        {on ? <Link className="f-ed" href="/account?tab=profile">Edit</Link> : <button type="button" className="f-ed" onClick={() => openLoginModal()}>Log in</button>}
      </div>
      <div className="f-tiles">
        {tiles.map(([Icon, t, s, href]) => <Link key={t} className="f-card" href={href}><span className="f-big"><Icon className="f-i" /></span><span className="f-g"><b>{t}</b><small>{s}</small></span></Link>)}
      </div>
      <h2>Settings</h2>
      <div className="f-card f-hl">
        <Link className="f-hr" href="/account?tab=addresses"><MapPin className="f-i" /><span className="f-g"><b>Addresses</b><small>{labels || "Add your address"}</small></span><ChevronRight className="f-i" /></Link>
        <button type="button" className="f-hr" onClick={openArea}><LocateFixed className="f-i" /><span className="f-g"><b>Delivery area</b><small>{area}</small></span><ChevronRight className="f-i" /></button>
        <Link className="f-hr" href="/account?tab=gst"><FileText className="f-i" /><span className="f-g"><b>GST and PAN</b><small>For your business bill</small></span><ChevronRight className="f-i" /></Link>
        <LanguageDialog look="hub" />
      </div>
      <Link className="f-sellc" href="/vendor/apply"><span className="f-big"><Store className="f-i" /></span><span className="f-g"><b>Become a Vendor</b><small>Sell on IntriHub and reach more customers</small></span><ChevronRight className="f-i" /></Link>
      <div className="f-card f-hl"><Link className="f-hr" href="/account?tab=help"><HelpCircle className="f-i" /><span className="f-g"><b>Help</b><small>Call, WhatsApp, returns and more</small></span><ChevronRight className="f-i" /></Link></div>
    </div>
  );
}
