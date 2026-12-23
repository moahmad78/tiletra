import { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import ShopPage from "@/components/fresh/ShopPage";
import { CIN, COMPANY_NAME, PHONE_DISPLAY } from "@/lib/siteConfig";
import { LEADERSHIP_TEAM } from "@/lib/data/contacts";
import { BASE_SITE_URL, getCanonicalUrl, generateBreadcrumbSchema } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "About: Building & Interior Materials",
  description:
    "IntriHub brings building and interior material shops together in one place: tiles, electrical, plywood, paint, hardware and POP.",
  alternates: {
    canonical: getCanonicalUrl("/about"),
  },
  openGraph: {
    title: "About: Building & Interior Materials | IntriHub",
    description:
      "Building and interior material shops in one place: tiles, electrical, plywood, paint, hardware and POP.",
    url: getCanonicalUrl("/about"),
    type: "website",
    siteName: "IntriHub",
    images: [
      {
        url: `${BASE_SITE_URL}/about/hero-facility.jpg`,
        width: 1200,
        height: 675,
        alt: "IntriHub Logistics and Architectural Procurement Center",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "About: Building & Interior Materials | IntriHub",
    description: "Building and interior material shops in one place: tiles, electrical, plywood, paint, hardware and POP.",
    images: [`${BASE_SITE_URL}/about/hero-facility.jpg`],
  },
};

const POINTS = [
  ["One cart", "Tiles, paint, plywood, electrical, hardware and POP."],
  ["Real shops", "Every seller is checked before they sell."],
  ["Easy returns", "Send it back within 7 days."],
];

export default function AboutPage() {
  const aboutPageSchema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${BASE_SITE_URL}/about#webpage`,
    name: "About IntriHub",
    url: `${BASE_SITE_URL}/about`,
    description:
      "IntriHub is an online marketplace for building and interior materials in Bengaluru and across India.",
    mainEntity: {
      "@type": "Organization",
      "@id": `${BASE_SITE_URL}/#organization`,
      name: "IntriHub",
      legalName: "IntriHub Private Limited",
      identifier: "U43299KA2026PTC230136",
      alternateName: ["IntriHub", "IntriHub QuickCommerce", "IntriHub Private Limited"],
      url: BASE_SITE_URL,
      logo: `${BASE_SITE_URL}/logo/intri-web-logo.png`,
      image: `${BASE_SITE_URL}/about/hero-facility.jpg`,
      foundingDate: "2026",
      email: "support@intrihub.com",
      telephone: "+91-70901-20211",
      founder: {
        "@type": "Person",
        name: "Sahil Sheikh",
        jobTitle: "Founder, CEO & CTO",
        email: "sahil@intrihub.com",
        sameAs: "https://www.instagram.com/sahil_sheikh78/",
        description:
          "Spearheading the technology infrastructure, platform architecture, and overall vision of Intrihub.",
      },
      employee: [
        {
          "@type": "Person",
          name: "Gulshan Ali",
          jobTitle: "Chief Operating Officer (COO)",
          email: "gulshan@intrihub.com",
          description:
            "Managing vendor relations, supply chain logistics, and ground operations to ensure lightning-fast execution.",
        },
        {
          "@type": "Person",
          name: "Vishal Poddar",
          jobTitle: "Chief Product Officer (CPO)",
          email: "vishal@intrihub.com",
          description:
            "Curating top-tier product catalogs, monitoring market trends, and ensuring the best value and variety for our customers.",
        },
      ],
      address: {
        "@type": "PostalAddress",
        streetAddress: "2858/4, Near Government High School, Begur Hobli, Mico Layout, Bangalore South",
        addressLocality: "Bangalore",
        addressRegion: "Karnataka",
        postalCode: "560076",
        addressCountry: "IN",
      },
    },
  };

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "About Us", url: "/about" },
  ]);

  return (
    <ShopPage page="about">
      <div className="f-hero">
        <div className="f-say">
          <h1>Every material. Every space.</h1>
          <p>IntriHub brings home and building shops together in one place.</p>
          <Link className="f-cta" href="/shop">Shop now <ArrowRight className="f-i" /></Link>
        </div>
        <div className="f-pic"><Image src="/about/hero-facility.jpg" alt="Building materials store" fill priority sizes="(max-width:767px) 100vw, 640px" /></div>
      </div>
      <section className="f-sec f-three">
        {POINTS.map(([t, d]) => <div key={t} className="f-card f-pad"><h2>{t}</h2><p className="f-mut">{d}</p></div>)}
      </section>
      <section className="f-sec">
        <div className="f-head"><h2>Our team</h2></div>
        <div className="f-team">{LEADERSHIP_TEAM.map((m) => <div key={m.name} className="f-card"><b>{m.name}</b><p className="f-mut">{m.role}</p></div>)}</div>
      </section>
      <section className="f-sec f-duo">
        <Link className="f-card f-box" href="/vendor/apply"><h2>Sell on IntriHub</h2><p className="f-mut">Apply with your shop details.</p></Link>
        <Link className="f-card f-box" href="/contact"><h2>Talk to us</h2><p className="f-mut">{PHONE_DISPLAY}</p></Link>
      </section>
      <p className="f-tiny">{COMPANY_NAME}, CIN {CIN}</p>
      <JsonLd data={aboutPageSchema} id="about-page-schema" />
      <JsonLd data={breadcrumbsSchema} id="about-breadcrumbs-schema" />
    </ShopPage>
  );
}
