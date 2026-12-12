import { MetadataRoute } from "next";
import { BASE_SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const commonDisallows = [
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
    "/help",
    "/help/",
    "/help/*",
    "/search",
    "/search?*",
    "/*?*sort=*",
    "/*?*min_price=*",
    "/*?*max_price=*",
    "/*?*filter=*",
    "/*?*page=*",
  ];

  const commonAllows = [
    "/",
    "/api/uploads/",
    "/vendor/apply",
    "/shop/outdoor-tiles",
    "/inspiration",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "Google-Extended",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "GPTBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "PerplexityBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "ClaudeBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
    ],
    sitemap: `${BASE_SITE_URL}/sitemap.xml`,
  };
}
