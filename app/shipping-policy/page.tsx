import { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import { generateBreadcrumbSchema } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Shipping & Freight Policy",
  description: "IntriHub shipping policy: 60-minute express deliveries across Bengaluru and 3-7 day pallet freight delivery nationwide with breakage protection.",
  alternates: {
    canonical: "https://www.intrihub.com/shipping-policy",
  },
  openGraph: {
    title: "Shipping & Freight Policy | IntriHub Express Logistics",
    description: "IntriHub shipping policy: 60-minute express deliveries across Bengaluru and 3-7 day pallet freight delivery nationwide with breakage protection.",
    url: "https://www.intrihub.com/shipping-policy",
    type: "website",
    siteName: "IntriHub",
    images: [{ url: "https://www.intrihub.com/images/intrihub-og-image.jpg", width: 1200, height: 630, alt: "IntriHub Shipping Policy" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Shipping & Freight Policy | IntriHub Express Logistics",
    description: "IntriHub shipping policy: 60-minute express deliveries across Bengaluru and 3-7 day pallet freight delivery nationwide with breakage protection.",
    images: ["https://www.intrihub.com/images/intrihub-og-image.jpg"],
  },
};

const breadcrumbSchema = generateBreadcrumbSchema([
  { name: "Home", url: "/" },
  { name: "Shipping Policy", url: "/shipping-policy" },
]);


import React from "react";
import Link from "next/link";
import { Truck, Clock, ShieldCheck, MapPin, PackageCheck, AlertCircle, ArrowRight } from "lucide-react";
import PolicyLayout from "@/components/PolicyLayout";

const SHIPPING_SECTIONS = [
  { id: "packaging", title: "Heavy Freight & Pallet Packaging" },
  { id: "unloading", title: "Ground Floor Delivery & Site Unloading" },
  { id: "inspection", title: "Delivery Inspection & Verification" },
  { id: "coverage", title: "Serviceable Cities & Coverage" },
];

export default function ShippingPolicyPage() {
  return (
    <>
      <JsonLd schema={breadcrumbSchema} />
      <PolicyLayout
      currentTab="shipping"
      title="Shipping & Freight Policy"
      categoryTag="Delivery & Logistics"
      lastUpdated="August 2026"
      sections={SHIPPING_SECTIONS}
    >
      {/* 2 Feature Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-2">
        <div className="p-5 bg-orange-50/80 border border-orange-200/70 rounded-2xl flex items-start gap-3.5">
          <Truck className="text-[#F26522] shrink-0 mt-0.5" size={22} />
          <div>
            <h3 className="font-extrabold text-[#08264f] text-base">Standard Site Delivery</h3>
            <p className="text-xs sm:text-sm text-neutral-700 mt-1 leading-relaxed">
              Safe crate &amp; pallet logistics with doorstep offloading across Bengaluru and pan-India destinations.
            </p>
          </div>
        </div>
        <div className="p-5 bg-blue-50/80 border border-blue-200/70 rounded-2xl flex items-start gap-3.5">
          <Clock className="text-[#08264f] shrink-0 mt-0.5" size={22} />
          <div>
            <h3 className="font-extrabold text-[#08264f] text-base">60-Min Bengaluru &amp; Pan-India 3–7 Days</h3>
            <p className="text-xs sm:text-sm text-neutral-700 mt-1 leading-relaxed">
              60-minute instant delivery in Bengaluru via micro-dark stores, and 3–7 business day nationwide delivery across India.
            </p>
          </div>
        </div>
      </div>

      <section id="packaging" className="space-y-2.5 pt-4 border-t border-neutral-200 scroll-mt-32">
        <h2 className="text-lg sm:text-xl font-extrabold text-[#08264f] flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#08264f]/10 text-[#08264f] flex items-center justify-center text-xs font-extrabold">1</span>
          Heavy Freight & Reinforced Pallet Packaging
        </h2>
        <p className="text-neutral-700">
          Heavy construction materials, large-format porcelain slabs, and fragile vitrified tiles require reinforced freight packaging. All tile shipments are secured in shrink-wrapped, corner-guarded wooden crates or pallets to eliminate transit shock and breakage.
        </p>
      </section>

      <section id="unloading" className="space-y-2.5 pt-6 border-t border-neutral-200 scroll-mt-32">
        <h2 className="text-lg sm:text-xl font-extrabold text-[#08264f] flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#08264f]/10 text-[#08264f] flex items-center justify-center text-xs font-extrabold">2</span>
          Ground Floor Delivery & Site Unloading
        </h2>
        <p className="text-neutral-700">
          Standard logistics rates cover curbside or ground-floor drop-off at your registered site address. If you require manual carrying to upper floor units or basement staging areas without hydraulic lift access, site labor coordination can be arranged directly with the delivery crew.
        </p>
      </section>

      <section id="inspection" className="space-y-2.5 pt-6 border-t border-neutral-200 scroll-mt-32">
        <h2 className="text-lg sm:text-xl font-extrabold text-[#08264f] flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#08264f]/10 text-[#08264f] flex items-center justify-center text-xs font-extrabold">3</span>
          Delivery Inspection & Verification
        </h2>
        <p className="text-neutral-700">
          We recommend inspecting external cartons upon arrival with the delivery driver. If you notice external carton impact or damage, please note it on the Proof of Delivery (POD) receipt and submit photos via our <strong>Damage Protection Guarantee</strong> for instant replacement dispatch.
        </p>
      </section>

      <section id="coverage" className="space-y-2.5 pt-6 border-t border-neutral-200 scroll-mt-32">
        <h2 className="text-lg sm:text-xl font-extrabold text-[#08264f] flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#08264f]/10 text-[#08264f] flex items-center justify-center text-xs font-extrabold">4</span>
          Serviceable Cities &amp; Coverage
        </h2>
        <p className="text-neutral-700">
          IntriHub provides dual-tier delivery coverage across India:
        </p>
        <ul className="list-disc list-inside space-y-1.5 text-neutral-600 pl-2">
          <li><strong>Bengaluru Metro</strong>: 60-minute instant site delivery across all zones from local micro-dark stores.</li>
          <li><strong>Pan-India (Nationwide)</strong>: 3 to 7 business day standard delivery across all 28 states and 8 Union Territories, transitioning to 60-minute instant delivery city-by-city as local vendor partner hubs go live.</li>
        </ul>
      </section>

      {/* Action Footer Callout */}
      <div className="mt-8 pt-6 border-t border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-neutral-50 p-5 rounded-2xl">
        <div>
          <h4 className="font-bold text-neutral-900 text-sm">Tracking an existing shipment or freight consignment?</h4>
          <p className="text-xs text-neutral-500 mt-0.5">Use your Order ID / LR number in your account order tracker.</p>
        </div>
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#08264f] hover:bg-[#022046] text-white font-bold text-xs shadow-xs transition-colors shrink-0"
        >
          <span>Track My Order</span>
          <ArrowRight size={14} />
        </Link>
      </div>
    </PolicyLayout>
    </>
  );
}
