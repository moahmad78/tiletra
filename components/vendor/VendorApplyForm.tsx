"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CircleCheck, FileCheck, LoaderCircle, Package, Plus, Store, Users, Wallet, X } from "lucide-react";
import { submitVendorApplication } from "@/lib/actions/vendor-application";
import { Brand } from "@/components/fresh/parts";

const CATEGORIES = [
  "Tiles & Natural Stone",
  "Electricals & Lighting",
  "Plumbing, Pipes & Fittings",
  "Sanitaryware & Bath Fittings",
  "Hardware & Fasteners",
  "Paints, Waterproofing & Adhesives",
  "Plywood, Laminates & Timber",
  "Doors, Windows & Glass",
  "Tools & Construction Equipment",
  "General Building Supplies",
];
const MAX_FILE_MB = 10;

type Doc = "aadharDocUrl" | "panDocUrl" | "shopPhotoUrl";
const DOCS: [Doc, string, string][] = [
  ["aadharDocUrl", "Aadhaar", "image/*,application/pdf"],
  ["panDocUrl", "PAN", "image/*,application/pdf"],
  ["shopPhotoUrl", "Shop photo", "image/*"],
];
const EMPTY = { businessName: "", ownerName: "", phone: "", email: "", category: "", address: "", description: "", website_url_hp: "" };
type Field = keyof typeof EMPTY;

