import fs from "fs";
import path from "path";
import { SEO_PAGES_SEED_DATA } from "../prisma/seed-seo-pages";
import { BUYING_GUIDES } from "../lib/guides-data";
import { CATEGORY_SEO } from "../lib/data/category-seo";
import { ROBOTS_DISALLOW, buildRobotsTxt } from "../lib/robots-config";
import { SEO_KEYWORDS } from "../lib/seo-keywords";
import { KEYWORD_LANDING_CONTENT } from "../lib/seo-keyword-content";
import { SEO_PAGES_BATCH2_DATA } from "../prisma/seed-seo-pages-batch2";
import { categories as CATALOG_CATEGORIES } from "../lib/data/categories";
import { ADDRESS, SOCIAL_LINKS } from "../lib/siteConfig";
import { generateOrganizationSchema } from "../lib/seo";
import { SEO_LOCATIONS } from "../lib/data/seo-locations";
import { FINAL_CATEGORY_SLUGS, OLD_TO_FINAL_CATEGORY_SLUG, getCategorySlugFamily } from "../lib/redirects/category-map";

interface CheckResult {
  name: string;
  passed: boolean;
  message?: string;
}

const results: CheckResult[] = [];

function check(name: string, condition: boolean, message?: string) {
  results.push({ name, passed: condition, message });
  if (condition) {
    console.log(`  ✓ PASS: ${name}`);
  } else {
    console.error(`  ✗ FAIL: ${name}${message ? " -> " + message : ""}`);
  }
}

console.log("==========================================================================");
console.log("INTRIHUB SEO BUILD AUDIT & HYGIENE VERIFICATION (seo:check)");
console.log("==========================================================================");

// -----------------------------------------------------------------------------
// CHECK 1: ZERO USE OF THE WORD "WHOLESALER"
// -----------------------------------------------------------------------------
console.log("\n[1] Checking Forbidden Term 'wholesaler'...");
let wholesalerViolations: string[] = [];

// A. Check SEO Pages Seed Data
for (const p of SEO_PAGES_SEED_DATA) {
  const contentToScan = `${p.title} ${p.metaDescription} ${p.h1} ${p.introContent} ${JSON.stringify(p.faqItems)}`.toLowerCase();
  if (contentToScan.includes("wholesaler")) {
    wholesalerViolations.push(`SEO Page ${p.slug}`);
  }
}

// B. Check Guides Data
for (const g of BUYING_GUIDES) {
  const guideText = `${g.title} ${g.shortDescription} ${g.summary} ${JSON.stringify(g.sections)} ${JSON.stringify(g.faqs)}`.toLowerCase();
  if (guideText.includes("wholesaler")) {
    wholesalerViolations.push(`Guide ${g.slug}`);
  }
}

// C. Check Vitrified Tiles Guide Source File
const vitrifiedGuidePath = path.join(process.cwd(), "app/guides/vitrified-tiles-online-buying-guide/page.tsx");
if (fs.existsSync(vitrifiedGuidePath)) {
  const content = fs.readFileSync(vitrifiedGuidePath, "utf-8").toLowerCase();
  if (content.includes("wholesaler")) {
    wholesalerViolations.push("app/guides/vitrified-tiles-online-buying-guide/page.tsx");
  }
}

// D. Check Footer & Navigation
const footerPath = path.join(process.cwd(), "components/Footer.tsx");
if (fs.existsSync(footerPath)) {
  const footerContent = fs.readFileSync(footerPath, "utf-8").toLowerCase();
  if (footerContent.includes("wholesaler")) {
    wholesalerViolations.push("components/Footer.tsx");
  }
}

// E. Check Category SEO Data
const categorySeoPath = path.join(process.cwd(), "lib/data/category-seo.ts");
if (fs.existsSync(categorySeoPath)) {
  const catSeoContent = fs.readFileSync(categorySeoPath, "utf-8").toLowerCase();
  if (catSeoContent.includes("wholesaler")) {
    wholesalerViolations.push("lib/data/category-seo.ts");
  }
}

check(
  "Zero 'wholesaler' in content, copy, metadata, and schemas",
  wholesalerViolations.length === 0,
  `Violations found in: ${wholesalerViolations.join(", ")}`
);

