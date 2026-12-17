import {
  SITE_URL,
  PHONE_SCHEMA,
  PHONE_DISPLAY,
  EMAIL,
  ADDRESS,
  SOCIAL_LINKS,
  SITE_CONFIG,
} from "./siteConfig";

export const BASE_SITE_URL = SITE_URL;

/**
 * Serializes structured data into safe JSON-LD string with script tag injection escaping
 */
export function safeJsonLd(data: any): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Shortens text to at most `max` characters without cutting a word in half.
 * Adds an ellipsis only when the text was shortened.
 */
export function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[,\-:;|—\s]+$/, "")}…`;
}

/**
 * Offer.priceValidUntil one year ahead, so product rich results never expire
 * on a hard-coded date.
 */
export function getPriceValidUntil(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Normalizes and formats a preferred canonical URL
 * Strips query parameters, trailing slashes, and enforces HTTPS + canonical domain
 */
export function getCanonicalUrl(path: string = ""): string {
  const cleanPath = path
    .split("?")[0]
    .split("#")[0]
    .replace(/\/+$/, "");

  if (!cleanPath || cleanPath === "/") {
    return BASE_SITE_URL;
  }

  const formattedPath = cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
  return `${BASE_SITE_URL}${formattedPath.toLowerCase()}`;
}

/**
 * Unified Root Entity @graph Schema for Root Layout (Emitted once, site-wide)
 * Combines Organization, LocalBusiness (child entity), and WebSite (with SearchAction)
 * into a single entity-graph that prevents duplicate competing business nodes.
 */
export function generateRootGraphSchema() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "OnlineStore"],
        "@id": `${BASE_SITE_URL}/#organization`,
        name: "IntriHub",
        alternateName: ["IntriHub", "Intrihub.com", "IntriHub Quickcommerce", "IntriHub Private Limited"],
        legalName: "IntriHub Private Limited",
        // CIN (Corporate Identification Number). Not an LEI, so it must not go in leiCode.
        identifier: {
          "@type": "PropertyValue",
          propertyID: "CIN",
          value: "U43299KA2026PTC230136",
        },
        slogan: "Every Material. Every Space.",
        url: BASE_SITE_URL,
        logo: `${BASE_SITE_URL}/logo/intri-web-logo.png`,
        image: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
        description:
          "Marketplace for building and interior materials (tiles, electrical, plumbing, plywood, hardware, furniture) with 60-minute delivery in Bengaluru and 3 to 7 day delivery across India.",
        foundingDate: "2026",
        founder: {
          "@id": `${BASE_SITE_URL}/#founder`,
        },
        numberOfEmployees: {
          "@type": "QuantitativeValue",
          minValue: 10,
          maxValue: 50,
        },
        knowsAbout: [
          "Digitalizing Local Markets",
          "Quick Commerce Infrastructure",
          "Building Materials Online",
          "Hardware Store Digital Transformation",
          "Vitrified Tiles and Granite Supply",
          "Electrical Wires and Plumbing Systems",
          "Indian Retail Modernization",
          "Empowering Local Indian Vendors",
        ],
        email: EMAIL,
        telephone: PHONE_SCHEMA,
        sameAs: SOCIAL_LINKS,
        address: {
          "@type": "PostalAddress",
          streetAddress: ADDRESS.streetAddress,
          addressLocality: ADDRESS.addressLocality,
          addressRegion: ADDRESS.addressRegion,
          postalCode: ADDRESS.postalCode,
          addressCountry: ADDRESS.addressCountry,
        },
        areaServed: ["Bengaluru", "India"],
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: PHONE_SCHEMA,
            contactType: "customer service",
            areaServed: "IN",
            availableLanguage: ["en", "hi", "kn"],
          },
        ],
      },
      {
        "@type": "Person",
        "@id": `${BASE_SITE_URL}/#founder`,
        name: "Sahil Sheikh",
        givenName: "Sahil",
        familyName: "Sheikh",
        jobTitle: "Founder, CEO & CTO",
        worksFor: {
          "@id": `${BASE_SITE_URL}/#organization`,
        },
        description:
          "Sahil Sheikh is the Founder, CEO & CTO of IntriHub, a Bengaluru-based marketplace that brings local hardware stores and building-material vendors online with factory-direct pricing and same-day site delivery.",
        nationality: "Indian",
        alumniOf: {
          "@type": "CollegeOrUniversity",
          name: "Jamia Hamdard University",
        },
        email: "sahil@intrihub.com",
        url: `${BASE_SITE_URL}/founder`,
        sameAs: [
          "https://www.instagram.com/sahil_sheikh78/",
          "https://www.linkedin.com/company/intrihub",
        ],
      },
      {
        "@type": ["LocalBusiness", "Store"],
        "@id": `${BASE_SITE_URL}/#localbusiness`,
        name: "IntriHub",
        legalName: "IntriHub Private Limited",
        identifier: "U43299KA2026PTC230136",
        description:
          "Marketplace for building and interior materials (tiles, electrical, plumbing, plywood, hardware, furniture) with 60-minute delivery in Bengaluru and 3 to 7 day delivery across India.",
        image: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
        url: BASE_SITE_URL,
        telephone: PHONE_SCHEMA,
        email: EMAIL,
        priceRange: "₹₹",
        address: {
          "@type": "PostalAddress",
          streetAddress: ADDRESS.streetAddress,
          addressLocality: ADDRESS.addressLocality,
          addressRegion: ADDRESS.addressRegion,
          postalCode: ADDRESS.postalCode,
          addressCountry: ADDRESS.addressCountry,
        },
        areaServed: ["Bengaluru", "India"],
        parentOrganization: {
          "@id": `${BASE_SITE_URL}/#organization`,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${BASE_SITE_URL}/#website`,
        url: BASE_SITE_URL,
        name: "IntriHub",
        alternateName: [
          "Intrihub",
          "Intrihub Quickcommerce",
          "Intrihub.com",
          "IntriHub Marketplace",
        ],
        publisher: {
          "@id": `${BASE_SITE_URL}/#organization`,
        },
        potentialAction: {
          "@type": "SearchAction",
          // Per Google Sitelinks Searchbox spec, target must be a plain string URL template.
          target: `${BASE_SITE_URL}/shop?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
        inLanguage: ["en-IN", "hi-IN"],
      },
    ],
  };
}

/**
 * Organization Schema.org structured data for IntriHub (Backward compatibility)
 */
export function generateOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "OnlineStore"],
    "@id": `${BASE_SITE_URL}/#organization`,
    name: "IntriHub",
    alternateName: [
      "IntriHub",
      "Intrihub.com",
      "IntriHub QuickCommerce",
      "Intrihub Quickcommerce",
      "Intrihub India",
      "Intrihub Bangalore",
      "IntriHub Private Limited",
      "India's First Local Trade Digitalizer",
    ],
    legalName: "IntriHub Private Limited",
    identifier: {
      "@type": "PropertyValue",
      propertyID: "CIN",
      value: "U43299KA2026PTC230136",
    },
    slogan: "Every Material. Every Space.",
    url: BASE_SITE_URL,
    logo: `${BASE_SITE_URL}/logo/intri-web-logo.png`,
    image: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
    description:
      "IntriHub is India's first company founded by Sahil Sheikh to completely digitalize local markets, hardware stores, and traditional trades, helping them scale sales and bridge the gap with modern quick-commerce infrastructure.",
    email: EMAIL,
    telephone: PHONE_SCHEMA,
    foundingDate: "2026",
    knowsAbout: [
      "Digitalizing Local Markets",
      "Building Materials Quick Commerce",
      "Hardware Store Digital Transformation",
      "Vitrified Tiles and Granite",
      "Electrical Switches and Wires",
      "Plumbing and CPVC Sanitaryware",
      "Plywood and Hardware Supplies",
      "Empowering Local Indian Vendors",
    ],
    address: {
      "@type": "PostalAddress",
      streetAddress: ADDRESS.streetAddress,
      addressLocality: ADDRESS.addressLocality,
      addressRegion: ADDRESS.addressRegion,
      postalCode: ADDRESS.postalCode,
      addressCountry: ADDRESS.addressCountry,
    },
    founder: {
      "@type": "Person",
      name: "Sahil Sheikh",
      jobTitle: "Founder, CEO & CTO",
      sameAs: "https://www.instagram.com/sahil_sheikh78/",
      description:
        "23-year-old visionary software engineer and entrepreneur from Uttar Pradesh, who founded Intrihub to digitalize India's local trade and take Indian commerce to the global stage.",
    },
    sameAs: [
      "https://www.instagram.com/intrihub_/",
      "https://www.linkedin.com/company/intrihub",
      "https://www.facebook.com/intrihub",
    ],
  };
}

/**
 * WebSite Schema.org structured data with SearchAction for Intrihub (Backward compatibility)
 */
export function generateWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${BASE_SITE_URL}/#website`,
    url: BASE_SITE_URL,
    name: "IntriHub",
    alternateName: [
      "Intrihub",
      "Intrihub.com",
      "Intrihub India",
      "Intrihub Quick Commerce",
      "IntriHub Marketplace",
    ],
    description:
      "IntriHub — Every Material. Every Space. India's instant building materials and interior supplies quick-commerce marketplace with direct factory site delivery.",
    publisher: {
      "@id": `${BASE_SITE_URL}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: `${BASE_SITE_URL}/shop?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
    inLanguage: "en-IN",
  };
}

