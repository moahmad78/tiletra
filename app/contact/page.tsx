import { Metadata } from "next";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import ShopPage from "@/components/fresh/ShopPage";
import ContactForm from "@/components/fresh/ContactForm";
import { Brand, Heading } from "@/components/fresh/parts";
import { COMPANY_NAME, EMAIL, PHONE2_DISPLAY, PHONE2_TEL, PHONE_DISPLAY, PHONE_WA, REGISTERED_OFFICE_STRING } from "@/lib/siteConfig";
import { BASE_SITE_URL, getCanonicalUrl, generateBreadcrumbSchema } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "Contact: Customer & Site Support",
  description:
    "Call, WhatsApp or write to IntriHub about an order, a return or a bulk price. Building and interior materials in Bengaluru.",
  alternates: {
    canonical: getCanonicalUrl("/contact"),
  },
  openGraph: {
    title: "Contact: Customer & Site Support | IntriHub",
    description:
      "Get in touch with IntriHub for building materials, bulk quotations, and fast site delivery in Bengaluru.",
    url: getCanonicalUrl("/contact"),
    type: "website",
    siteName: "IntriHub",
    images: [{ url: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`, width: 1200, height: 630, alt: "IntriHub" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact: Customer & Site Support | IntriHub",
    description:
      "Get in touch with IntriHub for building materials, bulk quotations, and fast site delivery in Bengaluru.",
  },
};

export default function ContactPage() {
  const contactPageSchema = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${BASE_SITE_URL}/contact#webpage`,
    name: "Contact IntriHub",
    url: `${BASE_SITE_URL}/contact`,
    description: "Contact details and customer support of IntriHub.",
    mainEntity: {
      "@type": "LocalBusiness",
      "@id": `${BASE_SITE_URL}/#organization`,
      name: "IntriHub",
      legalName: "IntriHub Private Limited",
      identifier: "U43299KA2026PTC230136",
      alternateName: ["IntriHub", "IntriHub QuickCommerce", "IntriHub Private Limited"],
      url: BASE_SITE_URL,
      telephone: "+91-70901-20211",
      email: "support@intrihub.com",
      address: {
        "@type": "PostalAddress",
        streetAddress: "2858/4, Near Government High School, Begur Hobli, Mico Layout, Bangalore South",
        addressLocality: "Bangalore",
        addressRegion: "Karnataka",
        postalCode: "560076",
        addressCountry: "IN",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: "12.8797",
        longitude: "77.6256",
      },
      openingHoursSpecification: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: "00:00",
        closes: "23:59",
      },
    },
  };

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Contact Us", url: "/contact" },
  ]);

  return (
    <ShopPage page="contact">
      <Heading title="How can we help?" />
      <div className="f-three f-help">
        <a className="f-card" href={PHONE_WA} target="_blank" rel="noopener noreferrer"><span className="f-big"><Brand name="whatsapp" /></span><h2>WhatsApp or call</h2><p>{PHONE_DISPLAY}</p></a>
        <a className="f-card" href={PHONE2_TEL}><span className="f-big"><Phone className="f-i f-c-ph" /></span><h2>Call</h2><p>{PHONE2_DISPLAY}</p></a>
        <a className="f-card" href={`mailto:${EMAIL}`}><span className="f-big"><Mail className="f-i f-c-ml" /></span><h2>Email</h2><p>{EMAIL}</p></a>
      </div>
      <section className="f-split">
        <ContactForm about="help" />
        <div className="f-card f-pad">
          <h2>Office</h2>
          <p className="f-mut">{COMPANY_NAME}<br />{REGISTERED_OFFICE_STRING}</p>
          <Link className="f-all" href="/faq">Common questions</Link>
        </div>
      </section>
      <p className="f-tiny">Our only website is www.intrihub.com.</p>
      <JsonLd data={contactPageSchema} id="contact-page-schema" />
      <JsonLd data={breadcrumbsSchema} id="contact-breadcrumbs-schema" />
    </ShopPage>
  );
}
