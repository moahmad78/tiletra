"use client";

import { useState } from "react";
import { Mail, Phone } from "lucide-react";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import WhatsAppIcon from "@/components/WhatsAppIcon";

const FAQS = [
  {
    q: "How and when do I get paid?",
    a: "When a customer places an order containing items from your store, you see only your part of it, with the amount you will get. Delivered orders are paid to your bank account every week.",
  },
  {
    q: "How do I update stock or pause product listings?",
    a: "Open Stock, type the new number and save. To hide an item for some time, open Items and tap Pause.",
  },
  {
    q: "Which papers do I need?",
    a: "PAN card and Aadhaar card. A GST certificate and a cancelled cheque help us pay you faster. Add them in Shop.",
  },
  {
    q: "How fast should I send an order?",
    a: "Accept it as soon as you can, then pack it and send it out within 24 to 48 hours. For heavy material call us and we will help with the vehicle.",
  },
];

const TOPICS = ["Orders and delivery", "Adding items", "Payouts and bank", "KYC papers", "Login or shop details", "Something else"];

export default function VendorHelpPage() {
  const { vendor } = useEffectiveVendor();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [text, setText] = useState("");

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = `${topic}\n${text.trim()}\n\nShop: ${vendor?.businessName || ""}`;
    window.open(`https://wa.me/917090120211?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    setText("");
  };

  return (
    <div className="v-gap">
      <div className="v-top"><h1>Help</h1></div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
        <div className="v-gap">
          <form className="v-card v-pad v-gap" onSubmit={send}>
            <h2>Write to us</h2>
            <label className="v-field">About<select value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="v-field">Your message<textarea className="!h-[120px] py-3" value={text} onChange={(e) => setText(e.target.value)} required maxLength={1000} /></label>
            <button type="submit" className="v-btn w-full !bg-[#25d366] !border-[#25d366] !text-[#06251a]"><WhatsAppIcon className="w-5 h-5" /> Send on WhatsApp</button>
          </form>
          <div className="v-card">
            <a className="v-item" href="tel:+917090120211"><Phone size={20} className="text-[#5b6b82]" /><span className="v-name"><b>70901 20211</b><span>Call or WhatsApp</span></span></a>
            <a className="v-item" href="tel:+919448920192"><Phone size={20} className="text-[#5b6b82]" /><span className="v-name"><b>94489 20192</b><span>Call</span></span></a>
            <a className="v-item" href="mailto:support@intrihub.com"><Mail size={20} className="text-[#5b6b82]" /><span className="v-name"><b>support@intrihub.com</b></span></a>
          </div>
        </div>
        <section className="v-card">
          <h2 className="v-pad !pb-2">Common questions</h2>
          {FAQS.map((x) => (
            <details key={x.q} className="px-[22px] py-4 border-t border-[#e3e9f2]">
              <summary className="cursor-pointer font-semibold">{x.q}</summary>
              <p className="mt-2 text-[#4a5a72]">{x.a}</p>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}