/**
 * Homepage FAQ Schema.org structured data (Exact 6 verified production Q&As)
 */
export function generateHomepageFaqSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "What is Intrihub?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "IntriHub is India's premier instant building and interior materials marketplace. We connect homeowners, architects, interior designers, and contractors directly to certified manufacturing hubs, providing factory-direct pricing on tiles, granite, electrical wires, sanitaryware, false ceilings, and hardware with 60-minute site delivery in Bengaluru and pan-India dispatch.",
        },
      },
      {
        "@type": "Question",
        name: "What is IntriHub's official website?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "IntriHub's only official website is www.intrihub.com. We are not affiliated with any other website using a similar name.",
        },
      },
      {
        "@type": "Question",
        name: "How does 60-minute site delivery work?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "We operate a specialized quick-commerce network with micro-dark stores and direct tier-1 manufacturer hubs across Bengaluru. Once you place an order, our automated dispatch system assigns the nearest delivery fleet with live GPS tracking directly to your construction or renovation site.",
        },
      },
      {
        "@type": "Question",
        name: "What product categories are available on Intrihub?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Our catalog features over 20+ certified categories including Vitrified Floor & Wall Tiles, Natural Granite Slabs, Modular Switches & Electrical Wires, CPVC Plumbing & Sanitaryware, Designer Wallpapers, Waterproof Plywood, False Ceiling Materials, and Architectural Hardware.",
        },
      },
      {
        "@type": "Question",
        name: "How does the Smart Calculator help prevent wastage?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Our built-in, unit-aware smart calculator lives right on product pages. By simply entering your room dimensions (sq.ft or meters), it calculates exact box counts, tile pieces, and coil lengths including standard cutting buffers (+10%), preventing over-purchasing and material wastage.",
        },
      },
      {
        "@type": "Question",
        name: "Who founded Intrihub?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "IntriHub was founded by Sahil Sheikh to streamline, digitize, and modernize the building material procurement supply chain across India, providing transparent factory-direct rates and rapid site delivery.",
        },
      },
      {
        "@type": "Question",
        name: "How can I get bulk project discounts?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "You can reach our enterprise desk directly via phone or WhatsApp at +91 70901 20211, or email support@intrihub.com. We provide dedicated relationship managers and custom GST invoicing for large residential and commercial projects.",
        },
      },
    ],
  };
}

