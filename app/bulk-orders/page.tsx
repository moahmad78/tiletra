import { Metadata } from "next";
import Link from "next/link";
import ShopPage from "@/components/fresh/ShopPage";
import ContactForm from "@/components/fresh/ContactForm";
import { Brand, Heading } from "@/components/fresh/parts";
import { PHONE_WA } from "@/lib/siteConfig";
import JsonLd from "@/components/JsonLd";
import {
  BASE_SITE_URL,
  getCanonicalUrl,
  generateBreadcrumbSchema,
  generateArchitectServiceSchema,
  generateFAQSchema,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "Bulk Orders for Contractors & Projects",
  description:
    "Order bulk tiles, electrical, plumbing, plywood & hardware for construction projects in Bangalore. Factory-direct pricing, GST invoices, phased delivery.",
  alternates: {
    canonical: getCanonicalUrl("/bulk-orders"),
  },
  openGraph: {
    title: "Bulk Orders for Contractors & Projects | IntriHub",
    description:
      "Bulk construction materials for contractors in Bangalore — tiles, electrical, plumbing, plywood, hardware. GST invoices & site delivery.",
    url: getCanonicalUrl("/bulk-orders"),
    type: "website",
    siteName: "IntriHub",
    images: [
      {
        url: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
        width: 1200,
        height: 630,
        alt: "Bulk Orders — IntriHub",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bulk Orders for Contractors & Projects | IntriHub",
    description:
      "Bulk construction materials for contractors in Bangalore — tiles, electrical, plumbing, plywood, hardware.",
    images: [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`],
  },
};

const CATEGORIES = [
  ["Tiles", "/shop/tiles-flooring"], ["Electrical", "/shop/electricals-wires"], ["Plywood", "/shop/plywood-laminates-surfaces"],
  ["Hardware", "/shop/hardware-fasteners"], ["Paint", "/shop/paint-finishes"], ["Bath", "/shop/sanitaryware-bath"],
];

const STEPS = [
  ["Send your list", "On WhatsApp or with this form. A photo of the list is fine."],
  ["Get one price", "We call you back with a price for the full list, GST included."],
  ["Choose the days", "Get it all at once, or floor by floor."],
];

const BULK_FAQS = [
  { question: "Do prices go down with quantity?", answer: "Yes. Many items show a lower price as you add more. For a big list we give you one price for all of it." },
  { question: "Can I get delivery in parts?", answer: "Yes. Tell us the days, or which floor comes first." },
  { question: "Do I get a GST bill?", answer: "Yes. Give us your GST number with the order." },
  { question: "Where do you deliver?", answer: "All over Bengaluru, and across India for most items." },
];

export default function BulkOrdersPage() {
  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Bulk Orders", url: "/bulk-orders" },
  ]);

  return (
    <ShopPage page="bulk">
      <div className="f-split f-bulk">
        <div>
          <Heading title="Big order? Get a bulk price." />
          <p className="f-lead">Send your list. We call you back with a price.</p>
          <a className="f-cta f-wa" href={`${PHONE_WA}?text=${encodeURIComponent("Hi IntriHub, I need a bulk price for this list:")}`} target="_blank" rel="noopener noreferrer"><Brand name="whatsapp" />Send list on WhatsApp</a>
          <nav className="f-lookups" aria-label="Bulk categories">{CATEGORIES.map(([n, h]) => <Link key={h} href={h}>{n}</Link>)}</nav>
        </div>
        <ContactForm about="bulk" />
      </div>
      <section className="f-sec f-three">
        {STEPS.map(([t, d]) => <div key={t} className="f-card f-pad"><h2>{t}</h2><p className="f-mut">{d}</p></div>)}
      </section>
      <section className="f-sec">
        <div className="f-card f-fold">{BULK_FAQS.map((f, n) => <details key={f.question} open={n === 0}><summary>{f.question}</summary><p>{f.answer}</p></details>)}</div>
      </section>
      <JsonLd data={breadcrumbsSchema} id="bulk-orders-breadcrumbs-schema" />
      <JsonLd data={generateArchitectServiceSchema()} id="bulk-orders-service-schema" />
      <JsonLd data={generateFAQSchema(BULK_FAQS)} id="bulk-orders-faq-schema" />
    </ShopPage>
  );
}
