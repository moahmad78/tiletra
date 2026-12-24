/**
 * Canonical 22-category taxonomy & permanent 301 redirect mapping.
 * Single source of truth for next.config.ts redirects, sitemap.ts, and internal link resolution.
 */

export const FINAL_CATEGORY_SLUGS = [
  "cement-concrete",
  "steel-rebar",
  "bricks-blocks",
  "sand-aggregates",
  "roofing-sheets",
  "site-tools-safety",
  "tiles-flooring",
  "plywood-laminates-surfaces",
  "hardware-fasteners",
  "lights-lighting",
  "kitchen-wardrobe-fittings",
  "paint-finishes",
  "glass-mirrors-profiles",
  "ceiling-drywall",
  "electricals-wires",
  "plumbing-tanks",
  "sanitaryware-bath",
  "doors-windows-locks",
  "waterproofing-adhesives",
  "solar-energy",
  "fans-ventilation",
  "home-decor",
] as const;

export type FinalCategorySlug = (typeof FINAL_CATEGORY_SLUGS)[number];

export const FINAL_CATEGORY_SET = new Set<string>(FINAL_CATEGORY_SLUGS);

/**
 * Old / duplicate / legacy category slugs -> final canonical slug (all 1-hop, zero chains).
 */
export const OLD_TO_FINAL_CATEGORY_SLUG: Record<string, FinalCategorySlug> = {
  electrical: "electricals-wires",
  "electrical-wires": "electricals-wires",
  "smart-home": "electricals-wires",
  paints: "paint-finishes",
  lighting: "lights-lighting",
  "floor-tiles": "tiles-flooring",
  flooring: "tiles-flooring",
  granite: "tiles-flooring",
  "tiles-stone": "tiles-flooring",
  "wall-tiles": "tiles-flooring",
  "outdoor-landscape": "tiles-flooring",
  plumbing: "plumbing-tanks",
  "plumbing-sanitary": "sanitaryware-bath",
  hardware: "hardware-fasteners",
  "hardware-fittings": "hardware-fasteners",
  plywood: "plywood-laminates-surfaces",
  "plywood-boards": "plywood-laminates-surfaces",
  "wall-surface": "plywood-laminates-surfaces",
  wallpaper: "plywood-laminates-surfaces",
  "fluted-panel": "plywood-laminates-surfaces",
  "glass-mirror": "glass-mirrors-profiles",
  "glass-glazing": "glass-mirrors-profiles",
  "kitchen-wardrobe": "kitchen-wardrobe-fittings",
  "doors-windows": "doors-windows-locks",
  "aluminum-doors": "doors-windows-locks",
  "false-ceiling": "ceiling-drywall",
  "ceiling-pop": "ceiling-drywall",
  "adhesives-sealants-waterproofing": "waterproofing-adhesives",
  "decor-accessories": "home-decor",
  "curtains-blinds": "home-decor",
  furniture: "home-decor",
  "office-commercial": "home-decor",
  "tools-consumables": "site-tools-safety",
  "safety-fire": "site-tools-safety",
};

/**
 * Legacy broken /category/* paths -> final /shop/<slug> (single-hop 301).
 */
export const LEGACY_CATEGORY_PATH_REDIRECTS: Array<{
  source: string;
  destination: string;
}> = [
  { source: "/category/sanitaryware", destination: "/shop/sanitaryware-bath" },
  { source: "/category/tiles", destination: "/shop/tiles-flooring" },
  { source: "/category/plumbing", destination: "/shop/plumbing-tanks" },
  { source: "/category/electrical", destination: "/shop/electricals-wires" },
  { source: "/category/adhesives", destination: "/shop/waterproofing-adhesives" },
  { source: "/category/plywood-hardware", destination: "/shop/plywood-laminates-surfaces" },
];

export function resolveCanonicalCategorySlug(slug: string): string {
  const clean = (slug || "").trim().toLowerCase();
  return OLD_TO_FINAL_CATEGORY_SLUG[clean] || clean;
}

/**
 * A final category slug plus every old slug that redirects to it. Products are
 * still stored under old slugs (tiles-stone, lighting, ...), so a category page
 * must look for all of them. Any other slug returns only itself.
 */
export function getCategorySlugFamily(slug: string): string[] {
  const clean = (slug || "").trim().toLowerCase();
  if (!isFinalCategorySlug(clean)) return [clean];
  const old = Object.keys(OLD_TO_FINAL_CATEGORY_SLUG).filter((k) => OLD_TO_FINAL_CATEGORY_SLUG[k] === clean);
  return [clean, ...old];
}

export function isFinalCategorySlug(slug: string): boolean {
  return FINAL_CATEGORY_SET.has((slug || "").trim().toLowerCase());
}

/**
 * All single-hop 301 redirects for Next.js next.config.ts redirects().
 */
export function getCategoryRedirectsForNextConfig(): Array<{
  source: string;
  destination: string;
  permanent: true;
}> {
  const slugRedirects = Object.entries(OLD_TO_FINAL_CATEGORY_SLUG).map(
    ([oldSlug, finalSlug]) => ({
      source: `/shop/${oldSlug}`,
      destination: `/shop/${finalSlug}`,
      permanent: true as const,
    })
  );

  const legacyRedirects = LEGACY_CATEGORY_PATH_REDIRECTS.map((r) => ({
    source: r.source,
    destination: r.destination,
    permanent: true as const,
  }));

  return [...slugRedirects, ...legacyRedirects];
}