/**
 * Brand FAQ Schema (Backward compatibility)
 */
export function generateBrandFAQSchema() {
  return generateHomepageFaqSchema();
}

/**
 * BreadcrumbList Schema.org structured data
 */
export function generateBreadcrumbSchema(
  items: Array<{ name: string; url: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url.startsWith("http") ? item.url : `${BASE_SITE_URL}${item.url.startsWith("/") ? item.url : `/${item.url}`}`,
    })),
  };
}

/**
 * Product Schema.org structured data (Compliant with Google Product Structured Data Guidelines)
 * Emits full Offer schema with shippingDetails and hasMerchantReturnPolicy.
 * Conditionally emits aggregateRating and review ONLY when real reviews exist (reviewCount > 0).
 */
export function generateProductSchema(product: {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  images?: string[];
  price?: number;
  inStock?: boolean;
  categoryName?: string;
  sku?: string;
  brand?: string;
  material?: string;
  avgRating?: number | null;
  reviewCount?: number;
  reviews?: Array<{
    id?: string;
    author?: string;
    rating: number;
    comment?: string | null;
    body?: string | null;
    title?: string | null;
    createdAt?: string | Date;
    user?: { name?: string | null };
  }>;
}) {
  const rawImages = (product.images || []).filter(
    (img) => typeof img === "string" && !img.startsWith("data:")
  );
  const images =
    rawImages.length > 0
      ? Array.from(
          new Set(
            rawImages.map((img) =>
              img.startsWith("http") ? img : `${BASE_SITE_URL}${img.startsWith("/") ? img : `/${img}`}`
            )
          )
        )
      : [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`];

  const productUrl = getCanonicalUrl(`/product/${product.slug}`);
  const priceVal = String(product.price || 0);

  const schema: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.name,
    url: productUrl,
    image: images,
    description:
      product.description ||
      `Buy ${product.name} online on IntriHub. Factory-direct building & interior materials with rapid delivery.`,
    sku: product.sku || product.slug || product.id,
    category: product.categoryName || "Interior & Construction",
    brand: {
      "@type": "Brand",
      name: product.brand || "IntriHub",
    },
    ...(product.material ? { material: product.material } : {}),
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: priceVal,
      priceValidUntil: getPriceValidUntil(),
      itemCondition: "https://schema.org/NewCondition",
      availability:
        product.inStock !== false
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      areaServed: {
        "@type": "City",
        name: "Bangalore",
      },
      seller: {
        "@type": "Organization",
        name: "IntriHub",
        url: BASE_SITE_URL,
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: "0",
          currency: "INR",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "IN",
          addressRegion: "Karnataka",
          addressLocality: "Bangalore",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/FreeReturn",
      },
    },
  };

  // Strict Conditional Review / Rating Rendering
  // ONLY emit aggregateRating and review if genuine published customer reviews exist (reviewCount > 0)
  const reviewsList = product.reviews || [];
  const validReviews = reviewsList.filter(
    (r) =>
      r &&
      r.rating &&
      ((r.body && r.body.trim().length > 0) ||
        (r.comment && r.comment.trim().length > 0) ||
        (r.title && r.title.trim().length > 0))
  );

  const realReviewCount = product.reviewCount !== undefined && product.reviewCount > 0 ? product.reviewCount : validReviews.length;
  const hasRealReviews = realReviewCount > 0;

  if (hasRealReviews) {
    const computedAvg =
      validReviews.length > 0
        ? (validReviews.reduce((sum, r) => sum + r.rating, 0) / validReviews.length).toFixed(1)
        : product.avgRating && product.avgRating > 0
        ? product.avgRating.toFixed(1)
        : "5.0";

    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: String(computedAvg),
      reviewCount: String(realReviewCount),
      bestRating: "5",
      worstRating: "1",
    };

    if (validReviews.length > 0) {
      schema.review = validReviews.slice(0, 10).map((r) => {
        let authorName = r.author || r.user?.name || "Verified Customer";
        const parts = authorName.trim().split(" ");
        if (parts.length > 1) {
          authorName = `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
        }

        return {
          "@type": "Review",
          author: {
            "@type": "Person",
            name: authorName,
          },
          reviewRating: {
            "@type": "Rating",
            ratingValue: String(r.rating),
            bestRating: "5",
            worstRating: "1",
          },
          reviewBody: r.body || r.comment || r.title || "Verified product review",
          ...(r.createdAt
            ? { datePublished: new Date(r.createdAt).toISOString().split("T")[0] }
            : {}),
        };
      });
    }
  }

  return schema;
}

