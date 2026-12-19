import { SEO_LOCATIONS, type SeoLocation } from "@/lib/data/seo-locations";
import { getApprovedSitemapLocationRoutes } from "@/lib/seo-quality-gate";
import { isFinalCategorySlug } from "@/lib/redirects/category-map";

/**
 * Area hubs (SEO plan, Option A, 19 Dec 2026).
 *
 * Each area gets one indexable hub page at /areas/<slug>. The category × area
 * pages (/shop/<category>/<area>) stay live for shoppers but are noindex and
 * out of the sitemap, because pages for the same area were ~74% identical.
 *
 * Only cities in INDEXABLE_AREA_CITIES are indexed. Delivery to the cities
 * outside Bengaluru is not yet confirmed by the owner (see
 * docs/seo/area-pages-review.md); add a city here once it is.
 */
export const INDEXABLE_AREA_CITIES: readonly string[] = ["Bengaluru"];

export function isAreaHubIndexable(location: SeoLocation): boolean {
  return INDEXABLE_AREA_CITIES.includes(location.city);
}

export function getIndexableAreaHubs(): SeoLocation[] {
  return SEO_LOCATIONS.filter(isAreaHubIndexable);
}

/**
 * Categories worth linking from an area hub: the same quality gate the sitemap
 * used for category x area pages, fed with live product counts.
 */
export function getAreaHubCategories(
  locationSlug: string,
  liveCategories: Array<{ slug: string; name: string; productCount?: number }>
): Array<{ slug: string; name: string }> {
  const final = liveCategories.filter((c) => isFinalCategorySlug(c.slug) && (c.productCount ?? 0) > 0);
  const approved = new Set(
    getApprovedSitemapLocationRoutes(final)
      .filter((r) => r.locationSlug === locationSlug)
      .map((r) => r.categorySlug)
  );
  return final.filter((c) => approved.has(c.slug)).map((c) => ({ slug: c.slug, name: c.name }));
}