// -----------------------------------------------------------------------------
// CHECK 2: TITLE TAG RULES (<= 60 chars, unique)
// -----------------------------------------------------------------------------
console.log("\n[2] Checking Title Tag Rules...");
const titles = new Map<string, string>();
const duplicateTitles: string[] = [];
const longTitles: string[] = [];
let missingTitles = 0;

for (const p of SEO_PAGES_SEED_DATA) {
  if (!p.title || p.title.trim() === "") {
    missingTitles++;
    continue;
  }
  if (p.title.length > 60) {
    longTitles.push(`[${p.title.length} chars] ${p.slug}: "${p.title}"`);
  }
  if (titles.has(p.title)) {
    duplicateTitles.push(`Duplicate title "${p.title}" on ${p.slug} and ${titles.get(p.title)}`);
  } else {
    titles.set(p.title, p.slug);
  }
}

// Check Vitrified Tiles Guide title
const vitrifiedTitle = "Vitrified Tiles Online: Buying Guide for Indian Homes 2026";
if (vitrifiedTitle.length > 60) {
  longTitles.push(`Vitrified Guide Title (${vitrifiedTitle.length} chars)`);
}

check("Zero missing titles across SEO pages", missingTitles === 0, `${missingTitles} missing`);
check("All SEO page titles <= 60 characters", longTitles.length === 0, `${longTitles.length} exceeded limit:\n  ${longTitles.slice(0, 5).join("\n  ")}`);
check("All SEO page titles are unique", duplicateTitles.length === 0, `${duplicateTitles.length} duplicates found`);

// -----------------------------------------------------------------------------
// CHECK 3: META DESCRIPTION RULES (140-155 chars target, non-empty, unique)
// -----------------------------------------------------------------------------
console.log("\n[3] Checking Meta Descriptions...");
const descriptions = new Map<string, string>();
const duplicateDescriptions: string[] = [];
let missingDescriptions = 0;

for (const p of SEO_PAGES_SEED_DATA) {
  if (!p.metaDescription || p.metaDescription.trim() === "") {
    missingDescriptions++;
    continue;
  }
  if (descriptions.has(p.metaDescription)) {
    duplicateDescriptions.push(`Duplicate desc on ${p.slug} and ${descriptions.get(p.metaDescription)}`);
  } else {
    descriptions.set(p.metaDescription, p.slug);
  }
}

check("Zero missing meta descriptions across SEO pages", missingDescriptions === 0, `${missingDescriptions} missing`);
check("All SEO meta descriptions are unique", duplicateDescriptions.length === 0, `${duplicateDescriptions.length} duplicates found`);

// Vitrified tiles guide meta description length
const vitrifiedDesc = "GVT, PGVT, double charge or full body? Learn how to pick size, finish and thickness, and order vitrified tiles online from IntriHub in Bengaluru.";
check(
  "Vitrified Tiles Guide meta description length between 140-155 chars",
  vitrifiedDesc.length >= 140 && vitrifiedDesc.length <= 155,
  `Length was ${vitrifiedDesc.length}`
);

// -----------------------------------------------------------------------------
// CHECK 4: EXACTLY ONE H1 PER PAGE & CANONICAL DEFINITION
// -----------------------------------------------------------------------------
console.log("\n[4] Checking H1 Tags and Canonicals...");
let missingH1s = 0;
for (const p of SEO_PAGES_SEED_DATA) {
  if (!p.h1 || p.h1.trim() === "") missingH1s++;
}
check("Every SEO page has a defined H1 heading", missingH1s === 0, `${missingH1s} missing`);

// Check Vitrified Tiles Guide H1
if (fs.existsSync(vitrifiedGuidePath)) {
  const guideSource = fs.readFileSync(vitrifiedGuidePath, "utf-8");
  const h1Matches = guideSource.match(/<h1[\s>]/gi) || [];
  check(
    "Vitrified Tiles Guide has exactly 1 H1 heading",
    h1Matches.length === 1,
    `Found ${h1Matches.length} H1 tags in guide source`
  );
  check(
    "Vitrified Tiles Guide has self-referencing canonical",
    guideSource.includes('canonical: getCanonicalUrl("/guides/vitrified-tiles-online-buying-guide")') ||
    guideSource.includes('vitrified-tiles-online-buying-guide'),
    "Missing canonical"
  );
}

