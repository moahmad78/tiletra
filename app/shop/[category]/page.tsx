import { Metadata } from "next";
import Link from "next/link";
import { getCategoryBySlug } from "@/lib/actions/categories";
import { getProducts } from "@/lib/actions/products";
import ShopPage from "@/components/fresh/ShopPage";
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
import { CATEGORY_LINKS } from "@/lib/data/category-links";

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
  const links = CATEGORY_LINKS[category.slug] || [];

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
      <ShopPage page="shop">
        <CategoryCatalogClient products={categoryProducts} categoryName={category.name} />

        {/* The FAQ data for search engines (JSON-LD above) repeats exactly this text. */}
        <div className="f-card f-fold">
          <details>
            <summary><h2 className="f-sumh">{seo.seoHeading || category.name}</h2></summary>
            <p>{seo.introContent}</p>
          </details>
          {seo.faqs.map((faq) => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}
        </div>
        {links.length > 0 && (
          <nav className="f-lookups" aria-label={`More in ${category.name}`}>{links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
        )}
      </ShopPage>
    </>
  );
}
