"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { MapPin } from "lucide-react";
import { Brand } from "@/components/fresh/parts";
import LanguageSelector from "@/components/translate/LanguageSelector";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";
import { useDeliveryArea } from "@/lib/use-delivery-area";
import { PHONE_DISPLAY, PHONE_TEL, PHONE2_DISPLAY, PHONE2_TEL, COMPANY_NAME, CIN, REGISTERED_OFFICE_STRING, EMAIL } from "@/lib/siteConfig";

const LINKS = [["About", "/about"], ["Contact", "/contact"], ["FAQ", "/faq"], ["Bulk orders", "/bulk-orders"], ["Guides", "/guides"], ["Sell on IntriHub", "/vendor/apply"]];
const POLICIES = [["Privacy", "/privacy-policy"], ["Terms", "/terms"], ["Returns", "/returns-policy"], ["Shipping", "/shipping-policy"]];
const SOCIAL = [
  ["whatsapp", "WhatsApp", "https://wa.me/917090120211"],
  ["instagram", "Instagram", "https://www.instagram.com/intrihub/"],
  ["facebook", "Facebook", "https://www.facebook.com/intrihub/"],
  ["youtube", "YouTube", "https://www.youtube.com/@intrihub"],
  ["linkedin", "LinkedIn", "https://www.linkedin.com/company/intrihub/"],
  ["x", "X", "https://x.com/intrihub"],
];

/** The footer lives on the home page only. */
export default function Footer() {
  const pathname = usePathname();
  const area = useDeliveryArea();
  const openAddress = useDeliveryAddressStore((s) => s.openAddressModal);
  if (pathname !== "/") return null;

  return (
    <footer className="fx f-footer">
      <div className="f-w">
        <div className="f-f0">
          <button type="button" onClick={openAddress}><MapPin className="f-i" /><b>{area}</b></button>
          <LanguageSelector variant="footer" />
        </div>
        <div className="f-f1">
          <div className="f-cap">
            <Link className="f-logo notranslate" translate="no" href="/"><Image src="/logo/intri-web-logo.png" alt="IntriHub" width={140} height={38} /></Link>
            <p><b>Every Material. Every Space.</b> India&apos;s complete interior and construction supply platform.</p>
          </div>
          <nav className="f-links" aria-label="Company">{LINKS.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}</nav>
        </div>
        <div className="f-f2">
          <div className="notranslate" translate="no">
            <a className="f-call" href={PHONE_TEL}>{PHONE_DISPLAY}</a>
            <a className="f-call" href={PHONE2_TEL}>{PHONE2_DISPLAY}</a>
            <a className="f-mail" href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </div>
          <div className="f-soc">
            {SOCIAL.map(([logo, name, href]) => (
              <a key={logo} href={href} target="_blank" rel="noopener noreferrer" aria-label={name}><Brand name={logo} className="f-i" /></a>
            ))}
          </div>
        </div>
        <div className="f-ind">
          <b>We deliver across India</b>
          <p>60 minutes in Bengaluru, 3 to 7 days everywhere else.</p>
          <p className="f-sts">Karnataka, Tamil Nadu, Kerala, Telangana, Andhra Pradesh, Goa, Delhi (NCR), Uttar Pradesh, Haryana, Punjab, Rajasthan, Uttarakhand, Himachal Pradesh, West Bengal, Bihar, Odisha, Jharkhand, Assam, Sikkim, Arunachal Pradesh, Meghalaya, Manipur, Mizoram, Nagaland, Tripura, Maharashtra, Gujarat, Madhya Pradesh, Chhattisgarh and other Union Territories</p>
        </div>
        <div className="f-f3">
          <div>{COMPANY_NAME}, CIN {CIN}<br />{REGISTERED_OFFICE_STRING}<br />Our only official website is www.intrihub.com.</div>
          <nav aria-label="Policies">{POLICIES.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}</nav>
        </div>
      </div>
    </footer>
  );
}