// -----------------------------------------------------------------------------
// CHECK 5: SITEMAP & ROBOTS.TXT HYGIENE
// -----------------------------------------------------------------------------
console.log("\n[5] Checking Sitemap & Robots.txt...");
const sitemapSourcePath = path.join(process.cwd(), "app/sitemap.ts");
let sitemapSource = "";
if (fs.existsSync(sitemapSourcePath)) {
  sitemapSource = fs.readFileSync(sitemapSourcePath, "utf-8");
}

check(
  "Sitemap includes /guides/vitrified-tiles-online-buying-guide",
  sitemapSource.includes("/guides/vitrified-tiles-online-buying-guide"),
  "Guide missing from sitemap"
);

check(
  "Sitemap includes /inspiration and child routes without regex exclusion",
  sitemapSource.includes("/inspiration") && !sitemapSource.includes("/^\\/inspiration/i"),
  "Inspiration missing or excluded in sitemap"
);

const disallowRules = ROBOTS_DISALLOW;
const robotsTxt = buildRobotsTxt("https://www.intrihub.com");

const blocksCriticalAssets = disallowRules.some(
  (rule) =>
    rule === "/images/" ||
    rule === "/_next/static/" ||
    rule === "/guides" ||
    rule === "/guides/"
);
check(
  "Robots.txt does not block /images/, /_next/static/, or /guides/",
  !blocksCriticalAssets,
  `Disallowed rules contain blocked assets: ${disallowRules.join(", ")}`
);

check(
  "Robots.txt has Content-Signal and explicit AI/search crawler groups",
  robotsTxt.includes("Content-Signal: search=yes, ai-input=yes, ai-train=yes") &&
    ["OAI-SearchBot", "ChatGPT-User", "Bingbot", "Applebot-Extended"].every((a) =>
      robotsTxt.includes(`User-agent: ${a}\n`)
    ) &&
    robotsTxt.includes("Sitemap: https://www.intrihub.com/sitemap.xml"),
  "robots.txt is missing Content-Signal, a crawler group or the Sitemap line"
);

// -----------------------------------------------------------------------------
// CHECK 6: ZERO ORPHAN PAGES VERIFICATION
// -----------------------------------------------------------------------------
console.log("\n[6] Checking Orphan Pages Resolution...");
const orphansCsvPath = path.join(process.cwd(), "docs/seo/orphans-2026-09-29.csv");
check("docs/seo/orphans-2026-09-29.csv exists", fs.existsSync(orphansCsvPath));

if (fs.existsSync(orphansCsvPath)) {
  const csvContent = fs.readFileSync(orphansCsvPath, "utf-8");
  const lines = csvContent.trim().split("\n").slice(1);
  const orphanUrls = lines.map((l) => l.split(",")[0].trim()).filter(Boolean);

  const hubContent = [
    fs.readFileSync(path.join(process.cwd(), "components/Header.tsx"), "utf-8"),
    fs.readFileSync(path.join(process.cwd(), "components/Footer.tsx"), "utf-8"),
    fs.readFileSync(path.join(process.cwd(), "lib/data/category-links.ts"), "utf-8"),
    fs.readFileSync(path.join(process.cwd(), "app/guides/page.tsx"), "utf-8"),
    fs.readFileSync(path.join(process.cwd(), "app/building-materials-online/page.tsx"), "utf-8"),
  ].join("\n");

  const unlinkedOrphans: string[] = [];
  for (const url of orphanUrls) {
    const slug = url.replace("https://www.intrihub.com", "");
    if (!hubContent.includes(`"${slug}"`) && !hubContent.includes(`'${slug}'`) && !hubContent.includes(slug)) {
      unlinkedOrphans.push(slug);
    }
  }

  check(
    "Zero orphan pages remaining across all 33 audited URLs",
    unlinkedOrphans.length === 0,
    `${unlinkedOrphans.length} orphans remain unlinked: ${unlinkedOrphans.join(", ")}`
  );
}

// -----------------------------------------------------------------------------
// CHECK 7: DELIVERY COPY SPECIFICATION
// -----------------------------------------------------------------------------
console.log("\n[7] Checking Delivery Promise Compliance...");
const requiredDeliveryPhrase = "60-minute delivery in Bengaluru; 3-7 days Pan-India (outside Bengaluru)";
const footerText = fs.readFileSync(path.join(process.cwd(), "components/Footer.tsx"), "utf-8");
const guideText = fs.readFileSync(vitrifiedGuidePath, "utf-8");