export default function VendorApplyForm() {
  const [f, setF] = useState(EMPTY);
  const [files, setFiles] = useState<Partial<Record<Doc, { name: string; url: string }>>>({});
  const [loading, setLoading] = useState<Partial<Record<Doc, boolean>>>({});
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<{ text: string; at?: Field | "files" }>({ text: "" });
  const form = useRef<HTMLFormElement>(null);

  const put = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((o) => ({ ...o, [k]: e.target.value }));
  const bad = (k: Field) => (error.at === k ? { "aria-invalid": true, "aria-describedby": "sell-error" } : {});
  const stop = (text: string, at: Field) => {
    setError({ text, at });
    form.current?.querySelector<HTMLElement>(`[name="${at}"]`)?.focus();
  };

  const upload = async (doc: Doc, file?: File) => {
    if (!file) return;
    if (file.size > MAX_FILE_MB * 1024 * 1024) return setError({ text: `Please choose a file under ${MAX_FILE_MB} MB.`, at: "files" });
    setError({ text: "" });
    setLoading((o) => ({ ...o, [doc]: true }));
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("purpose", "vendor-kyc");
      const res = await fetch("/api/upload", { method: "POST", body: data });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error || "Could not upload. Please try again.");
      setFiles((o) => ({ ...o, [doc]: { name: file.name, url: json.url } }));
    } catch (e) {
      setError({ text: (e as Error).message || "Could not upload. Please try again.", at: "files" });
    } finally {
      setLoading((o) => ({ ...o, [doc]: false }));
    }
  };

  const uploading = Object.values(loading).some(Boolean);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy" || uploading) return;
    if (f.businessName.trim().length < 2) return stop("Please enter your shop name.", "businessName");
    if (f.ownerName.trim().length < 2) return stop("Please enter your name.", "ownerName");
    if (f.phone.length !== 10) return stop("Please enter a 10-digit mobile number.", "phone");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return stop("Please enter your email.", "email");
    if (!f.category) return stop("Please choose what you sell.", "category");
    if (!f.address.trim()) return stop("Please enter your shop address.", "address");
    setError({ text: "" });
    setState("busy");
    const res = await submitVendorApplication({
      ...f,
      aadharDocUrl: files.aadharDocUrl?.url || "",
      panDocUrl: files.panDocUrl?.url || "",
      shopPhotoUrl: files.shopPhotoUrl?.url || "",
    }).catch(() => ({ success: false as const, error: "Could not send. Please check your internet." }));
    if (res.success) {
      setState("sent");
      window.scrollTo({ top: 0 });
      return;
    }
    setError({ text: res.error || "Could not send. Please try again." });
    setState("idle");
  };

  if (state === "sent") {
    return (
      <div className="f-empty f-card" role="status">
        <span className="f-big"><CircleCheck className="f-i f-c-down" /></span>
        <h1 className="f-t">We got it</h1>
        <p>We will check {f.businessName.trim()} and call you on +91 {f.phone}.</p>
        <Link className="f-cta" href="/">Go to home</Link>
      </div>
    );
  }

  return (
    <div className="f-sell2">
      <aside>
        <h1 className="f-t">Sell on IntriHub</h1>
        <p>For shops in Bengaluru that sell building and interior materials.</p>
        <ul>
          <li><Users className="f-i" />Orders from homes, builders and architects</li>
          <li><Wallet className="f-i" />Paid every week</li>
          <li><Package className="f-i" />You control your stock and rates</li>
        </ul>
        <div className="f-sellq">
          <a href="https://wa.me/917090120211?text=Hi%20IntriHub%2C%20I%20want%20to%20sell%20my%20products" target="_blank" rel="noopener noreferrer"><Brand name="whatsapp" />Ask us</a>
          <Link href="/vendor/login"><Store className="f-i" />Vendor login</Link>
        </div>
      </aside>

      <form ref={form} className="f-card f-form" onSubmit={send} noValidate>
        <h2 className="f-full">Your shop</h2>
        <label className="f-f"><span>Shop name</span><input name="businessName" value={f.businessName} onChange={put("businessName")} autoComplete="organization" {...bad("businessName")} /></label>
        <label className="f-f"><span>Owner name</span><input name="ownerName" value={f.ownerName} onChange={put("ownerName")} autoComplete="name" {...bad("ownerName")} /></label>
        <label className="f-f"><span>WhatsApp number</span><input name="phone" value={f.phone} onChange={(e) => setF((o) => ({ ...o, phone: e.target.value.replace(/\D/g, "").slice(-10) }))} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="Enter mobile number" {...bad("phone")} /></label>
        <label className="f-f"><span>Email</span><input name="email" value={f.email} onChange={put("email")} type="email" autoComplete="email" placeholder="Enter email" {...bad("email")} /></label>
        <label className="f-f f-full"><span>What do you sell?</span>
          <select name="category" value={f.category} onChange={put("category")} {...bad("category")}>
            <option value="" disabled>Choose</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="f-f f-full"><span>Shop address with pincode</span><textarea name="address" rows={2} value={f.address} onChange={put("address")} autoComplete="street-address" {...bad("address")} /></label>
        <label className="f-f f-full"><span>Brands you sell (optional)</span><input name="description" value={f.description} onChange={put("description")} /></label>

        <div className="f-full" role="group" aria-label="Papers">
          <span className="f-lb">Papers, now or later</span>
          <div className="f-papers">
            {DOCS.map(([doc, name, accept]) => {
              const got = files[doc];
              return (
                <div key={doc} className="f-paper" data-got={got ? "" : undefined}>
                  <label>
                    <input type="file" accept={accept} disabled={loading[doc]} onChange={(e) => { void upload(doc, e.target.files?.[0]); e.target.value = ""; }} />
                    {loading[doc] ? <LoaderCircle className="f-i f-spin" /> : got ? <FileCheck className="f-i" /> : <Plus className="f-i" />}
                    <b>{name}</b>
                    <small>{loading[doc] ? "Uploading" : got ? got.name : doc === "shopPhotoUrl" ? "Photo" : "Photo or PDF"}</small>
                  </label>
                  {got && <button type="button" aria-label={`Remove ${name}`} onClick={() => setFiles((o) => ({ ...o, [doc]: undefined }))}><X className="f-i" /></button>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hidden from people; only bots fill it. */}
        <div className="f-trap" aria-hidden="true"><label>Leave this empty<input name="website_url_hp" tabIndex={-1} autoComplete="off" value={f.website_url_hp} onChange={put("website_url_hp")} /></label></div>

        {error.text && <p id="sell-error" className="f-full f-err" role="alert">{error.text}</p>}
        <button className="f-cta f-full" disabled={state === "busy" || uploading}>{state === "busy" ? "Sending" : uploading ? "Uploading" : "Apply"}</button>
        <p className="f-full f-mut f-agree">By applying, you agree to our <Link className="f-lnk" href="/terms">terms</Link>.</p>
      </form>
    </div>
  );
}
