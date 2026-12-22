import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkApiRateLimit, ApiRateLimitTier } from "@/lib/rate-limit";

// Domains to be permanently redirected to https://www.intrihub.com
const LEGACY_DOMAINS = new Set([
  "tiletra.com",
  "www.tiletra.com",
  "tiletra.in",
  "www.tiletra.in",
]);

// Suspicious probing patterns common in automated web vulnerability scanners
const SUSPICIOUS_PROBE_REGEX =
  /\/(\.env|\.git|\.htaccess|\.aws|wp-login|phpmyadmin|xmlrpc\.php|telescope|actuator|eval-stdin|\.ds_store)/i;

// Automated scrapers and bots prohibited from querying JSON APIs
const SCRAPER_BOT_REGEX =
  /(python-requests|scrapy|bytespider|go-http-client|curl\/|wget\/|httpx|aiohttp|headlesschrome|zgrab|masscan|sqlmap)/i;

export function middleware(request: NextRequest) {
  const hostHeader = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const host = hostHeader.split(",")[0].trim().toLowerCase().split(":")[0];
  const pathname = request.nextUrl.pathname;
  const search = request.nextUrl.search;
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1";
  const userAgent = request.headers.get("user-agent") || "";

  // 0. Fast bypass for Webhooks (Meta WhatsApp Webhook verification and incoming events)
  if (pathname.startsWith("/api/webhook")) {
    return NextResponse.next();
  }

  // 1. Edge-Level Admin Route Guard & CPO Login Alias
  if (pathname === "/cpo/login") {
    return NextResponse.redirect(new URL("/vendor/login?portal=cpo", request.url), { status: 307 });
  }

  // Unauthorized requests to /admin/* are intercepted at the edge before any page bundle or HTML renders
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const adminToken = request.cookies.get("intrihub_admin_token")?.value;
    if (!adminToken || !adminToken.includes(".")) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl, { status: 307 });
    }
  }

  // 2. Detect & block malicious vulnerability scanners probing sensitive files
  if (SUSPICIOUS_PROBE_REGEX.test(pathname)) {
    console.warn(
      `[SEC-ALERT] [SCANNER_BLOCKED] Malicious probe path="${pathname}" ip=${clientIp} host=${host}`
    );

    return new NextResponse("Access Denied", {
      status: 403,
      headers: {
        "Content-Type": "text/plain",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // 2. Anti-Scraping & Automated Bot Blocker on Data API Endpoints (Exempt webhooks like Meta WhatsApp)
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/webhook")) {
    if (SCRAPER_BOT_REGEX.test(userAgent)) {
      console.warn(
        `[SEC-ALERT] [BOT_SCRAPER_BLOCKED] agent="${userAgent}" path="${pathname}" ip=${clientIp}`
      );

      return new NextResponse(
        JSON.stringify({
          success: false,
          error: "Automated scraping of API endpoints is prohibited.",
        }),
        {
          status: 403,
          headers: {
            "Content-Type": "application/json",
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }

    // 3. Multi-Tier Global API Rate Limiting
    const isSearchEngineBot = /(googlebot|bingbot|yandexbot|duckduckbot|baiduspider)/i.test(userAgent);
    if (!isSearchEngineBot) {
      let tier: ApiRateLimitTier = "standard";
      if (
        pathname.startsWith("/api/checkout") ||
        pathname.startsWith("/api/create-order") ||
        pathname.startsWith("/api/ai")
      ) {
        tier = "sensitive";
      } else if (
        pathname.startsWith("/api/admin/auth") ||
        (pathname.startsWith("/api/auth") && !pathname.startsWith("/api/auth/google") && !pathname.startsWith("/api/auth/callback")) ||
        (pathname.startsWith("/api/mobile/auth") && !pathname.startsWith("/api/mobile/auth/me"))
      ) {
        tier = "strict";
      }

      const rate = checkApiRateLimit(clientIp, tier);
      if (!rate.allowed) {
        const retryAfter = Math.max(1, Math.ceil((rate.resetTime - Date.now()) / 1000));
        return new NextResponse(
          JSON.stringify({
            success: false,
            error: `Too many requests. Rate limit exceeded for ${tier} API. Please retry in ${retryAfter} second(s).`,
            retryAfter,
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": retryAfter.toString(),
              "X-RateLimit-Limit": rate.limit.toString(),
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": Math.ceil(rate.resetTime / 1000).toString(),
            },
          }
        );
      }
    }
  }

  // 4. Permanent 301 redirect for legacy Tiletra domains to Intrihub
  if (LEGACY_DOMAINS.has(host)) {
    const destination = `https://www.intrihub.com${pathname}${search}`;
    return NextResponse.redirect(destination, {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      },
    });
  }

  // 5. Universal HTTPS & Canonical Apex-to-WWW enforcement
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttp = forwardedProto === "http" || request.nextUrl.protocol === "http:";
  const isApexIntrihub = host === "intrihub.com";
  const isProduction = process.env.NODE_ENV === "production";

  if (isApexIntrihub) {
    const destination = `https://www.intrihub.com${pathname}${search}`;
    return NextResponse.redirect(destination, {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      },
    });
  }

  // Universal HTTPS enforcement for any host in production (except local testing)
  if (isProduction && isHttp && !host.includes("localhost") && !host.includes("127.0.0.1")) {
    const destination = `https://${host}${pathname}${search}`;
    return NextResponse.redirect(destination, {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      },
    });
  }

  // 6. Catch-all: Redirect literal search_term_string templates (e.g. from historical Googlebot crawl) to canonical /shop
  if (
    search.includes("search_term_string") ||
    pathname.includes("search_term_string") ||
    search.includes("%7Bsearch_term_string%7D") ||
    pathname.includes("%7Bsearch_term_string%7D")
  ) {
    return NextResponse.redirect("https://www.intrihub.com/shop", {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  // 7. Redirect favicon.ico with query parameters to clean canonical /favicon.ico
  if (pathname === "/favicon.ico" && search) {
    return NextResponse.redirect("https://www.intrihub.com/favicon.ico", {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  // 8. Clean URL slug redirects & legacy SEO 301 redirects
  let decodedPath = pathname;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    decodedPath = pathname;
  }

  // Handle broken slugs with en-dash, pipe, brand name, double hyphens, or uppercase
  if (
    decodedPath.includes("–") ||
    decodedPath.includes("—") ||
    decodedPath.includes("|") ||
    decodedPath.includes("electrical-material-provider") ||
    (!pathname.startsWith("/api") && !pathname.startsWith("/_next") && /[A-Z]/.test(pathname))
  ) {
    // Skip the destination itself, otherwise this redirects to itself forever.
    if (
      decodedPath.includes("electrical-material-provider") &&
      decodedPath.replace(/\/+$/, "") !== "/electrical-material-provider-india"
    ) {
      return NextResponse.redirect("https://www.intrihub.com/electrical-material-provider-india", {
        status: 301,
        headers: {
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    if (!pathname.startsWith("/api") && !pathname.startsWith("/_next")) {
      const cleanSlug = decodedPath
        .toLowerCase()
        .replace(/[–—|]/g, "-")
        .replace(/-?intrihub-?/g, "-")
        .replace(/[^a-z0-9/_-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/\/-(?=[^/])/g, "/")
        .replace(/-+$/, "");

      if (cleanSlug !== pathname) {
        return NextResponse.redirect(`https://www.intrihub.com${cleanSlug}${search}`, {
          status: 301,
          headers: {
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }
    }
  }

  const cleanPath = pathname.toLowerCase().replace(/\/+$/, "");
  const LEGACY_301_REDIRECTS: Record<string, string> = {
    "/locations": "https://www.intrihub.com/areas",
    "/designs": "https://www.intrihub.com/shop",
    "/shop/sahil": "https://www.intrihub.com/shop",
    "/shop/paints-finishes": "https://www.intrihub.com/shop/paint-finishes",
    // Point straight at the final URL (no redirect chains).
    "/shop/outdoor-tiles": "https://www.intrihub.com/shop/tiles-flooring",
    "/shop/bathroom-tiles": "https://www.intrihub.com/shop/tiles-flooring",
    "/shop/kitchen-tiles": "https://www.intrihub.com/shop/tiles-flooring",
    "/shop/wall-tiles": "https://www.intrihub.com/shop/tiles-flooring",
    "/shop/sanitaryware": "https://www.intrihub.com/shop/sanitaryware-bath",
    "/shop/granite-marble": "https://www.intrihub.com/shop/tiles-flooring",
    "/shop/tile-adhesives": "https://www.intrihub.com/shop/waterproofing-adhesives",
    "/electrical-material-provider-pan-india": "https://www.intrihub.com/electrical-material-provider-india",
    // Old URLs Search Console still reports as 404 / redirect error (22 Dec 2026).
    "/shop/electricals": "https://www.intrihub.com/shop/electricals-wires",
    "/shop/bath-fittings": "https://www.intrihub.com/shop/sanitaryware-bath",
    "/electrical-materials-online": "https://www.intrihub.com/shop/electricals-wires",
    "/tiles-online-india": "https://www.intrihub.com/shop/tiles-flooring",
    "/paints-online-india": "https://www.intrihub.com/shop/paint-finishes",
    "/plywood-online-india": "https://www.intrihub.com/shop/plywood-laminates-surfaces",
    "/sanitaryware-online-india": "https://www.intrihub.com/shop/sanitaryware-bath",
    "/wall-surface": "https://www.intrihub.com/shop/plywood-laminates-surfaces",
    "/furniture-materials": "https://www.intrihub.com/furniture",
    "/guides/electrical-material-selection-guide-bengaluru": "https://www.intrihub.com/shop/electricals-wires",
  };

  if (LEGACY_301_REDIRECTS[cleanPath]) {
    return NextResponse.redirect(LEGACY_301_REDIRECTS[cleanPath], {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  // Wildcard sub-path redirect for paints-finishes location sub-pages
  if (cleanPath.startsWith("/shop/paints-finishes/")) {
    const sub = cleanPath.replace("/shop/paints-finishes/", "");
    return NextResponse.redirect(`https://www.intrihub.com/shop/paint-finishes/${sub}`, {
      status: 301,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - sitemap.xml, robots.txt
     */
    "/((?!_next/static|_next/image|sitemap.xml|robots.txt).*)",
  ],
};

export const proxy = middleware;
export default middleware;