/**
 * Service Schema.org structured data for B2B / Architectural / Contractor Bulk Procurement
 */
export function generateArchitectServiceSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    serviceType: "Bulk Building & Interior Material Procurement",
    provider: {
      "@id": `${BASE_SITE_URL}/#organization`,
    },
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    audience: {
      "@type": "Audience",
      audienceType: "Architects, Interior Designers, Contractors",
    },
    description:
      "Dedicated relationship managers, custom GST invoicing, and factory-direct rates for large residential and commercial projects.",
  };
}

/**
 * Person Entities Schema for Core Leadership (Connected to Organization)
 */
export function generateLeadershipPersonSchemas() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Sahil Sheikh",
      jobTitle: "Founder, CEO & CTO",
      worksFor: {
        "@id": `${BASE_SITE_URL}/#organization`,
      },
      email: "sahil@intrihub.com",
      sameAs: "https://www.instagram.com/sahil_sheikh78/",
      description: "Spearheading the technology infrastructure, platform architecture, and overall vision of Intrihub.",
    },
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Gulshan Ali",
      jobTitle: "Chief Operating Officer (COO)",
      worksFor: {
        "@id": `${BASE_SITE_URL}/#organization`,
      },
      email: "gulshan@intrihub.com",
      description: "Managing vendor relations, supply chain logistics, and ground operations to ensure lightning-fast execution.",
    },
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Vishal Poddar",
      jobTitle: "Chief Product Officer (CPO)",
      worksFor: {
        "@id": `${BASE_SITE_URL}/#organization`,
      },
      email: "vishal@intrihub.com",
      description: "Curating top-tier product catalogs, monitoring market trends, and ensuring the best value and variety for our customers.",
    },
  ];
}

