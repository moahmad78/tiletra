import { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCategoryBySlug } from "@/lib/actions/categories";
import { getProducts } from "@/lib/actions/products";
import ShopPage from "@/components/fresh/ShopPage";
import CategoryCatalogClient from "@/components/CategoryCatalogClient";
import JsonLd from "@/components/JsonLd";
import {
  BASE_SITE_URL,
  getCanonicalUrl,
  truncateAtWord,
  generateBreadcrumbSchema,
  generateItemListSchema,
  generateFAQSchema,
  generateLocalBusinessCategorySchema,
} from "@/lib/seo";
import { SEO_LOCATIONS, getLocationBySlug } from "@/lib/data/seo-locations";
import { categories as allCategories } from "@/lib/data/categories";
import LocationSeoIntro from "@/components/seo/LocationSeoIntro";
import { getCategorySeo } from "@/lib/data/category-seo";
import { ChevronRight } from "lucide-react";

// Cache generated location pages at the edge for 24 hours (ISR) to ensure sub-800ms TTFB under concurrency
export const revalidate = 86400;

export async function generateStaticParams() {
  const params: { category: string; location: string }[] = [];
  for (const cat of allCategories) {
    for (const loc of SEO_LOCATIONS) {
      params.push({ category: cat.slug, location: loc.slug });
    }
  }
  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string; location: string }>;
}): Promise<Metadata> {
  const { category: categorySlug, location: locationSlug } = await params;

  const [category, location] = [
    await getCategoryBySlug(categorySlug),
    getLocationBySlug(locationSlug),
  ];

  if (!category || !location) {
    return { title: "Location Not Found" };
  }

  const canonicalUrl = getCanonicalUrl(`/shop/${category.slug}/${location.slug}`);
  let cleanTitle = `${category.name} in ${location.name}`;
  if (cleanTitle.length > 48) {
    cleanTitle = truncateAtWord(cleanTitle, 48);
  }
  const subAreasText = location.serviceableSubAreas?.slice(0, 2).join(", ") || location.area;
  const description = truncateAtWord(
    `Buy ${category.name} in ${location.name === location.city ? location.name : `${location.name}, ${location.city}`} at factory rates with GST invoice. ${location.dispatchWindow} to ${subAreasText}.`,
    158
  );

  return {
    title: cleanTitle,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    // SEO plan Option A (19 Dec 2026): pages for the same area were ~74% identical,
    // so only the /areas/<area> hub is indexed. This page stays live for shoppers.
    robots: { index: false, follow: true },
    openGraph: {
      title: `${cleanTitle} | IntriHub`,
      description,
      url: canonicalUrl,
      type: "website",
      siteName: "IntriHub",
      images: [{ url: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`, alt: `${category.name} in ${location.name}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${cleanTitle} | IntriHub`,
      description,
      images: [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`],
    },
  };
}

export default async function CategoryLocationPage({
  params,
}: {
  params: Promise<{ category: string; location: string }>;
}) {
  const { category: categorySlug, location: locationSlug } = await params;

  const [category, products] = await Promise.all([
    getCategoryBySlug(categorySlug),
    getProducts({ categorySlug }),
  ]);

  const location = getLocationBySlug(locationSlug);

  if (!category || !location) {
    notFound();
  }

  const seo = getCategorySeo(categorySlug);
  const placeName = location.name === location.city ? location.name : `${location.name}, ${location.city}`;
  const naturalH1 = `${category.name} Provider in ${placeName}`;

  // 1. Breadcrumbs Schema & UI Data
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    { name: category.name, url: `/shop/${category.slug}` },
    { name: location.name, url: `/shop/${category.slug}/${location.slug}` },
  ];
  const breadcrumbsSchema = generateBreadcrumbSchema(breadcrumbItems);

  // 2. Product Catalog Schema
  const itemListSchema = generateItemListSchema(
    products.map((p, idx) => ({
      name: p.name,
      url: `/product/${p.slug}`,
      image: p.images?.[0],
      position: idx + 1,
    }))
  );

  // 3. LocalBusiness Schema
  const localBusinessSchema = generateLocalBusinessCategorySchema({
    categoryName: category.name,
    categorySlug: category.slug,
    locationName: location.name,
    locationArea: location.area,
    pincodes: location.pincodes,
  });

  // 4. Combined Location-Specific FAQs
  const combinedFaqs = [
    ...(location.localFaqs || []),
    ...seo.faqs,
    {
      question: `How does IntriHub handle bulk contractor orders for ${category.name} in ${location.name}?`,
      answer: `We provide dedicated trade managers, customized GST tax invoices, and scheduled multi-drop site deliveries for builders and interior studios operating across ${location.name} and ${location.area}.`,
    },
  ];
  const faqSchema = generateFAQSchema(combinedFaqs);

  return (
    <>
      <JsonLd data={breadcrumbsSchema} id="location-breadcrumbs-schema" />
      <JsonLd data={itemListSchema} id="location-itemlist-schema" />
      <JsonLd data={localBusinessSchema} id="location-localbusiness-schema" />
      <JsonLd data={faqSchema} id="location-faq-schema" />

      <ShopPage page="shop">
        <nav aria-label="Breadcrumb" className="f-crumb">
          <Link href="/shop">Shop</Link><ChevronRight size={14} />
          <Link href={`/shop/${category.slug}`}>{category.name}</Link><ChevronRight size={14} />
          <Link href={`/areas/${location.slug}`}>{location.name}</Link>
        </nav>
        <div className="f-ph">
          <h1 className="f-t">{naturalH1}</h1>
          <p className="f-mut">Verified building and interior materials, sent quickly to {location.name} ({location.pincodes.join(", ")})</p>
        </div>
        <CategoryCatalogClient products={products} categoryName={`${category.name}, ${location.name}`} headingLevel="h2" />
        <div className="mt-8"><LocationSeoIntro categoryName={category.name} location={location} /></div>
        {combinedFaqs.length > 0 && (
          <section className="f-sec">
            <div className="f-head"><h2>Questions</h2></div>
            <div className="f-card f-fold">{combinedFaqs.map((faq) => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}</div>
          </section>
        )}
      </ShopPage>
    </>
  );
}
