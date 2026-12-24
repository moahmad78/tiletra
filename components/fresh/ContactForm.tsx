"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { useAuthHydrated, useAuthStore } from "@/lib/auth-store";
import { sendToSupport } from "@/lib/actions/contact";
import { realPhone } from "@/lib/phone";

/** Message to the support team (`help`), or a request for a bulk price (`bulk`). */
export default function ContactForm({ about }: { about: "help" | "bulk" }) {
  const ready = useAuthHydrated();
  const user = useAuthStore((s) => s.user);
  const [f, setF] = useState({ name: "", phone: "", email: "", orderId: "", message: "" });
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready) return;
    const orderId = new URLSearchParams(window.location.search).get("order") || "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved login and the link are only known in the browser
    setF((o) => ({ ...o, name: o.name || (user?.name?.startsWith("User ") ? "" : user?.name || ""), phone: o.phone || realPhone(user?.phone), email: o.email || user?.email || "", orderId: o.orderId || orderId }));
  }, [ready, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const put = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const value = e.target.value; setF((o) => ({ ...o, [k]: value })); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    setState("busy");
    setError("");
    const r = await sendToSupport({ ...f, about }).catch(() => ({ ok: false as const, error: "Could not send. Please check your internet." }));
    if (r.ok) return setState("sent");
    setError(r.error);
    setState("idle");
  };

  if (state === "sent") {
    return (
      <div className="f-card f-pad f-sent" role="status">
        <span className="f-big"><CircleCheck className="f-i f-c-down" /></span>
        <h2>We got it</h2>
        <p className="f-mut">Our team will call or message you.</p>
        <button type="button" className="f-lnk" onClick={() => { setF((o) => ({ ...o, message: "", orderId: "" })); setState("idle"); }}>Write again</button>
      </div>
    );
  }
  const bulk = about === "bulk";
  return (
    <form className="f-card f-form" onSubmit={send} noValidate>
      {!bulk && <h2 className="f-full">Write to us</h2>}
      <label className={bulk ? "f-f f-full" : "f-f"}><span>Name</span><input value={f.name} onChange={put("name")} autoComplete="name" /></label>
      <label className={bulk ? "f-f f-full" : "f-f"}><span>Mobile</span><input value={f.phone} onChange={(e) => { const phone = e.target.value.replace(/\D/g, "").slice(-10); setF((o) => ({ ...o, phone })); }} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="Enter mobile number" /></label>
      {!bulk && <label className="f-f"><span>Email</span><input value={f.email} onChange={put("email")} type="email" autoComplete="email" placeholder="Enter email" /></label>}
      {!bulk && <label className="f-f"><span>Order number</span><input value={f.orderId} onChange={put("orderId")} /></label>}
      <label className="f-f f-full"><span>{bulk ? "What do you need?" : "Message"}</span><textarea rows={bulk ? 4 : 3} value={f.message} onChange={put("message")} maxLength={2000} placeholder={bulk ? "Items and how many" : undefined} /></label>
      {error && <p className="f-full f-err" role="alert">{error}</p>}
      <button className="f-cta f-full" disabled={state === "busy"}>{state === "busy" ? "Sending" : bulk ? "Get price" : "Send"}</button>
    </form>
  );
}
