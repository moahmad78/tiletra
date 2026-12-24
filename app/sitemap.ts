import { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { BASE_SITE_URL } from "@/lib/seo";
import { BUYING_GUIDES } from "@/lib/guides-data";
import { products as defaultProducts } from "@/lib/data/products";
import { categories as defaultCategories } from "@/lib/data/categories";
import { SEO_PAGES_SEED_DATA } from "@/prisma/seed-seo-pages";
import { SEO_PAGES_BATCH2_DATA } from "@/prisma/seed-seo-pages-batch2";
import { getIndexableAreaHubs } from "@/lib/area-hubs";
import { getCategorySeo, isCategoryIndexable } from "@/lib/data/category-seo";
import { isFinalCategorySlug, resolveCanonicalCategorySlug } from "@/lib/redirects/category-map";
import { USP_ITEMS } from "@/lib/data/usps";
import { SEO_KEYWORDS } from "@/lib/seo-keywords";
import { getKeywordLandingContent } from "@/lib/seo-keyword-content";

// Real date the static/programmatic landing-page content last changed.
// Bump this when that content is edited. Never use new Date() here: a lastmod
// that changes on every request tells Google the dates are meaningless.
const CONTENT_LAST_UPDATED = new Date("2026-12-16T00:00:00.000Z");

function keywordLastModified(slug: string): Date {
  const landing = getKeywordLandingContent(slug);
  return landing ? new Date(`${landing.updated}T00:00:00.000Z`) : CONTENT_LAST_UPDATED;
}

function areaHubRoutes(): MetadataRoute.Sitemap {
  return getIndexableAreaHubs().map((loc) => ({
    url: `${BASE_SITE_URL}/areas/${loc.slug}`,
    lastModified: AREA_HUBS_LAST_UPDATED,
    changeFrequency: "monthly" as const,
    priority: loc.zoneType === "commercial" || loc.zoneType === "tech_hub" ? 0.75 : 0.7,
  }));
}

const AREA_HUBS_LAST_UPDATED = new Date("2026-12-21T00:00:00.000Z");

export const revalidate = 3600; // Revalidate every 1 hour

// Strict regex patterns for paths that MUST NEVER appear in public sitemap
const EXCLUDED_SITEMAP_PATTERNS = [
  /^\/account(\/.*)?$/i,
  /^\/admin(\/.*)?$/i,
  /^\/vendor(?!\/apply$).*$/i, // excludes /vendor/* except /vendor/apply
  /^\/cpo(\/.*)?$/i,
  /^\/cart(\/.*)?$/i,
  /^\/checkout(\/.*)?$/i,
  /^\/checkout-v2(\/.*)?$/i,
  /^\/wishlist(\/.*)?$/i,
  /^\/delete-account(\/.*)?$/i,
  /^\/api(\/.*)?$/i,
  /^\/upload(\/.*)?$/i,
  /^\/designs(\/.*)?$/i, // Redirects to /shop
];

const INSPIRATION_TREND_SLUGS = [
  "matte-tiles-bangalore",
  "terracotta-look-tiles",
  "sandstone-effect-tiles",
  "warm-travertine-tiles",
  "honey-oak-wood-tiles",
  "e0-grade-plywood",
  "plywood-veneer-designs",
  "modular-plywood-furniture",
  "acoustic-panels-interior",
  "nature-inspired-laminates",
];

function isPublicIndexableUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    const path = parsed.pathname.toLowerCase();

    // Must not match any excluded private/auth pattern
    if (EXCLUDED_SITEMAP_PATTERNS.some((pattern) => pattern.test(path))) {
      return false;
    }

    // Must not contain obvious test product slugs
    if (path.includes("test-") || path.includes("-test") || path.includes("/test")) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${BASE_SITE_URL}`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${BASE_SITE_URL}/shop`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/categories`,
      lastModified: new Date("2026-09-28T00:00:00.000Z"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/building-materials-online`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/areas`,
      lastModified: new Date("2026-09-25T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_SITE_URL}/guides`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_SITE_URL}/guides/vitrified-tiles-online-buying-guide`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/guides/diwali-home-renovation-2026-materials-checklist`,
      lastModified: new Date("2026-10-08T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/guides/hardware-material-online-buying-guide-india`,
      lastModified: new Date("2026-10-14T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/guides/hardware-shop-online-marketing-ecommerce-guide`,
      lastModified: new Date("2026-10-14T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_SITE_URL}/inspiration`,
      lastModified: new Date("2026-09-29T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    ...INSPIRATION_TREND_SLUGS.map((slug) => ({
      url: `${BASE_SITE_URL}/${slug}`,
      lastModified: new Date("2026-09-28T00:00:00.000Z"),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    {
      url: `${BASE_SITE_URL}/for-architects`,
      lastModified: new Date("2026-09-20T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_SITE_URL}/for-interior-designers`,
      lastModified: new Date("2026-09-20T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_SITE_URL}/for-contractors`,
      lastModified: new Date("2026-09-20T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_SITE_URL}/about`,
      lastModified: new Date("2026-09-15T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_SITE_URL}/why-intrihub`,
      lastModified: new Date("2026-09-28T00:00:00.000Z"),
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...USP_ITEMS.map((usp) => ({
      url: `${BASE_SITE_URL}/${usp.slug}`,
      lastModified: new Date("2026-09-20T00:00:00.000Z"),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    {
      url: `${BASE_SITE_URL}/founder`,
      lastModified: new Date("2026-09-15T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_SITE_URL}/contact`,
      lastModified: new Date("2026-09-01T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_SITE_URL}/faq`,
      lastModified: new Date("2026-09-01T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_SITE_URL}/vendor/apply`,
      lastModified: new Date("2026-09-10T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_SITE_URL}/pan-india-delivery`,
      lastModified: new Date("2026-09-28T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_SITE_URL}/shipping-policy`,
      lastModified: new Date("2026-08-15T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_SITE_URL}/returns-policy`,
      lastModified: new Date("2026-08-15T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_SITE_URL}/terms`,
      lastModified: new Date("2026-08-15T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_SITE_URL}/privacy-policy`,
      lastModified: new Date("2026-08-15T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_SITE_URL}/bulk-orders`,
      lastModified: new Date("2026-09-20T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  try {
    const [categories, products, dbGuides] = await Promise.all([
      prisma.category.findMany({
        select: {
          slug: true,
          name: true,
          updatedAt: true,
        },
      }),
      prisma.product.findMany({
        where: {
          approvalStatus: "approved",
          status: "active",
        },
        select: {
          slug: true,
          updatedAt: true,
          categorySlug: true,
          vendorId: true,
          vendor: { select: { isOnline: true } },
          category: { select: { slug: true, parent: { select: { slug: true } } } },
        },
      }),
      ((prisma as any).guidePost?.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { lte: new Date() },
        },
        select: {
          slug: true,
          updatedAt: true,
        },
      }) ?? Promise.resolve([])).catch(() => []),
    ]);

    const seoPages = [...SEO_PAGES_SEED_DATA, ...SEO_PAGES_BATCH2_DATA];

    // Buying Guide Routes (from database with static fallback)
    const resolvedGuides =
      dbGuides && dbGuides.length > 0
        ? dbGuides.map((g: { slug: string; updatedAt?: Date | null }) => ({
            slug: g.slug,
            updatedAt: g.updatedAt,
          }))
        : BUYING_GUIDES.map((g: { slug: string; updatedAt?: string | Date | null }) => ({
            slug: g.slug,
            updatedAt: new Date(g.updatedAt || Date.now()),
          }));

    const guideRoutes: MetadataRoute.Sitemap = resolvedGuides
      .filter((g: { slug: string }) => Boolean(g.slug) && !g.slug.toLowerCase().includes("test"))
      .map((g: { slug: string; updatedAt?: Date | null }) => ({
        url: `${BASE_SITE_URL}/guides/${encodeURIComponent(g.slug)}`,
        lastModified: g.updatedAt instanceof Date ? g.updatedAt : CONTENT_LAST_UPDATED,
        changeFrequency: "weekly",
        priority: 0.85,
      }));

    // Same rule as the category page (getProducts): items stored under an old slug
    // count for the final category, and items of an offline shop do not.
    const liveCounts = new Map<string, number>();
    for (const p of products) {
      if (p.vendorId && !p.vendor?.isOnline) continue;
      const finals = new Set(
        [p.categorySlug, p.category?.slug, p.category?.parent?.slug]
          .filter((s): s is string => Boolean(s))
          .map(resolveCanonicalCategorySlug)
      );
      for (const slug of finals) liveCounts.set(slug, (liveCounts.get(slug) || 0) + 1);
    }

    const resolvedCategories =
      categories.length > 0
        ? categories.map((c: { slug: string; name: string; updatedAt?: Date | null }) => ({
            slug: c.slug,
            name: c.name,
            updatedAt: c.updatedAt,
            productCount: liveCounts.get(c.slug) || 0,
          }))
        : defaultCategories.map((c: { slug: string; name: string; updatedAt?: Date | null; productCount?: number }) => ({
            slug: c.slug,
            name: c.name,
            updatedAt: CONTENT_LAST_UPDATED,
            productCount: c.productCount || 0,
          }));

    const resolvedProducts =
      products.length > 0
        ? products
        : defaultProducts
            .filter((p: { status?: string; slug: string }) => (p.status || "active") === "active" && !p.slug.toLowerCase().includes("test"))
            .map((p: { slug: string }) => ({ slug: p.slug, updatedAt: CONTENT_LAST_UPDATED }));

    const categoryRoutes: MetadataRoute.Sitemap = resolvedCategories
      .filter((cat: { slug: string; productCount: number }) => {
        if (!cat.slug || cat.slug.toLowerCase().includes("test")) return false;
        if (!isFinalCategorySlug(cat.slug)) return false;
        const seo = getCategorySeo(cat.slug);
        return isCategoryIndexable(cat.slug, cat.productCount, seo);
      })
      .map((cat: { slug: string; updatedAt?: Date | null }) => ({
        url: `${BASE_SITE_URL}/shop/${encodeURIComponent(cat.slug)}`,
        lastModified: cat.updatedAt instanceof Date ? cat.updatedAt : new Date("2026-09-29T00:00:00.000Z"),
        changeFrequency: "daily",
        priority: 0.85,
      }));

    const productRoutes: MetadataRoute.Sitemap = resolvedProducts
      .filter((prod: { slug: string }) => Boolean(prod.slug) && !prod.slug.toLowerCase().includes("test"))
      .map((prod: { slug: string; updatedAt?: Date | null }) => ({
        url: `${BASE_SITE_URL}/product/${encodeURIComponent(prod.slug)}`,
        lastModified: prod.updatedAt instanceof Date ? prod.updatedAt : CONTENT_LAST_UPDATED,
        changeFrequency: "weekly",
        priority: 0.8,
      }));

    // Area hubs (Option A). Category x area pages are noindex and stay out.
    const locationRoutes: MetadataRoute.Sitemap = areaHubRoutes();

    // Dynamic SEO Keyword Landing Page routes (Strictly primary slugs, zero aliases)
    const seoLandingRoutes: MetadataRoute.Sitemap = seoPages
      .filter((page) => Boolean(page.slug) && !page.slug.toLowerCase().includes("test"))
      .map((page) => ({
        url: `${BASE_SITE_URL}/${page.slug}`,
        lastModified: CONTENT_LAST_UPDATED,
        changeFrequency: page.pageType === "PRICE_INTENT" ? ("weekly" as const) : ("monthly" as const),
        priority: page.pageType === "CATEGORY" ? 0.8 : 0.6,
      }));

    // QuickCommerce & Local Dukan SEO Keywords
    const seoKeywordRoutes: MetadataRoute.Sitemap = SEO_KEYWORDS.map((item) => ({
      url: `${BASE_SITE_URL}/${item.slug}`,
      lastModified: keywordLastModified(item.slug),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    }));

    // Deduplicate entries by canonical URL and filter out non-public/private/test URLs
    const allRoutes = [
      ...staticRoutes,
      ...guideRoutes,
      ...categoryRoutes,
      ...locationRoutes,
      ...productRoutes,
      ...seoLandingRoutes,
      ...seoKeywordRoutes,
    ];

    const uniqueMap = new Map<string, MetadataRoute.Sitemap[number]>();
    for (const route of allRoutes) {
      if (!uniqueMap.has(route.url) && isPublicIndexableUrl(route.url)) {
        uniqueMap.set(route.url, route);
      }
    }

    return Array.from(uniqueMap.values());
  } catch (error) {
    console.error("Error generating dynamic sitemap from DB, falling back to static catalog:", error);

    const fallbackCategoryRoutes: MetadataRoute.Sitemap = defaultCategories
      .filter((cat) => {
        if (!cat.slug || cat.slug.toLowerCase().includes("test")) return false;
        if (!isFinalCategorySlug(cat.slug)) return false;
        const seo = getCategorySeo(cat.slug);
        return isCategoryIndexable(cat.slug, cat.productCount, seo);
      })
      .map((cat) => ({
        url: `${BASE_SITE_URL}/shop/${encodeURIComponent(cat.slug)}`,
        lastModified: new Date("2026-09-29T00:00:00.000Z"),
        changeFrequency: "daily",
        priority: 0.85,
      }));

    const fallbackProductRoutes: MetadataRoute.Sitemap = defaultProducts
      .filter((p) => Boolean(p.slug) && (p.status || "active") === "active" && !p.slug.toLowerCase().includes("test"))
      .map((prod) => ({
        url: `${BASE_SITE_URL}/product/${encodeURIComponent(prod.slug)}`,
        lastModified: CONTENT_LAST_UPDATED,
        changeFrequency: "weekly",
        priority: 0.8,
      }));

    const fallbackLocationRoutes: MetadataRoute.Sitemap = areaHubRoutes();

    const fallbackSeoRoutes: MetadataRoute.Sitemap = SEO_PAGES_SEED_DATA.map((page) => ({
      url: `${BASE_SITE_URL}/${page.slug}`,
      lastModified: CONTENT_LAST_UPDATED,
      changeFrequency: page.pageType === "PRICE_INTENT" ? ("weekly" as const) : ("monthly" as const),
      priority: page.pageType === "CATEGORY" ? 0.8 : 0.6,
    }));

    const fallbackGuideRoutes: MetadataRoute.Sitemap = BUYING_GUIDES.map((g) => ({
      url: `${BASE_SITE_URL}/guides/${g.slug}`,
      lastModified: new Date(g.updatedAt || Date.now()),
      changeFrequency: "weekly",
      priority: 0.85,
    }));

    const fallbackSeoKeywordRoutes: MetadataRoute.Sitemap = SEO_KEYWORDS.map((item) => ({
      url: `${BASE_SITE_URL}/${item.slug}`,
      lastModified: keywordLastModified(item.slug),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    }));

    const allFallback = [
      ...staticRoutes,
      ...fallbackGuideRoutes,
      ...fallbackCategoryRoutes,
      ...fallbackLocationRoutes,
      ...fallbackProductRoutes,
      ...fallbackSeoRoutes,
      ...fallbackSeoKeywordRoutes,
    ];

    const uniqueMap = new Map<string, MetadataRoute.Sitemap[number]>();
    for (const route of allFallback) {
      if (!uniqueMap.has(route.url) && isPublicIndexableUrl(route.url)) {
        uniqueMap.set(route.url, route);
      }
    }

    return Array.from(uniqueMap.values());
  }
}
