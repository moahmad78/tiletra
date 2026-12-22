import { Metadata } from "next";
import { getCategoryBySlug } from "@/lib/actions/categories";
import { getProducts } from "@/lib/actions/products";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CategoryCatalogClient from "@/components/CategoryCatalogClient";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getRedirectForPath } from "@/lib/redirects";
import {
  BASE_SITE_URL,
  getCanonicalUrl,
  truncateAtWord,
  generateBreadcrumbSchema,
  generateItemListSchema,
  generateFAQSchema,
  generateLocalBusinessCategorySchema,
} from "@/lib/seo";
import JsonLd from "@/components/JsonLd";
import { getCategorySeo, isCategoryIndexable } from "@/lib/data/category-seo";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category: categorySlug } = await params;
  const category = await getCategoryBySlug(categorySlug);

  if (!category) {
    const redirectRecord = await getRedirectForPath(`/shop/${categorySlug}`);
    if (redirectRecord) {
      return {
        title: "Redirecting...",
        alternates: {
          canonical: getCanonicalUrl(redirectRecord.toPath),
        },
      };
    }

    return {
      title: "Category Not Found",
      description: "Explore interior and construction products across top categories on IntriHub.",
      robots: {
        index: false,
        follow: false,
        nocache: true,
        googleBot: {
          index: false,
          follow: false,
        },
      },
    };
  }

  const [seo, categoryProducts] = await Promise.all([
    Promise.resolve(getCategorySeo(category.slug)),
    getProducts({ categorySlug: category.slug }),
  ]);
  const indexable = isCategoryIndexable(category.slug, categoryProducts.length, seo);
  let cleanMetaTitle = seo.metaTitle.replace(/\s*\|\s*IntriHub/gi, "").trim();
  if (cleanMetaTitle.length > 48) {
    cleanMetaTitle = truncateAtWord(cleanMetaTitle, 48);
  }
  const canonicalUrl = getCanonicalUrl(`/shop/${category.slug}`);

  return {
    title: cleanMetaTitle,
    description: seo.metaDescription,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: {
      index: indexable,
      follow: true,
      googleBot: {
        index: indexable,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title: `${cleanMetaTitle} | IntriHub`,
      description: seo.metaDescription,
      url: canonicalUrl,
      type: "website",
      siteName: "IntriHub",
      images: [
        {
          url: category.image && !category.image.includes("placeholder")
            ? (category.image.startsWith("http") ? category.image : `${BASE_SITE_URL}${category.image.startsWith("/") ? category.image : `/${category.image}`}`)
            : `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
          alt: `${category.name} on IntriHub`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${cleanMetaTitle} | IntriHub`,
      description: seo.metaDescription,
      images: [
        category.image && !category.image.includes("placeholder")
          ? (category.image.startsWith("http") ? category.image : `${BASE_SITE_URL}${category.image.startsWith("/") ? category.image : `/${category.image}`}`)
          : `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
      ],
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category: categorySlug } = await params;
  const [category, categoryProducts] = await Promise.all([
    getCategoryBySlug(categorySlug),
    getProducts({ categorySlug }),
  ]);

  if (!category) {
    const redirectRecord = await getRedirectForPath(`/shop/${categorySlug}`);
    if (redirectRecord && redirectRecord.toPath) {
      if (redirectRecord.statusCode === 302 || redirectRecord.statusCode === 307) {
        redirect(redirectRecord.toPath);
      }
      permanentRedirect(redirectRecord.toPath);
    }
    notFound();
  }

  const seo = getCategorySeo(categorySlug);

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Shop", url: "/shop" },
    { name: category.name, url: `/shop/${category.slug}` },
  ]);

  // List first 10 visible products for ItemList schema
  const itemListSchema = generateItemListSchema(
    categoryProducts.slice(0, 10).map((p, idx) => ({
      name: p.name,
      url: `/product/${p.slug}`,
      image: p.images?.[0],
      position: idx + 1,
    }))
  );

  const localBusinessSchema = generateLocalBusinessCategorySchema({
    categoryName: category.name,
    categorySlug: category.slug,
  });

  // Mirror visible FAQs exactly in FAQ schema
  const faqSchema = seo.faqs.length > 0 ? generateFAQSchema(seo.faqs) : null;

  return (
    <>
      <JsonLd data={breadcrumbsSchema} id="category-breadcrumbs-schema" />
      <JsonLd data={itemListSchema} id="category-itemlist-schema" />
      <JsonLd data={localBusinessSchema} id="category-localbusiness-schema" />
      {faqSchema && <JsonLd data={faqSchema} id="category-faq-schema" />}
      <main className="min-h-screen flex flex-col bg-[#F3F4F5] pt-[56px] md:pt-[175px] lg:pt-[180px]">
        <Header />

        {/* Category Catalog & Products Grid */}
        <section className="py-6 sm:py-8 md:py-10 flex-1">
          <div className="w-full max-w-[1400px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8">
            <CategoryCatalogClient
              products={categoryProducts}
              categoryName={category.name}
            />

            {/* Editorial Category Intro & FAQs (mirrors JSON-LD FAQPage) */}
            <div className="mt-10 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#052A51] mb-3">
                {seo.seoHeading || category.name}
              </h2>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                {seo.introContent}
              </p>

              {seo.faqs.length > 0 && (
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <h3 className="text-base font-bold text-[#052A51] mb-4">
                    Frequently Asked Questions
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {seo.faqs.map((faq) => (
                      <div
                        key={faq.question}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
                          {faq.question}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <Footer />
      </main>
    </>
  );
}