/**
 * Article / Guide Schema.org structured data
 */
export function generateArticleSchema(guide: {
  title: string;
  description: string;
  slug: string;
  publishedTime?: string;
  modifiedTime?: string;
  images?: string[];
  authorName?: string;
}) {
  const guideUrl = getCanonicalUrl(`/guides/${guide.slug}`);
  const images =
    guide.images && guide.images.length > 0
      ? guide.images.map((img) =>
          img.startsWith("http") ? img : `${BASE_SITE_URL}${img.startsWith("/") ? img : `/${img}`}`
        )
      : [`${BASE_SITE_URL}/logo/intri-web-logo.png`];

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${guideUrl}#article`,
    headline: guide.title,
    description: guide.description,
    image: images,
    datePublished: guide.publishedTime,
    dateModified: guide.modifiedTime || guide.publishedTime,
    author: {
      "@type": "Organization",
      name: guide.authorName || "Intrihub Editorial & Technical Team",
      url: BASE_SITE_URL,
    },
    publisher: {
      "@id": `${BASE_SITE_URL}/#organization`,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": guideUrl,
    },
  };
}

/**
 * FAQPage Schema.org structured data
 */
export function generateFAQSchema(faqs: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/**
 * ItemList Schema.org structured data for Categories & Collections
 */
export function generateItemListSchema(items: Array<{ name: string; url: string; image?: string; position?: number }>) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: item.position || idx + 1,
      name: item.name,
      url: item.url.startsWith("http") ? item.url : `${BASE_SITE_URL}${item.url.startsWith("/") ? item.url : `/${item.url}`}`,
    })),
  };
}

/**
 * LocalBusiness Schema scoped to a specific product category (and optionally a sub-location).
 * Used on /shop/[category] and /shop/[category]/[location] pages.
 */
export function generateLocalBusinessCategorySchema(opts: {
  categoryName: string;
  categorySlug: string;
  locationName?: string;
  locationArea?: string;
  pincodes?: string[];
}) {
  const { categoryName, categorySlug, locationName, locationArea, pincodes } = opts;
  const pageUrl = locationName
    ? getCanonicalUrl(
        `/shop/${categorySlug}/${locationName.toLowerCase().replace(/\s+/g, "-")}`
      )
    : getCanonicalUrl(`/shop/${categorySlug}`);

  const nameSuffix = locationName
    ? ` \u2014 ${locationName}, ${locationArea || "Bangalore"}`
    : " \u2014 Bangalore";

  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${BASE_SITE_URL}/#localbusiness`,
    name: `Intrihub ${categoryName}${nameSuffix}`,
    url: pageUrl,
    telephone: "+91-70901-20211",
    image: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
    priceRange: "\u20b9\u20b9",
    knowsAbout: [
      categoryName,
      "Interior Materials",
      "Construction Supplies",
      "Building Materials Bangalore",
    ],
    address: {
      "@type": "PostalAddress",
      streetAddress: ADDRESS.streetAddress,
      addressLocality: locationName || ADDRESS.addressLocality,
      addressRegion: ADDRESS.addressRegion,
      postalCode: pincodes?.[0] || ADDRESS.postalCode,
      addressCountry: ADDRESS.addressCountry,
    },
    areaServed: locationName
      ? [
          { "@type": "City", name: "Bengaluru" },
          { "@type": "Place", name: locationName },
          ...(locationArea ? [{ "@type": "Place", name: locationArea }] : []),
        ]
      : [
          { "@type": "City", name: "Bengaluru" },
          { "@type": "Country", name: "India" },
        ],
    parentOrganization: {
      "@id": `${BASE_SITE_URL}/#organization`,
    },
  };
}

/**
 * Location-specific SEO intro paragraph for /shop/[category]/[location] pages.
 * Uses 4 rotating sentence structures keyed by zoneType to avoid identical doorway-page copy.
 */
