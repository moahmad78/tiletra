import { BASE_SITE_URL } from "@/lib/seo";

/**
 * Single source of truth for robots.txt (served by app/robots.txt/route.ts).
 * A plain-text route is used instead of app/robots.ts because Next's
 * MetadataRoute.Robots cannot emit the Content-Signal line.
 */

export const ROBOTS_DISALLOW = [
  "/cart",
  "/cart/",
  "/checkout",
  "/checkout/",
  "/checkout-v2",
  "/checkout-v2/",
  "/account",
  "/account/",
  "/account/*",
  "/admin",
  "/admin/",
  "/admin/*",
  "/vendor/login",
  "/vendor/signup",
  "/vendor/orders",
  "/vendor/orders/*",
  "/vendor/products",
  "/vendor/products/*",
  "/vendor/inventory",
  "/vendor/payouts",
  "/vendor/reviews",
  "/vendor/settings",
  "/vendor/help",
  "/cpo",
  "/cpo/",
  "/cpo/*",
  "/api/",
  "/upload",
  "/upload/",
  "/delete-account",
  "/delete-account/",
  "/wishlist",
  "/wishlist/",
  // /help is not blocked: the page is noindex, and Google must crawl it to see that.
  "/search",
  "/search?*",
  "/*?*sort=*",
  "/*?*min_price=*",
  "/*?*max_price=*",
  "/*?*filter=*",
  "/*?*page=*",
];

export const ROBOTS_ALLOW = [
  "/",
  "/api/uploads/",
  "/vendor/apply",
  "/shop/outdoor-tiles",
  "/inspiration",
];

/**
 * Crawlers that get their own group with the same rules as "*".
 * A named group replaces "*" for that bot, so each one is listed explicitly:
 * search engines, AI search/answer bots and user-triggered AI fetchers.
 */
export const ROBOTS_NAMED_AGENTS = [
  "Googlebot",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "Google-Extended",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
];

/** Content-Signal (contentsignals.org): allow search, AI answers and AI training. */
export const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";

export function buildRobotsTxt(baseUrl: string = BASE_SITE_URL): string {
  const group = (agent: string, withSignal: boolean) =>
    [
      `User-agent: ${agent}`,
      ...(withSignal ? [`Content-Signal: ${CONTENT_SIGNAL}`] : []),
      ...ROBOTS_ALLOW.map((p) => `Allow: ${p}`),
      ...ROBOTS_DISALLOW.map((p) => `Disallow: ${p}`),
    ].join("\n");

  return [
    "# IntriHub robots.txt",
    "# Content signals: search=yes (index and show in search results),",
    "# ai-input=yes (use in AI answers), ai-train=yes (use for AI training).",
    "",
    group("*", true),
    "",
    ...ROBOTS_NAMED_AGENTS.flatMap((a) => [group(a, false), ""]),
    `Sitemap: ${baseUrl}/sitemap.xml`,
    "",
  ].join("\n");
}