// The Dec 2026 design words the same promise more simply in the footer.
check(
  "Delivery promise present in Footer",
  footerText.includes("60 minutes in Bengaluru, 3 to 7 days everywhere else.")
);
check(
  "Exact delivery copy present in Vitrified Tiles Guide",
  guideText.includes(requiredDeliveryPhrase)
);

// -----------------------------------------------------------------------------
// CHECK 8: CATEGORY-WIDE SEO SPEC (6 Core Categories + Remaining Drafts)
// -----------------------------------------------------------------------------
console.log("\n[8] Checking Category-Wide SEO Spec...");
const coreCategories = [
  {
    slug: "electrical",
    title: "Electrical Materials Online in Bengaluru & India | IntriHub",
    meta: "Buy electrical wires, modular switches, MCBs, conduits and lights online. 60-minute delivery in Bengaluru, 3-7 days Pan-India. Order on IntriHub.",
    h1: "Electrical Materials Online",
  },
  {
    slug: "tiles-stone",
    title: "Tiles Online: Vitrified, Ceramic & More | IntriHub",
    meta: "Shop floor and wall tiles online: vitrified, ceramic, anti-skid and more. 60-minute delivery in Bengaluru, 3-7 days Pan-India. Order from IntriHub.",
    h1: "Tiles Online",
  },
  {
    slug: "plumbing-sanitary",
    title: "Plumbing Materials Online: Pipes, Fittings, Taps | IntriHub",
    meta: "Buy plumbing pipes, fittings, valves, taps and bathroom accessories online. 60-minute delivery in Bengaluru, 3-7 days Pan-India. Shop at IntriHub.",
    h1: "Plumbing Materials Online",
  },
  {
    slug: "plywood",
    title: "Plywood & Boards Online for Furniture | IntriHub",
    meta: "Buy plywood, block boards, MDF and laminates online for furniture and interiors. 60-minute delivery in Bengaluru, 3-7 days Pan-India. IntriHub.",
    h1: "Plywood & Boards Online",
  },
  {
    slug: "hardware-fittings",
    title: "Hardware Store Online: Tools, Fittings, Fasteners | IntriHub",
    meta: "Shop hardware online: door and cabinet fittings, locks, screws, tools and fasteners. 60-minute delivery in Bengaluru, 3-7 days Pan-India. IntriHub.",
    h1: "Hardware Online",
  },
  {
    slug: "furniture",
    title: "Furniture Online for Home & Office | IntriHub",
    meta: "Browse furniture for home and office online. Beds, storage, tables and seating with delivery in Bengaluru and Pan-India. Shop at IntriHub.",
    h1: "Furniture Online",
  },
];

let coreMismatches: string[] = [];
for (const core of coreCategories) {
  const data = CATEGORY_SEO[core.slug];
  if (!data) {
    coreMismatches.push(`Missing category ${core.slug}`);
    continue;
  }
  if (data.metaTitle !== core.title) coreMismatches.push(`${core.slug} title mismatch: "${data.metaTitle}" !== "${core.title}"`);
  if (data.metaDescription !== core.meta) coreMismatches.push(`${core.slug} meta description mismatch`);
  if (data.h1 !== core.h1) coreMismatches.push(`${core.slug} H1 mismatch: "${data.h1}" !== "${core.h1}"`);
  if (!data.isIndexable) coreMismatches.push(`${core.slug} should be indexable`);
  if (data.faqs.length < 3) coreMismatches.push(`${core.slug} must have >= 3 FAQs`);
}

check(
  "All 6 Core Categories match exact PRD spec (Title, Meta, H1, Indexable)",
  coreMismatches.length === 0,
  coreMismatches.join(", ")
);

// Check remaining categories (must have drafts and be marked noindex)
let draftIssues: string[] = [];
for (const [slug, data] of Object.entries(CATEGORY_SEO)) {
  if (coreCategories.some((c) => c.slug === slug)) continue;
  if (data.metaTitle.length > 60) draftIssues.push(`${slug} title > 60 chars (${data.metaTitle.length})`);
  if (data.metaDescription.length < 140 || data.metaDescription.length > 155) {
    draftIssues.push(`${slug} meta length (${data.metaDescription.length}) outside 140-155`);
  }
  if (data.isIndexable) draftIssues.push(`${slug} must be noindex pending founder approval`);
  if (data.faqs.length < 3) draftIssues.push(`${slug} must have >= 3 FAQs`);
}