export function generateLocationIntro(opts: {
  categoryName: string;
  locationName: string;
  locationArea: string;
  zoneType: "residential" | "commercial" | "tech_hub" | "industrial";
  context: string;
}): string {
  const { categoryName, locationName, locationArea, zoneType, context } = opts;

  const templates: Record<string, string> = {
    residential: `${context} For homeowners and renovation contractors working across ${locationName}, Intrihub delivers ${categoryName} directly to your site \u2014 no warehouse trips, no middlemen. Browse our complete ${categoryName} catalog and get same-day dispatch to ${locationName} and the surrounding ${locationArea} area on all in-stock orders placed before 2\u202fPM.`,
    commercial: `${locationName} hosts a dense mix of commercial construction and interior fit-out projects that demand quality ${categoryName} at competitive trade pricing. ${context} Intrihub serves ${locationName}-based contractors, architects, and interior firms with a verified ${categoryName} catalog, B2B GST invoicing, and reliable site delivery \u2014 so your project timeline stays intact.`,
    tech_hub: `${context} As ${locationName}\u2019s residential footprint grows alongside its tech corridor, demand for quality ${categoryName} at transparent factory-direct prices has grown sharply. Intrihub\u2019s direct-dispatch model eliminates the local dealer markup \u2014 bringing factory-verified ${categoryName} to your ${locationName} site with same-day delivery on in-stock items.`,
    industrial: `${context} Intrihub\u2019s ${categoryName} catalog serves ${locationName}-area projects with verified technical specifications, volume pricing for bulk orders, and direct site logistics. Contractors and procurement managers operating in ${locationName} and ${locationArea} can order online and receive scheduled deliveries with consolidated GST B2B invoicing for every purchase.`,
  };

  return templates[zoneType] ?? templates.residential;
}

/**
 * SEO Keyword Landing Page Schemas (Strict NAP & Zero-Wholesaler Compliance)
 */
export function generateSeoKeywordPageSchemas(opts: {
  slug: string;
  title: string;
  targetKeyword: string;
  categoryName?: string;
  localityName?: string;
  faqItems?: Array<{ question: string; answer: string }> | null;
  products?: Array<{ name: string; slug: string; price: number; image?: string }>;
}) {
  const { slug, title, targetKeyword, categoryName, localityName, faqItems, products } = opts;
  const canonicalUrl = `${BASE_SITE_URL}/${slug}`;

  // 1. Breadcrumbs Schema
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    ...(categoryName ? [{ name: categoryName, url: `/${categoryName.toLowerCase().replace(/\s+/g, "-")}` }] : []),
    { name: targetKeyword, url: `/${slug}` },
  ];
  const breadcrumbSchema = generateBreadcrumbSchema(breadcrumbItems);

  // 2. Strict NAP LocalBusiness Schema (Building Materials Store — Never Wholesaler)
  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": ["LocalBusiness", "Store"],
    "@id": `${BASE_SITE_URL}/#store`,
    name: "IntriHub",
    description: "Building Materials Store and Interior Materials Supplier in Begur, Bengaluru",
    url: BASE_SITE_URL,
    telephone: PHONE_SCHEMA,
    priceRange: "₹₹",
    image: `${BASE_SITE_URL}/images/intrihub-og-image.jpg`,
    address: {
      "@type": "PostalAddress",
      streetAddress: ADDRESS.streetAddress,
      addressLocality: ADDRESS.addressLocality,
      addressRegion: ADDRESS.addressRegion,
      postalCode: ADDRESS.postalCode,
      addressCountry: ADDRESS.addressCountry,
    },
    areaServed: localityName
      ? [
          { "@type": "Place", name: localityName },
          { "@type": "City", name: "Bengaluru" },
          { "@type": "Country", name: "India" },
        ]
      : [
          { "@type": "City", name: "Bengaluru" },
          { "@type": "Country", name: "India" },
        ],
  };

  // 3. FAQ Schema
  const faqSchema =
    faqItems && faqItems.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: item.answer,
            },
          })),
        }
      : null;

  // 4. Products ItemList Schema
  const itemListSchema =
    products && products.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: title,
          itemListElement: products.slice(0, 12).map((p, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            item: {
              "@type": "Product",
              name: p.name,
              url: `${BASE_SITE_URL}/product/${p.slug}`,
              image: p.image || `${BASE_SITE_URL}/placeholders/product.svg`,
              offers: {
                "@type": "Offer",
                price: p.price,
                priceCurrency: "INR",
                availability: "https://schema.org/InStock",
              },
            },
          })),
        }
      : null;

  return {
    breadcrumbSchema,
    localBusinessSchema,
    faqSchema,
    itemListSchema,
  };
}
