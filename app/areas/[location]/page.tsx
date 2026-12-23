import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/JsonLd";
import { SEO_LOCATIONS, getLocationBySlug } from "@/lib/data/seo-locations";
import { getAreaHubCategories, isAreaHubIndexable } from "@/lib/area-hubs";
import { getCategories } from "@/lib/actions/categories";
import {
  BASE_SITE_URL,
  getCanonicalUrl,
  truncateAtWord,
  generateBreadcrumbSchema,
  generateFAQSchema,
} from "@/lib/seo";
import { ChevronRight, Home, MapPin, Truck, ArrowRight } from "lucide-react";

export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return SEO_LOCATIONS.map((loc) => ({ location: loc.slug }));
}

function placeNameOf(loc: { name: string; city: string }) {
  return loc.name === loc.city ? loc.name : `${loc.name}, ${loc.city}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ location: string }>;
}): Promise<Metadata> {
  const { location: slug } = await params;
  const location = getLocationBySlug(slug);
  if (!location) return { title: "Area Not Found" };

  const canonicalUrl = getCanonicalUrl(`/areas/${location.slug}`);
  const title = truncateAtWord(`Building Materials in ${location.name}`, 48);
  const subAreas = location.serviceableSubAreas.slice(0, 3).join(", ");
  const description = truncateAtWord(
    `Tiles, plywood, electrical, plumbing and building materials delivered in ${placeNameOf(location)}, including ${subAreas}. GST invoice on every order.`,
    158
  );

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    robots: isAreaHubIndexable(location) ? undefined : { index: false, follow: true },
    openGraph: {
      title: `${title} | IntriHub`,
      description,
      url: canonicalUrl,
      type: "website",
      siteName: "IntriHub",
      images: [{ url: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`, alt: `IntriHub in ${location.name}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | IntriHub`,
      description,
      images: [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`],
    },
  };
}

export default async function AreaHubPage({ params }: { params: Promise<{ location: string }> }) {
  const { location: slug } = await params;
  const location = getLocationBySlug(slug);
  if (!location) notFound();

  const placeName = placeNameOf(location);
  const hubCategories = getAreaHubCategories(location.slug, await getCategories());
  const nearbyAreas = SEO_LOCATIONS.filter(
    (l) => l.city === location.city && l.slug !== location.slug
  ).slice(0, 8);
  const introParagraphs = location.uniqueIntro.split(/\n\s*\n/).filter(Boolean);

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Areas We Serve", url: "/areas" },
    { name: location.name, url: `/areas/${location.slug}` },
  ]);
  const faqSchema = location.localFaqs.length > 0 ? generateFAQSchema(location.localFaqs) : null;

  return (
    <>
      <JsonLd data={breadcrumbsSchema} id="area-breadcrumbs-schema" />
      {faqSchema && <JsonLd data={faqSchema} id="area-faq-schema" />}

      <main className="min-h-screen flex flex-col bg-[#f3f7fc] pt-[56px] md:pt-[190px]">
        <Header />

        <div className="w-full max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-4 overflow-x-auto whitespace-nowrap py-1"
          >
            <Link href="/" className="hover:text-[#F26522] flex items-center gap-1">
              <Home size={13} />
              <span>Home</span>
            </Link>
            <ChevronRight size={13} className="text-gray-400 shrink-0" />
            <Link href="/areas" className="hover:text-[#F26522]">
              Areas We Serve
            </Link>
            <ChevronRight size={13} className="text-gray-400 shrink-0" />
            <span className="text-[#08264f] font-bold">{location.name}</span>
          </nav>

          <header className="mb-8">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#08264f] tracking-tight">
              Building Materials in {placeName}
            </h1>
            <p className="text-sm text-gray-600 mt-3 leading-relaxed max-w-3xl">{location.localContext}</p>
            <div className="flex flex-wrap gap-2 mt-4 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Truck size={13} /> {location.dispatchWindow}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                <MapPin size={13} /> {location.area} · PIN {location.pincodes.join(", ")}
              </span>
            </div>
          </header>

          {hubCategories.length > 0 && (
            <section className="mb-10">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#08264f] mb-4">
                Shop materials for {location.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {hubCategories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/shop/${cat.slug}/${location.slug}`}
                    className="flex items-center justify-between bg-white rounded-2xl p-4 border border-gray-200 hover:border-[#F26522]/50 hover:shadow-sm transition-all"
                  >
                    <span className="font-bold text-[#08264f]">
                      {cat.name} in {location.name}
                    </span>
                    <ArrowRight size={16} className="text-[#F26522]" />
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="mb-10 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#08264f] mb-4">
              Supplying sites across {location.name}
            </h2>
            <div className="space-y-3 text-sm text-gray-700 leading-relaxed">
              {introParagraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            <h3 className="text-base font-extrabold text-[#08264f] mt-6 mb-2">Localities we deliver to</h3>
            <ul className="flex flex-wrap gap-2">
              {location.serviceableSubAreas.map((sub) => (
                <li key={sub} className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-md">
                  {sub}
                </li>
              ))}
            </ul>

            <h3 className="text-base font-extrabold text-[#08264f] mt-6 mb-2">Delivery and billing</h3>
            <p className="text-sm text-gray-700 leading-relaxed">
              {location.deliveryPolicyNote} Route: {location.logisticsCorridor}.
            </p>

            {location.popularCategories.length > 0 && (
              <>
                <h3 className="text-base font-extrabold text-[#08264f] mt-6 mb-2">
                  Often ordered in {location.name}
                </h3>
                <p className="text-sm text-gray-700">{location.popularCategories.join(" · ")}</p>
              </>
            )}
          </section>

          {location.localFaqs.length > 0 && (
            <section className="mb-10 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#08264f] mb-5">
                Questions about delivery in {location.name}
              </h2>
              <div className="space-y-3">
                {location.localFaqs.map((faq, i) => (
                  <details key={i} className="group rounded-2xl border border-gray-200 bg-gray-50/50 overflow-hidden">
                    <summary className="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer list-none font-bold text-sm text-gray-800">
                      <span>{faq.question}</span>
                      <ChevronRight size={16} className="text-gray-400 shrink-0 transition-transform group-open:rotate-90" />
                    </summary>
                    <div className="px-5 pb-4 pt-3 text-sm text-gray-600 leading-relaxed border-t border-gray-200/60 bg-white">
                      {faq.answer}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          {nearbyAreas.length > 0 && (
            <section className="mb-4">
              <h2 className="text-lg font-extrabold text-[#08264f] mb-3">Nearby areas in {location.city}</h2>
              <div className="flex flex-wrap gap-2">
                {nearbyAreas.map((l) => (
                  <Link
                    key={l.slug}
                    href={`/areas/${l.slug}`}
                    className="text-xs font-bold text-[#08264f] hover:text-[#F26522] bg-white px-3 py-1.5 rounded-lg border border-gray-200"
                  >
                    {l.name}
                  </Link>
                ))}
                <Link href="/areas" className="text-xs font-bold text-[#F26522] px-3 py-1.5 hover:underline">
                  All areas
                </Link>
              </div>
            </section>
          )}
        </div>

        <Footer />
      </main>
    </>
  );
}