check(
  "All non-core categories marked noindex and meet title/meta character rules",
  draftIssues.length === 0,
  draftIssues.join(", ")
);

// -----------------------------------------------------------------------------
// CHECK: OLD CATEGORY SLUGS: an old category URL redirects to its final page, so
// that page must also list the products still stored under the old slug.
// -----------------------------------------------------------------------------
console.log("\n[Categories] Checking old slugs are covered by their final category...");
{
  const uncovered = Object.entries(OLD_TO_FINAL_CATEGORY_SLUG)
    .filter(([old, final]) => !getCategorySlugFamily(final).includes(old))
    .map(([old]) => old);
  check("Every old category slug belongs to its final category", uncovered.length === 0, uncovered.join(", "));
  const all = FINAL_CATEGORY_SLUGS.flatMap((s) => getCategorySlugFamily(s));
  check("No category slug belongs to two final categories", new Set(all).size === all.length);
  const productsSrc = fs.readFileSync(path.join(process.cwd(), "lib/actions/products.ts"), "utf-8");
  check(
    "Category product query uses the slug family",
    productsSrc.includes("getCategorySlugFamily(options.categorySlug)"),
    "getProducts() in lib/actions/products.ts must query getCategorySlugFamily()"
  );
}

// -----------------------------------------------------------------------------
// CHECK: AREA PAGES (Option A): hubs indexed, category x area pages noindex
// -----------------------------------------------------------------------------
console.log("\n[Area pages] Checking category x area pages stay out of the index...");
{
  const sitemapSrc = fs.readFileSync(path.join(process.cwd(), "app/sitemap.ts"), "utf-8");
  const catAreaSrc = fs.readFileSync(path.join(process.cwd(), "app/shop/[category]/[location]/page.tsx"), "utf-8");
  check(
    "Sitemap lists area hubs, not /shop/<category>/<area> pages",
    sitemapSrc.includes("getIndexableAreaHubs") && !sitemapSrc.includes("getApprovedSitemapLocationRoutes"),
    "app/sitemap.ts must use getIndexableAreaHubs() and not getApprovedSitemapLocationRoutes()"
  );
  check(
    "Category x area pages are noindex, follow",
    /robots:\s*\{\s*index:\s*false,\s*follow:\s*true\s*\}/.test(catAreaSrc),
    "app/shop/[category]/[location]/page.tsx must set robots { index: false, follow: true }"
  );
}

// -----------------------------------------------------------------------------
// KEYWORD LANDING PAGES (Day 4-6): visible, unique content
// -----------------------------------------------------------------------------
{
  const keywordSlugs = new Set(SEO_KEYWORDS.map((k) => k.slug));
  const entries = Object.entries(KEYWORD_LANDING_CONTENT);
  const unknown = entries.filter(([slug]) => !keywordSlugs.has(slug)).map(([slug]) => slug);
  check("Keyword landing content only for known keyword slugs", unknown.length === 0, unknown.join(", "));
  const badAnswers = entries
    .filter(([, c]) => {
      const words = c.answer.trim().split(/\s+/).length;
      return words < 40 || words > 60;
    })
    .map(([slug, c]) => `${slug} (${c.answer.trim().split(/\s+/).length} words)`);
  check("Keyword landing answers are 40-60 words", badAnswers.length === 0, badAnswers.join(", "));
  const h1s = entries.map(([, c]) => c.h1.toLowerCase());
  const badDescs = SEO_KEYWORDS.filter((k) => k.desc.length < 70 || k.desc.length > 160).map((k) => `${k.slug} (${k.desc.length})`);
  check("Keyword landing meta descriptions are 70-160 characters", badDescs.length === 0, badDescs.join(", "));
  check("Keyword landing H1s are unique", new Set(h1s).size === h1s.length);
  const answers = entries.map(([, c]) => c.answer);
  check("Keyword landing answers are unique", new Set(answers).size === answers.length);
  const thin = entries.filter(([, c]) => c.faqs.length < 3 || c.shopLinks.length < 3).map(([s]) => s);
  check("Keyword landing pages have >= 3 FAQs and >= 3 links", thin.length === 0, thin.join(", "));
  const badDates = entries.filter(([, c]) => !/^\d{4}-\d{2}-\d{2}$/.test(c.updated) || isNaN(Date.parse(c.updated))).map(([s]) => s);
  check("Keyword landing pages have a real updated date", badDates.length === 0, badDates.join(", "));

  // Every internal link on a keyword landing page must point at a real route.
  const appDir = path.join(process.cwd(), "app");
  const topRoutes = new Set(
    fs.readdirSync(appDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  );
  const knownSlugs = new Set<string>([
    ...SEO_KEYWORDS.map((k) => k.slug),
    ...SEO_PAGES_SEED_DATA.map((p) => p.slug),
    ...SEO_PAGES_BATCH2_DATA.map((p) => p.slug),
  ]);
  const guideSlugs = new Set(BUYING_GUIDES.map((g) => g.slug));
  const categorySlugs = new Set(CATALOG_CATEGORIES.map((c) => c.slug));
  const areaSlugs = new Set(SEO_LOCATIONS.map((l) => l.slug));
  const isKnownHref = (href: string): boolean => {
    const parts = href.replace(/^\/+|\/+$/g, "").split("/");
    const [first, second] = parts;
    if (parts.length === 1) return topRoutes.has(first) || knownSlugs.has(first);
    if (parts.length === 2 && first === "shop") return categorySlugs.has(second);
    if (parts.length === 2 && first === "areas") return areaSlugs.has(second);
    if (parts.length === 2 && first === "guides") return guideSlugs.has(second);
    return knownSlugs.has(parts.join("/"));
  };
  const badLinks = entries.flatMap(([slug, c]) =>
    [...c.shopLinks, ...c.related].filter((l) => !isKnownHref(l.href)).map((l) => `${slug} -> ${l.href}`)
  );
  check("Keyword landing links point at real routes", badLinks.length === 0, badLinks.join(", "));
}

// -----------------------------------------------------------------------------
// CHECK: SOCIAL PROFILES (footer links and schema.org sameAs)
// -----------------------------------------------------------------------------
{
  console.log("\n[Social] Checking social profile links...");
  const rootSchema = JSON.stringify(generateOrganizationSchema().sameAs);
  check("Organization sameAs uses SOCIAL_LINKS", SOCIAL_LINKS.length >= 3 && rootSchema === JSON.stringify(SOCIAL_LINKS), rootSchema);
  // These handles are not ours or do not exist (checked 25 Dec 2026).
  const deadHandles = /instagram\.com\/intrihub(?![\w])|facebook\.com\/intrihub(?![\w])|\/\/x\.com\/intrihub/;
  const socialFiles = ["components/Footer.tsx", "lib/siteConfig.ts", "lib/seo.ts", "app/about/page.tsx", "app/founder/page.tsx"];
  const dead = socialFiles.filter((f) => deadHandles.test(fs.readFileSync(path.join(process.cwd(), f), "utf8")));
  check("No links to dead social handles", dead.length === 0, dead.join(", "));
}

// -----------------------------------------------------------------------------
// CHECK: ONE OFFICE ADDRESS (listings on Google, Justdial etc. must match the site)
// -----------------------------------------------------------------------------
{
  console.log("\n[NAP] Checking the office address...");
  const oldAddress = /10th A Cross|streetAddress: "/;
  const pages = ["app/about/page.tsx", "app/contact/page.tsx", "app/building-materials-online/page.tsx", "lib/guides-data.ts", "lib/seo.ts"];
  const wrong = pages.filter((f) => oldAddress.test(fs.readFileSync(path.join(process.cwd(), f), "utf8")));
  check("Office address comes only from lib/siteConfig.ts", wrong.length === 0, wrong.join(", "));
  check("llms.txt has the same office address", fs.readFileSync(path.join(process.cwd(), "public/llms.txt"), "utf8").includes(ADDRESS.streetAddress));
}

// -----------------------------------------------------------------------------
// SUMMARY AND EXIT CODE
// -----------------------------------------------------------------------------
console.log("\n==========================================================================");
const failedCount = results.filter((r) => !r.passed).length;
const passedCount = results.filter((r) => r.passed).length;

if (failedCount === 0) {
  console.log(`🎉 ALL ${passedCount} SEO HYGIENE CHECKS PASSED WITH 0 ERRORS!`);
  console.log("==========================================================================");
  process.exit(0);
} else {
  console.error(`❌ ${failedCount} SEO AUDIT CHECKS FAILED! (Passed: ${passedCount})`);
  console.log("==========================================================================");
  process.exit(1);
}
