"use server";
import { denyUnlessStaff } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { isAdminCaller, resolveActingVendorId } from "@/lib/vendor-acting";
import type { Product } from "@/lib/data/products";
import { formatProduct, safeRevalidate } from "@/lib/formatters";
import { recordHardDeleteRedirect } from "@/lib/redirects";
import { getCategorySlugFamily } from "@/lib/redirects/category-map";
import { haversineDistanceKm } from "@/lib/delivery/geo";
import { safeSlugify } from "@/lib/validators";
import { calcSellingPrice, rateFromTargetPrice } from "@/lib/pricing";
import { validateTierInput } from "@/lib/tier-pricing";
import {
  resolveAndValidateProductPricing,
  recordPriceAuditAndCheckAbuse,
  getCategoryMarginPct,
} from "@/lib/pricing-server";

export type CreateProductInput = {
  name: string;
  slug?: string;
  categoryId?: string | null;
  categorySlug: string;
  categoryName?: string;
  subcategory?: string | null;
  brand?: string | null;
  modelNumber?: string | null;
  sku?: string | null;
  material: string;
  thickness?: string | null;
  finish?: string | null;
  description: string;
  shortDescription?: string | null;
  images: string[];
  videos?: string[];
  unitOfSale?: string;
  sellingUnit?: string;
  vendorRate?: number | null;
  baseUnit?: string | null;
  conversionRatio?: number | null;
  piecesPerUnit?: number | null;
  lengthPerUnit?: number | null;
  weightKg?: number | null;
  isBulky?: boolean;
  minOrderQuantity?: number;
  maxOrderQuantity?: number | null;
  incrementQuantity?: number;
  allowDecimals?: boolean;
  decimalPrecision?: number;
  mrp?: number | null;
  costPrice?: number | null; // Landing / purchase cost (For Margin Calculation)
  grade?: string | null;
  series?: string | null;
  warranty?: string | null;
  countryOfOrigin?: string;
  hsnCode?: string | null;
  gstPercent?: number;
  hasVariants?: boolean;
  gstRate?: number | null;
  attributes?: { key: string; value: string }[];
  /** Quantity tiers. `price` is the VENDOR rate at minQuantity+ (see lib/tier-pricing.ts). */
  priceTiers?: { minQuantity: number; maxQuantity?: number | null; price: number; customerType?: string; variantId?: string | null }[];
  variants: {
    sku?: string | null;
    variantName?: string | null;
    size?: string;
    finish?: any;
    color?: string;
    colorHex?: string | null;
    thickness?: string | null;
    swatchImage?: string | null;
    image?: string | null;
    images?: string[];
    unit?: string | null;
    attributeLabel?: string | null;
    attributeValue?: string | null;
    attributes?: Record<string, any> | null;
    variantSpecs?: any;
    mrp?: number | null;
    costPrice?: number | null; // Landing / purchase cost (For Margin Calculation)
    weightKg?: number | null;
    price?: number | null;
    pricePerBox?: number;
    pricePerSqft?: number;
    sqftPerBox?: number;
    piecesPerBox?: number;
    stockBoxes?: number;
    active?: boolean;
    lowStockAlert?: number | null;
    minOrderQuantity?: number | null;
    maxOrderQuantity?: number | null;
    isDefault?: boolean;
    barcode?: string | null;
    salePrice?: number | null;
    saleStartDate?: string | Date | null;
    saleEndDate?: string | Date | null;
    allowBackorders?: boolean;
    // 🏷️ Badges & Marketing Labels
    customBadgeText?: string | null;
    badgeColor?: string | null;
    tags?: string[];
    showAutoDiscount?: boolean;
  }[];
  isBestseller?: boolean;
  isNew?: boolean;
  isTrending?: boolean;
  // 🏷️ Badges & Marketing Labels (Product Level)
  tags?: string[];
  customBadgeText?: string | null;
  badgeColor?: string | null;
  showAutoDiscount?: boolean;
  manualRating?: number | null;
  manualReviewCount?: number | null;
  specs?: any;
  vendorId?: string | null;
  status?: "active" | "paused" | "draft" | "archived";
  approvalStatus?: "pending" | "approved" | "rejected";
  rejectionReason?: string | null;
  coverageRate?: number | null;
  piecesPerBox?: number | null;
  wastageFactor?: number | null;
  createdByAdminId?: string | null;
  updatedByAdminId?: string | null;
  // Phase 2 Fields
  manufacturer?: string | null;
  condition?: "New" | "Refurbished" | "Used" | string | null;
  highlights?: string[];
  keywords?: string[];
  salePrice?: number | null;
  saleStartDate?: string | Date | null;
  saleEndDate?: string | Date | null;
  allowBackorders?: boolean;
  // Phase 4: Dimensions, Shipping, Returns & Compliance
  dimensions?: { lengthCm?: number; widthCm?: number; heightCm?: number; packedWeightKg?: number } | null;
  inTheBox?: string | null;
  manufactureDate?: string | Date | null;
  expiryDate?: string | Date | null;
  shippingMode?: string | null;
  dispatchTimeDays?: number | null;
  pincodesServed?: string[];
  freeDeliveryAbove?: number | null;
  deliveryCharge?: number | null;
  allowScheduledDelivery?: boolean;
  allowCod?: boolean;
  isFragile?: boolean;
  isPerishable?: boolean;
  returnPolicyDays?: number | null;
  replacementAllowed?: boolean;
  warrantyType?: string | null;
  warrantyDuration?: string | null;
  returnConditions?: string | null;
  complianceDeclarations?: Record<string, any> | null;
  certificates?: string[];
  vendorDeclaration?: boolean;
  // Phase 5: SEO, Scheduling & Featured
  metaTitle?: string | null;
  metaDescription?: string | null;
  isFeatured?: boolean;
  scheduledPublishDate?: string | Date | null;
};

import { products as defaultProducts } from "@/lib/data/products";

export async function getProducts(options?: {
  categorySlug?: string;
  isTrending?: boolean;
  isBestseller?: boolean;
  isNewArrival?: boolean;
  search?: string;
  limit?: number;
  skip?: number;
  offset?: number;
  inStockOnly?: boolean;
  vendorId?: string;
  status?: string;
  approvalStatus?: string;
  includeAllStatuses?: boolean;
  lat?: number;
  lng?: number;
}): Promise<Product[]> {
  try {
    const where: any = {};

    // Validate coordinates if provided
    const validLat = options?.lat !== undefined && !isNaN(Number(options.lat)) && Number(options.lat) >= -90 && Number(options.lat) <= 90 ? Number(options.lat) : undefined;
    const validLng = options?.lng !== undefined && !isNaN(Number(options.lng)) && Number(options.lng) >= -180 && Number(options.lng) <= 180 ? Number(options.lng) : undefined;
    const isNearest = validLat !== undefined && validLng !== undefined;

    // For customer storefront, strictly enforce active & approved unless includeAllStatuses is true
    if (!options?.includeAllStatuses) {
      if (options?.status) {
        where.status = options.status;
      } else {
        where.status = "active";
      }

      if (options?.approvalStatus) {
        where.approvalStatus = options.approvalStatus;
      } else {
        where.approvalStatus = "approved";
      }

      // Hide products belonging to offline vendors from customer storefront
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { vendorId: null },
            { vendor: { isOnline: true } },
          ],
        },
      ];
    } else {
      if (options?.status && options.status !== "all") {
        where.status = options.status;
      }
      if (options?.approvalStatus && options.approvalStatus !== "all") {
        where.approvalStatus = options.approvalStatus;
      }
    }

    if (options?.vendorId) {
      where.vendorId = options.vendorId;
    }

    if (options?.categorySlug && options.categorySlug !== "all") {
      // Products can still sit under an old slug that now redirects to this category
      const family = getCategorySlugFamily(options.categorySlug);
      const cats = await prisma.category.findMany({
        where: { slug: { in: family } },
        include: { children: true },
      });

      const matchingSlugs = [
        ...new Set([...family, ...cats.flatMap((cat) => cat.children.map((c) => c.slug))]),
      ];

      where.OR = [
        { categorySlug: { in: matchingSlugs } },
        { category: { slug: { in: matchingSlugs } } },
        { category: { parent: { slug: { in: family } } } },
      ];
    }
    if (options?.isTrending) {
      where.isTrending = true;
    }
    if (options?.isBestseller) {
      where.isBestseller = true;
    }
    if (options?.isNewArrival) {
      where.isNewArrival = true;
    }
    if (options?.inStockOnly) {
      where.inStock = true;
    }
    if (options?.search) {
      const rawTerm = options.search.trim();
      const words = rawTerm.split(/\s+/).filter(Boolean);

      if (words.length > 0) {
        where.AND = [
          ...(where.AND || []),
          ...words.map((word) => ({
            OR: [
              { name: { contains: word, mode: "insensitive" } },
              { description: { contains: word, mode: "insensitive" } },
              { categoryName: { contains: word, mode: "insensitive" } },
              { categorySlug: { contains: word, mode: "insensitive" } },
              { subcategory: { contains: word, mode: "insensitive" } },
              { material: { contains: word, mode: "insensitive" } },
              { finish: { contains: word, mode: "insensitive" } },
              { size: { contains: word, mode: "insensitive" } },
              { look: { contains: word, mode: "insensitive" } },
              { usage: { contains: word, mode: "insensitive" } },
              {
                variants: {
                  some: {
                    OR: [
                      { finish: { contains: word, mode: "insensitive" } },
                      { size: { contains: word, mode: "insensitive" } },
                      { color: { contains: word, mode: "insensitive" } },
                    ],
                  },
                },
              },
              {
                attributes: {
                  some: {
                    OR: [
                      { key: { contains: word, mode: "insensitive" } },
                      { value: { contains: word, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          })),
        ];
      }
    }

    if (isNearest) {
      // Nearest-first sorting
      const dbProducts = await prisma.product.findMany({
        where,
        include: {
          variants: true,
          attributes: true,
          priceTiers: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              status: true,
              latitude: true,
              longitude: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 1000,
      });

      const getDist = (p: any): number => {
        if (p.vendor?.latitude != null && p.vendor?.longitude != null) {
          return haversineDistanceKm(validLat!, validLng!, p.vendor.latitude, p.vendor.longitude);
        }
        return Infinity;
      };

      dbProducts.sort((a, b) => {
        const distA = getDist(a);
        const distB = getDist(b);

        if (distA === Infinity && distB === Infinity) return 0;
        if (distA === Infinity) return 1;
        if (distB === Infinity) return -1;

        // F1-11: 100m tie-break rule
        if (Math.abs(distA - distB) < 0.1) {
          return 0; // retain database orderBy ranking
        }
        return distA - distB;
      });

      const startIdx = options?.skip ?? options?.offset ?? 0;
      const endIdx = options?.limit !== undefined ? startIdx + options.limit : undefined;
      const sliced = dbProducts.slice(startIdx, endIdx);

      return sliced.map(formatProduct);
    }

    const dbProducts = await prisma.product.findMany({
      where,
      include: {
        variants: true,
        attributes: true,
        priceTiers: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            status: true,
            latitude: true,
            longitude: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: options?.limit,
      skip: options?.skip ?? options?.offset ?? undefined,
    });

    return dbProducts.map(formatProduct);
  } catch (error) {
    console.error("Error fetching products from DB, falling back to static products:", error);
  }

  // Fallback to static products dataset
  let result = [...defaultProducts];
  if (!options?.includeAllStatuses) {
    result = result.filter(
      (p) => (p.status || "active") === "active" && (p.approvalStatus || "approved") === "approved"
    );
  }
  if (options?.vendorId) {
    result = result.filter((p) => p.vendorId === options.vendorId);
  }
  if (options?.categorySlug && options.categorySlug !== "all") {
    result = result.filter(
      (p) =>
        getCategorySlugFamily(options.categorySlug!).includes(p.categorySlug) ||
        (options.categorySlug === "tiles-stone" &&
          ["floor-tiles", "wall-tiles", "bathroom-tiles", "kitchen-tiles", "outdoor-tiles", "designer-tiles", "granite"].includes(p.categorySlug))
    );
  }
  if (options?.isTrending) {
    result = result.filter((p) => p.tags?.includes("Trending") || p.isBestseller);
  }
  if (options?.isBestseller) {
    result = result.filter((p) => p.isBestseller);
  }
  if (options?.isNewArrival) {
    result = result.filter((p) => p.isNew);
  }
  if (options?.search) {
    const rawTerm = options.search.trim().toLowerCase();
    const words = rawTerm.split(/\s+/).filter(Boolean);
    result = result.filter((p) => {
      const searchTarget = [
        p.name,
        p.description,
        p.categoryName,
        p.categorySlug,
        p.material,
        ...(p.tags || []),
        ...(p.variants?.map((v) => `${v.finish} ${v.size} ${v.color}`) || []),
        ...(p.attributes?.map((a) => `${a.key} ${a.value}`) || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return words.every((word) => searchTarget.includes(word));
    });
  }
  if (options?.skip || options?.offset) {
    const start = options.skip ?? options.offset ?? 0;
    result = result.slice(start);
  }
  if (options?.limit) {
    result = result.slice(0, options.limit);
  }

  return result;
}

export async function getProductBySlug(slug: string, options?: { includeAllStatuses?: boolean }): Promise<Product | null> {
  try {
    const dbProduct = await prisma.product.findUnique({
      where: { slug },
      include: {
        variants: true,
        attributes: true,
        priceTiers: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            status: true,
            isOnline: true,
          },
        },
      },
    });

    if (dbProduct) {
      if (!options?.includeAllStatuses) {
        // Allow active, discontinued, and out_of_stock on direct URLs to avoid SEO 404s
        const isPubliclyViewable =
          dbProduct.approvalStatus === "approved" &&
          (dbProduct.status === "active" ||
            dbProduct.status === "discontinued" ||
            dbProduct.status === "out_of_stock" ||
            dbProduct.status === "archived");

        if (!isPubliclyViewable) {
          return null;
        }

        // Hide if vendor is offline
        if (dbProduct.vendor && dbProduct.vendor.isOnline === false) {
          return null;
        }
      }
      const marginPct = await getCategoryMarginPct(prisma, dbProduct.categoryId, dbProduct.categorySlug, dbProduct.vendorId, (dbProduct as any).commissionPct);
      return formatProduct(dbProduct, { marginPct });
    }
  } catch (error) {
    console.error(`Error fetching product by slug ${slug} from DB:`, error);
  }

  // Fallback to static catalog
  const staticProduct = defaultProducts.find((p) => p.slug === slug);
  return staticProduct || null;
}

export async function getProductById(id: string, options?: { includeAllStatuses?: boolean }): Promise<Product | null> {
  try {
    const dbProduct = await prisma.product.findUnique({
      where: { id },
      include: {
        variants: true,
        attributes: true,
        priceTiers: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            status: true,
            isOnline: true,
          },
        },
      },
    });

    if (!dbProduct) return null;
    if (!options?.includeAllStatuses) {
      if (dbProduct.status !== "active" || dbProduct.approvalStatus !== "approved") {
        return null;
      }
      if (dbProduct.vendor && dbProduct.vendor.isOnline === false) {
        return null;
      }
    }
    const marginPct = await getCategoryMarginPct(prisma, dbProduct.categoryId, dbProduct.categorySlug, dbProduct.vendorId, (dbProduct as any).commissionPct);
    return formatProduct(dbProduct, { marginPct });
  } catch (error) {
    console.error(`Error fetching product by id ${id}:`, error);
    return null;
  }
}

const productSectionCache = new Map<string, { data: Product[]; timestamp: number }>();
const PRODUCT_SECTION_CACHE_TTL = 1000 * 60 * 3; // 3 minutes

export async function invalidateHomepageProductsCache(): Promise<void> {
  productSectionCache.clear();
}

export async function getHomepageSections(): Promise<{
  trending: Product[];
  bestsellers: Product[];
  newArrivals: Product[];
}> {
  const cacheKey = "homepage-sections-v2";
  const cached = productSectionCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < PRODUCT_SECTION_CACHE_TTL) {
    return cached.data as any;
  }

  // Fetch candidate products in ONE single optimized database roundtrip
  const allCandidates = await getProducts({ limit: 30 });

  const trending = allCandidates.filter((p) => p.isTrending || p.tags?.includes("Trending")).slice(0, 16);
  const bestsellers = allCandidates.filter((p) => p.isBestseller).slice(0, 16);
  const newArrivals = allCandidates.filter((p) => p.isNew || (p as any).isNewArrival).slice(0, 16);

  const fallback = allCandidates.slice(0, 16);

  const result = {
    trending: trending.length > 0 ? trending : fallback,
    bestsellers: bestsellers.length > 0 ? bestsellers : fallback,
    newArrivals: newArrivals.length > 0 ? newArrivals : fallback,
  };

  productSectionCache.set(cacheKey, { data: result as any, timestamp: now });
  return result;
}

export async function getTrendingProducts(limit = 8): Promise<Product[]> {
  const sections = await getHomepageSections();
  return sections.trending.slice(0, limit);
}

export async function getBestsellers(limit = 8): Promise<Product[]> {
  const sections = await getHomepageSections();
  return sections.bestsellers.slice(0, limit);
}

export async function getBestsellerProducts(limit = 8): Promise<Product[]> {
  return getBestsellers(limit);
}

export async function getNewArrivals(limit = 8): Promise<Product[]> {
  const sections = await getHomepageSections();
  return sections.newArrivals.slice(0, limit);
}

export async function getNewArrivalProducts(limit = 8): Promise<Product[]> {
  return getNewArrivals(limit);
}

export async function getRelatedProducts(productId: string, categorySlug: string, limit = 4): Promise<Product[]> {
  try {
    const dbProducts = await prisma.product.findMany({
      where: {
        categorySlug,
        id: { not: productId },
        status: "active",
        approvalStatus: "approved",
        AND: [
          {
            OR: [
              { vendorId: null },
              { vendor: { isOnline: true } },
            ],
          },
        ],
      },
      include: {
        variants: true,
        attributes: true,
      },
      take: limit,
    });

    return dbProducts.map(formatProduct);
  } catch (error) {
    console.error("Error fetching related products:", error);
    return [];
  }
}

export async function searchProducts(query: string): Promise<Product[]> {
  if (!query || query.trim() === "") return [];
  return getProducts({ search: query.trim(), limit: 10 });
}

// ---------------- Admin Mutations ----------------

/** The packed weight the vendor typed, in kg. */
function packedWeight(input: { dimensions?: { packedWeightKg?: number } | null }): number | null {
  const kg = Number(input.dimensions?.packedWeightKg);
  return kg > 0 ? kg : null;
}

const PLATFORM_ONLY_TAGS = new Set(["BEST_SELLER", "TOP_RATED"]);

function stripPlatformOnlyTags(input: any) {
  const clean = (tags: unknown) =>
    Array.isArray(tags) ? tags.filter((t) => !PLATFORM_ONLY_TAGS.has(String(t))) : tags;
  if (input.tags) input.tags = clean(input.tags);
  if (Array.isArray(input.variants)) {
    input.variants = input.variants.map((v: any) => (v && v.tags ? { ...v, tags: clean(v.tags) } : v));
  }
}

/** The message for the first option that would sell above its MRP, or null. */
function variantAboveMrp(rows: Array<{ name?: string | null; price: number; mrp: number }>): string | null {
  const bad = rows.find((r) => r.mrp > 0 && r.price > r.mrp);
  return bad ? `${bad.name || "This item"}: the customer price ₹${bad.price} is above the MRP ₹${bad.mrp}` : null;
}

export async function createProduct(input: CreateProductInput) {
  try {
    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    const workspaceContext = await resolveVendorContext();

    let cpoSession: any = null;
    let adminSession: any = null;

    if (!workspaceContext) {
      try {
        const { getCpoSession } = await import("@/lib/cpo/auth");
        cpoSession = await getCpoSession();
      } catch {}
      if (!cpoSession) {
        try {
          const { getAdminSession } = await import("@/lib/server-auth");
          adminSession = await getAdminSession();
        } catch {}
      }
    }

    const isCpo = workspaceContext?.actor.type === "CPO" || !!cpoSession;
    const isAdmin = workspaceContext?.actor.type === "ADMIN" || !!adminSession;
    // This is a server action, so nothing the caller sends proves who they are. A vendor
    // call is accepted only when the session (cookie, or the vendor's own mobile token)
    // belongs to the vendor named in the payload.
    const isAuthorizedVendorCall = Boolean(
      !workspaceContext &&
      !cpoSession &&
      !adminSession &&
      input.vendorId &&
      (await resolveActingVendorId(input.vendorId)) === input.vendorId
    );
    const isVendor = workspaceContext?.actor.type === "VENDOR" || isAuthorizedVendorCall;
    const isTestMode = process.env.NODE_ENV === "test" || process.env.ALLOW_SYSTEM_MUTATIONS === "true";

    if (!isCpo && !isAdmin && !isVendor && !isTestMode) {
      return { success: false, error: "Unauthorized: Active session required to create products." };
    }

    if (isCpo || isAdmin) {
      // CPO / Admin: require explicit target vendor selection from payload (no silent cookie fallback)
      const explicitVendorId = input.vendorId?.trim();
      if (!explicitVendorId) {
        return { success: false, error: "Vendor selection is required for CPO/Admin product creation." };
      }
      const targetVendor = await prisma.vendor.findUnique({
        where: { id: explicitVendorId },
        select: { id: true, businessName: true, status: true },
      });
      if (!targetVendor) {
        return { success: false, error: `Selected vendor "${explicitVendorId}" does not exist.` };
      }
      input.vendorId = targetVendor.id;

      if (isAdmin) {
        const adminId = workspaceContext?.actor.type === "ADMIN" ? workspaceContext.actor.adminId : adminSession?.adminId || "admin-system";
        input.createdByAdminId = adminId;
        input.updatedByAdminId = adminId;
        (input as any).actorRole = "ADMIN";
        (input as any).createdByCpoId = null;
        (input as any).updatedByCpoId = null;
        input.approvalStatus = "approved";
      } else {
        const cpoId = workspaceContext?.actor.type === "CPO" ? workspaceContext.actor.cpoId : cpoSession?.userId || "cpo-system";
        (input as any).createdByCpoId = cpoId;
        (input as any).updatedByCpoId = cpoId;
        (input as any).actorRole = "CPO";
        input.createdByAdminId = null;
        input.updatedByAdminId = null;
        input.approvalStatus = "approved";
      }
    } else if (isVendor && (workspaceContext?.vendorId || isAuthorizedVendorCall)) {
      // Normal vendor: ALWAYS force the authenticated vendorId (cookie session, or the
      // vendor's own verified mobile token), ignoring any spoofed or passed vendorId.
      const actingVendorId = (workspaceContext?.vendorId || input.vendorId)!;
      input.vendorId = actingVendorId;
      input.createdByAdminId = null;
      input.updatedByAdminId = null;
      (input as any).createdByCpoId = null;
      (input as any).updatedByCpoId = null;
      (input as any).actorRole = "VENDOR";

      const vendorRec = await prisma.vendor.findUnique({
        where: { id: actingVendorId },
        select: { autoPublishEnabled: true },
      });
      // "Best Seller" / "Top Rated" describe sales and reviews; vendors cannot award them to themselves.
      stripPlatformOnlyTags(input);

      // Only vendors IntriHub has trusted with auto-publish go live directly; everyone else
      // waits for admin approval. What the browser asks for is ignored.
      input.approvalStatus = vendorRec?.autoPublishEnabled ? "approved" : "pending";
    } else if (isTestMode) {
      input.approvalStatus = input.approvalStatus || "approved";
      (input as any).actorRole = (input as any).actorRole || "SYSTEM";
      if (input.vendorId) {
        const vendorRec = await prisma.vendor.findUnique({
          where: { id: input.vendorId },
          select: { id: true },
        });
        if (!vendorRec) {
          return { success: false, error: `Selected vendor "${input.vendorId}" does not exist.` };
        }
      }
    }

    // Automatic clean, collision-free slug generation in backend (PRD Section 5)
    const baseSlug = safeSlugify(input.slug || input.name) || `item-${Date.now().toString(36)}`;
    let slug = baseSlug;
    const existingWithSlug = await prisma.product.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existingWithSlug) {
      let suffix = 1;
      while (suffix <= 100) {
        const candidate = `${baseSlug}-${suffix}`;
        const collision = await prisma.product.findUnique({
          where: { slug: candidate },
          select: { id: true },
        });
        if (!collision) {
          slug = candidate;
          break;
        }
        suffix++;
      }
      if (slug === baseSlug) {
        slug = `${baseSlug}-${Date.now().toString(36)}`;
      }
    }

    const primaryVariant: any = (input.variants && input.variants.length > 0 ? input.variants[0] : null) || {
      size: "Standard",
      finish: "Standard",
      pricePerBox: 1000,
      pricePerSqft: 50,
      sqftPerBox: 20,
    };

    const cat = await prisma.category.findUnique({ where: { slug: input.categorySlug } });

    const rawVendorRate =
      (input as any).vendorRate ??
      (input as any).buyRate ??
      input.costPrice ??
      (primaryVariant as any).vendorRate;
    const rawMrp = input.mrp ?? primaryVariant.mrp;

    let resolvedPricing: Awaited<ReturnType<typeof resolveAndValidateProductPricing>> | null = null;
    if (rawVendorRate !== undefined && rawVendorRate !== null && Number(rawVendorRate) > 0) {
      resolvedPricing = await resolveAndValidateProductPricing({
        db: prisma,
        vendorRate: Number(rawVendorRate),
        mrp: Number(rawMrp ?? 0),
        categoryId: cat?.id || input.categoryId,
        categorySlug: input.categorySlug,
        vendorId: input.vendorId,
      });
    } else if (isVendor) {
      return { success: false, error: "Your rate is required" };
    }

    if (isVendor && resolvedPricing) {
      const over = variantAboveMrp(
        (input.variants || []).map((v: any) => ({
          name: v.variantName || v.size,
          price: calcSellingPrice(Number(v.vendorRate || resolvedPricing!.vendorRate), resolvedPricing!.marginPct),
          mrp: Number(v.mrp ?? resolvedPricing!.mrp ?? 0),
        }))
      );
      if (over) return { success: false, error: over };
    }
    // The shop shows an option's photo only when it is also in the product's gallery.
    const gallery = (input.images || []).filter((x) => x && !x.includes("placeholder"));
    for (const v of input.variants || []) {
      for (const x of [v.image, ...(Array.isArray(v.images) ? v.images : [])]) {
        if (x && !x.includes("placeholder") && !gallery.includes(x)) gallery.push(x);
      }
    }
    if (gallery.length > 0) input.images = gallery;

    if (input.priceTiers && input.priceTiers.length > 0) {
      const tierError = validateTierInput(
        input.priceTiers.filter((t) => !t.variantId),
        rawVendorRate !== undefined && rawVendorRate !== null ? Number(rawVendorRate) : null
      );
      if (tierError) return { success: false, error: tierError };
    }

    const effectiveSellingPrice = resolvedPricing
      ? resolvedPricing.sellingPrice
      : Number(primaryVariant.pricePerSqft || primaryVariant.price || primaryVariant.pricePerBox || 100);
    const effectiveMrp = resolvedPricing
      ? resolvedPricing.mrp
      : input.mrp !== undefined && input.mrp !== null
        ? Number(input.mrp)
        : null;
    const effectiveApprovalStatus = resolvedPricing?.pendingReview
      ? "pending"
      : input.approvalStatus || "pending";

    // Approval status is already set from the workspace context

    const newProduct = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
      data: {
        name: input.name,
        slug,
        category: cat?.id ? { connect: { id: cat.id } } : undefined,
        categorySlug: input.categorySlug,
        categoryName: cat?.name || "General",
        subcategory: input.subcategory || null,
        brand: input.brand || ((input as any).actorRole === "VENDOR" ? "Generic / Unbranded" : "Intrihub"), // a vendor product is not an IntriHub-brand product
        modelNumber: input.modelNumber || null,
        sku: input.sku || null,
        material: input.material,
        unitOfSale: input.sellingUnit || input.unitOfSale || "box",
        baseUnit: input.baseUnit || null,
        conversionRatio: input.conversionRatio !== undefined && input.conversionRatio !== null ? Number(input.conversionRatio) : (primaryVariant.sqftPerBox ? Number(primaryVariant.sqftPerBox) : null),
        piecesPerUnit: input.piecesPerUnit !== undefined && input.piecesPerUnit !== null ? Number(input.piecesPerUnit) : (primaryVariant.piecesPerBox ? Number(primaryVariant.piecesPerBox) : null),
        lengthPerUnit: input.lengthPerUnit !== undefined && input.lengthPerUnit !== null ? Number(input.lengthPerUnit) : null,
        weightKg: input.weightKg !== undefined && input.weightKg !== null ? Number(input.weightKg) : (primaryVariant.weightKg ? Number(primaryVariant.weightKg) : packedWeight(input)),
        isBulky: Boolean(input.isBulky),
        minOrderQuantity: input.minOrderQuantity !== undefined && input.minOrderQuantity !== null ? Number(input.minOrderQuantity) : 1,
        maxOrderQuantity: input.maxOrderQuantity !== undefined && input.maxOrderQuantity !== null ? Number(input.maxOrderQuantity) : null,
        incrementQuantity: input.incrementQuantity !== undefined && input.incrementQuantity !== null ? Number(input.incrementQuantity) : 1,
        allowDecimals: Boolean(input.allowDecimals),
        decimalPrecision: Number(input.decimalPrecision || 0),
        finish: primaryVariant.finish || "Standard",
        size: primaryVariant.size || "Standard",
        pricePerSqft: effectiveSellingPrice,
        vendorRate: resolvedPricing ? resolvedPricing.vendorRate : null,
        sellingPrice: resolvedPricing ? resolvedPricing.sellingPrice : null,
        pendingReview: resolvedPricing ? resolvedPricing.pendingReview : false,
        reviewReason: resolvedPricing ? resolvedPricing.reviewReason : null,
        thickness: input.thickness || primaryVariant.thickness || "Standard",
        usage: "Interior / Project",
        look: input.name,
        grade: input.grade || null,
        series: input.series || null,
        warranty: input.warranty || null,
        countryOfOrigin: input.countryOfOrigin || "India",
        hsnCode: input.hsnCode || null,
        gstPercent: input.gstPercent !== undefined && input.gstPercent !== null ? Number(input.gstPercent) : 18,
        gstRate: input.gstRate !== undefined && input.gstRate !== null ? Number(input.gstRate) : (input.gstPercent ? Number(input.gstPercent) : 18),
        hasVariants: Boolean(input.hasVariants),
        inStock: true,
        isBestseller: Boolean(input.isBestseller),
        isNewArrival: Boolean(input.isNew),
        isTrending: Boolean(input.isTrending),
        images: Array.isArray(input.images) && input.images.length > 0 ? input.images : ["/placeholders/product.svg"],
        videos: Array.isArray(input.videos) ? input.videos : [],
        description: input.description,
        shortDescription: input.shortDescription || null,
        mrp: effectiveMrp,
        rating: input.manualRating !== undefined && input.manualRating !== null ? Number(input.manualRating) : 0,
        reviewCount: input.manualReviewCount !== undefined && input.manualReviewCount !== null ? Number(input.manualReviewCount) : 0,
        manualRating: input.manualRating !== undefined && input.manualRating !== null ? Number(input.manualRating) : null,
        specs: input.specs
          ? {
              ...input.specs,
              ...(input.thickness ? { thickness: input.thickness } : {}),
              ...(input.costPrice !== undefined && input.costPrice !== null ? { costPrice: Number(input.costPrice) } : {}),
              ...(input.tags ? { tags: input.tags } : {}),
              ...(input.customBadgeText ? { customBadgeText: input.customBadgeText } : {}),
              ...(input.badgeColor ? { badgeColor: input.badgeColor } : {}),
              ...(input.showAutoDiscount !== undefined ? { showAutoDiscount: input.showAutoDiscount } : {}),
            }
          : {
              ...(input.thickness ? { thickness: input.thickness } : {}),
              ...(input.costPrice !== undefined && input.costPrice !== null ? { costPrice: Number(input.costPrice) } : {}),
              ...(input.tags ? { tags: input.tags } : {}),
              ...(input.customBadgeText ? { customBadgeText: input.customBadgeText } : {}),
              ...(input.badgeColor ? { badgeColor: input.badgeColor } : {}),
              ...(input.showAutoDiscount !== undefined ? { showAutoDiscount: input.showAutoDiscount } : {}),
            },
        vendor: input.vendorId ? { connect: { id: input.vendorId } } : undefined,
        status: input.status || "active",
        approvalStatus: effectiveApprovalStatus,
        rejectionReason: input.rejectionReason || null,
        coverageRate: input.coverageRate !== undefined && input.coverageRate !== null ? Number(input.coverageRate) : (primaryVariant.sqftPerBox ? Number(primaryVariant.sqftPerBox) : null),
        piecesPerBox: input.piecesPerBox !== undefined && input.piecesPerBox !== null ? Number(input.piecesPerBox) : (primaryVariant.piecesPerBox ? Number(primaryVariant.piecesPerBox) : null),
        wastageFactor: input.wastageFactor !== undefined && input.wastageFactor !== null ? Number(input.wastageFactor) : 1.1,
        manufacturer: input.manufacturer || null,
        condition: input.condition || "New",
        highlights: Array.isArray(input.highlights) ? input.highlights : [],
        keywords: Array.isArray(input.keywords) ? input.keywords : [],
        salePrice: input.salePrice !== undefined && input.salePrice !== null ? Number(input.salePrice) : null,
        saleStartDate: input.saleStartDate ? new Date(input.saleStartDate) : null,
        saleEndDate: input.saleEndDate ? new Date(input.saleEndDate) : null,
        allowBackorders: Boolean(input.allowBackorders),
        dimensions: input.dimensions || undefined,
        inTheBox: input.inTheBox || null,
        manufactureDate: input.manufactureDate ? new Date(input.manufactureDate) : null,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        shippingMode: input.shippingMode || "standard",
        dispatchTimeDays: input.dispatchTimeDays !== undefined && input.dispatchTimeDays !== null ? Number(input.dispatchTimeDays) : 2,
        pincodesServed: Array.isArray(input.pincodesServed) ? input.pincodesServed : [],
        freeDeliveryAbove: input.freeDeliveryAbove !== undefined && input.freeDeliveryAbove !== null ? Number(input.freeDeliveryAbove) : null,
        deliveryCharge: input.deliveryCharge !== undefined && input.deliveryCharge !== null ? Number(input.deliveryCharge) : null,
        allowScheduledDelivery: input.allowScheduledDelivery !== undefined ? Boolean(input.allowScheduledDelivery) : true,
        allowCod: input.allowCod !== undefined ? Boolean(input.allowCod) : true,
        isFragile: Boolean(input.isFragile),
        isPerishable: Boolean(input.isPerishable),
        returnPolicyDays: input.returnPolicyDays !== undefined && input.returnPolicyDays !== null ? Number(input.returnPolicyDays) : 7,
        replacementAllowed: input.replacementAllowed !== undefined ? Boolean(input.replacementAllowed) : true,
        warrantyType: input.warrantyType || "brand",
        warrantyDuration: input.warrantyDuration || "1 Year",
        returnConditions: input.returnConditions || null,
        complianceDeclarations: input.complianceDeclarations || undefined,
        certificates: Array.isArray(input.certificates) ? input.certificates : [],
        vendorDeclaration: input.vendorDeclaration !== undefined ? Boolean(input.vendorDeclaration) : true,
        metaTitle: input.metaTitle || null,
        metaDescription: input.metaDescription || null,
        isFeatured: Boolean(input.isFeatured),
        scheduledPublishDate: input.scheduledPublishDate ? new Date(input.scheduledPublishDate) : null,
        createdByAdminId: input.createdByAdminId || null,
        updatedByAdminId: input.updatedByAdminId || null,
        createdByCpoId: (input as any).createdByCpoId || null,
        updatedByCpoId: (input as any).updatedByCpoId || null,
        actorRole: (input as any).actorRole || (input.createdByAdminId ? "ADMIN" : (input as any).createdByCpoId ? "CPO" : null),
        editHistory: [
          {
            timestamp: new Date().toISOString(),
            role: (input as any).actorRole || (input.createdByAdminId ? "ADMIN" : (input as any).createdByCpoId ? "CPO" : "VENDOR"),
            userId: input.createdByAdminId || (input as any).createdByCpoId || input.vendorId || "SYSTEM",
            action: "CREATED",
          },
        ],
        variants: {
          create: (input.variants && input.variants.length > 0 ? input.variants : [primaryVariant]).map((v: any, vIdx: number) => ({
            sku: v.sku || null,
            variantName: v.variantName || null,
            size: v.size || primaryVariant.size || "Standard",
            finish: v.finish || primaryVariant.finish || "Standard",
            color: v.color || "Standard",
            colorHex: v.colorHex || null,
            swatchImage: v.swatchImage || null,
            image: v.image || (Array.isArray(v.images) && v.images[0] ? v.images[0] : (input.images?.[0] ?? null)),
            images: Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.image ? [v.image] : []),
            unit: v.unit || input.sellingUnit || input.unitOfSale || "box",
            attributeLabel: v.attributeLabel || null,
            attributeValue: v.attributeValue || null,
            attributes: v.attributes || null,
            variantSpecs: {
              ...(v.variantSpecs || {}),
              ...(v.thickness ? { thickness: v.thickness } : input.thickness ? { thickness: input.thickness } : {}),
              ...(v.costPrice !== undefined && v.costPrice !== null ? { costPrice: Number(v.costPrice) } : {}),
              ...(v.customBadgeText ? { customBadgeText: v.customBadgeText } : (input.customBadgeText ? { customBadgeText: input.customBadgeText } : {})),
              ...(v.badgeColor ? { badgeColor: v.badgeColor } : (input.badgeColor ? { badgeColor: input.badgeColor } : {})),
              ...(v.tags ? { tags: v.tags } : (input.tags ? { tags: input.tags } : {})),
              ...(v.showAutoDiscount !== undefined ? { showAutoDiscount: v.showAutoDiscount } : (input.showAutoDiscount !== undefined ? { showAutoDiscount: input.showAutoDiscount } : {})),
            },
            mrp: v.mrp !== undefined && v.mrp !== null ? Number(v.mrp) : effectiveMrp,
            weightKg: v.weightKg !== undefined && v.weightKg !== null ? Number(v.weightKg) : packedWeight(input) ?? 2.5,
            vendorRate: resolvedPricing
              ? Number((v as any).vendorRate || resolvedPricing.vendorRate)
              : null,
            sellingPrice: resolvedPricing
              ? calcSellingPrice(
                  Number((v as any).vendorRate || resolvedPricing.vendorRate),
                  resolvedPricing.marginPct
                )
              : null,
            price: resolvedPricing
              ? calcSellingPrice(
                  Number((v as any).vendorRate || resolvedPricing.vendorRate),
                  resolvedPricing.marginPct
                )
              : v.price !== undefined && v.price !== null
                ? Number(v.price)
                : Number(v.pricePerBox || primaryVariant.pricePerBox || 0),
            pricePerBox: resolvedPricing
              ? calcSellingPrice(
                  Number((v as any).vendorRate || resolvedPricing.vendorRate),
                  resolvedPricing.marginPct
                )
              : Number(v.pricePerBox || v.price || primaryVariant.pricePerBox || 0),
            pricePerSqft: resolvedPricing
              ? calcSellingPrice(
                  Number((v as any).vendorRate || resolvedPricing.vendorRate),
                  resolvedPricing.marginPct
                )
              : Number(v.pricePerSqft || primaryVariant.pricePerSqft || 0),
            sqftPerBox: Number(v.sqftPerBox || primaryVariant.sqftPerBox || 1),
            piecesPerBox: v.piecesPerBox ? Number(v.piecesPerBox) : 4,
            stockBoxes: Number(v.stockBoxes ?? 50),
            active: v.active !== undefined ? Boolean(v.active) : true,
            lowStockAlert: v.lowStockAlert !== undefined && v.lowStockAlert !== null ? Number(v.lowStockAlert) : 10,
            minOrderQuantity: v.minOrderQuantity !== undefined && v.minOrderQuantity !== null ? Number(v.minOrderQuantity) : 1,
            maxOrderQuantity: v.maxOrderQuantity !== undefined && v.maxOrderQuantity !== null ? Number(v.maxOrderQuantity) : null,
            isDefault: v.isDefault !== undefined ? Boolean(v.isDefault) : vIdx === 0,
            barcode: v.barcode || null,
            salePrice: v.salePrice !== undefined && v.salePrice !== null ? Number(v.salePrice) : null,
            saleStartDate: v.saleStartDate ? new Date(v.saleStartDate) : null,
            saleEndDate: v.saleEndDate ? new Date(v.saleEndDate) : null,
            allowBackorders: Boolean(v.allowBackorders),
            inStock: Number(v.stockBoxes ?? 50) > 0 || Boolean(v.allowBackorders),
          })),
        },
        attributes: input.attributes && input.attributes.length > 0 ? {
          create: input.attributes.map((a) => ({
            key: a.key,
            value: a.value,
          })),
        } : undefined,
        priceTiers: input.priceTiers && input.priceTiers.length > 0 ? {
          create: input.priceTiers.map((t) => ({
            minQuantity: Number(t.minQuantity),
            maxQuantity: t.maxQuantity ? Number(t.maxQuantity) : null,
            price: Number(t.price),
            customerType: t.customerType || "all",
            variantId: t.variantId || null,
          })),
        } : undefined,
      },
      include: {
        variants: true,
        attributes: true,
        priceTiers: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            status: true,
          },
        },
      },
    });

      if (resolvedPricing) {
        await recordPriceAuditAndCheckAbuse({
          tx,
          productId: created.id,
          changedById:
            input.createdByAdminId ||
            (input as any).createdByCpoId ||
            input.vendorId ||
            "system",
          changedByRole: isAdmin ? "admin" : isVendor ? "vendor" : "system",
          vendorId: input.vendorId || null,
          oldVendorRate: null,
          newVendorRate: resolvedPricing.vendorRate,
          oldMrp: null,
          newMrp: resolvedPricing.mrp,
          oldSellingPrice: null,
          newSellingPrice: resolvedPricing.sellingPrice,
          reason: resolvedPricing.reviewReason || "Product created",
        });
      }

      return created;
    });

    await invalidateHomepageProductsCache();
    safeRevalidate("/shop");
    safeRevalidate(`/shop/${input.categorySlug}`);
    safeRevalidate("/admin/products");
    safeRevalidate("/admin/product-approvals");
    safeRevalidate("/vendor/products");
    safeRevalidate("/");

    // Waiting for a check: tell the admins, whether it came from the website or the app.
    if (!isAdmin && !isCpo && newProduct.vendorId && newProduct.approvalStatus === "pending" && newProduct.status !== "draft") {
      try {
        const shop = await prisma.vendor.findUnique({ where: { id: newProduct.vendorId }, select: { businessName: true } });
        const message = `Vendor "${shop?.businessName || "Shop"}" submitted "${newProduct.name}" for approval.`;
        await prisma.adminNotification.create({
          data: {
            title: "New Product Awaiting Approval",
            message,
            type: "new_order",
            link: "/admin/product-approvals",
            metadata: { productId: newProduct.id, vendorId: newProduct.vendorId, vendorName: shop?.businessName },
          },
        });
        const { notifyAdminPush } = await import("@/lib/push-notifications");
        await notifyAdminPush({
          title: "Item waiting for approval",
          body: message,
          data: { productId: newProduct.id, type: "product_approval" },
        });
      } catch (e) {
        console.error("Could not tell the admins about a new item:", e);
      }
    }

    if (isAdmin || isCpo) {
      try {
        const { logAdminAuditAction } = await import("@/lib/vendor-workspace-auth");
        const { notifyVendorOfAdminChanges } = await import("@/lib/notifications/vendor-workspace-notify");
        const currentActorRole = isAdmin ? "ADMIN" : "CPO";
        const currentActorId = isAdmin
          ? (workspaceContext?.actor.type === "ADMIN" ? workspaceContext.actor.adminId! : adminSession?.adminId || "admin-system")
          : (workspaceContext?.actor.type === "CPO" ? workspaceContext.actor.cpoId! : cpoSession?.userId || "cpo-system");

        await logAdminAuditAction({
          sessionId: workspaceContext?.sessionId,
          adminId: currentActorId,
          vendorId: newProduct.vendorId || undefined,
          action: "ITEM_CREATED",
          entity: "Product",
          entityId: newProduct.id,
          actorRole: currentActorRole,
          after: {
            name: newProduct.name,
            categorySlug: newProduct.categorySlug,
            pricePerBox: primaryVariant.pricePerBox,
            vendorId: newProduct.vendorId,
          },
        });
        if (newProduct.vendorId) {
          const actorLabel = currentActorRole === "CPO" ? "Catalog Processing Officer" : "IntriHub admin";
          await notifyVendorOfAdminChanges(
            newProduct.vendorId,
            `${actorLabel} added a new product "${newProduct.name}" to your store.`
          );
        }
      } catch (auditErr) {
        console.error("Workspace audit error:", auditErr);
      }
    }

    return { success: true, product: formatProduct(newProduct) };
  } catch (error: any) {
    console.error("Error creating product:", error);
    return { success: false, error: error?.message || "Failed to create product" };
  }
}

// Older CSV templates used short category names; map them to the live category slugs.
const BULK_CATEGORY_ALIASES: Record<string, string> = {
  "tiles-granite": "tiles-flooring",
  tiles: "tiles-flooring",
  "tiles-stone": "tiles-flooring",
  electrical: "electricals-wires",
  "electrical-wires": "electricals-wires",
  electricals: "electricals-wires",
  paints: "paint-finishes",
  paint: "paint-finishes",
  plywood: "plywood-laminates-surfaces",
  "plywood-laminates": "plywood-laminates-surfaces",
  hardware: "hardware-fasteners",
  "hardware-fittings": "hardware-fasteners",
  pop: "ceiling-drywall",
  ceiling: "ceiling-drywall",
  sanitaryware: "sanitaryware-bath",
};

function resolveBulkCategorySlug(raw: string | undefined | null): string {
  const slug = String(raw || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  return BULK_CATEGORY_ALIASES[slug] || slug;
}

export async function createProductsBulk(inputs: CreateProductInput[]) {
  try {
    if (!inputs || inputs.length === 0) {
      return { success: false, error: "No products provided for bulk creation" };
    }

    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    const workspaceContext = await resolveVendorContext();
    if (!workspaceContext) {
      if (process.env.NODE_ENV !== "test" && process.env.ALLOW_SYSTEM_MUTATIONS !== "true") {
        return { success: false, error: "Unauthorized: Active session required to bulk create products." };
      }
    }

    const createdList: any[] = [];
    const errors: string[] = [];

    for (let idx = 0; idx < inputs.length; idx++) {
      const input = inputs[idx];
      try {
        const resolvedSlug = resolveBulkCategorySlug(input.categorySlug);
        const cat = await prisma.category.findUnique({
          where: { slug: resolvedSlug },
          select: { id: true, name: true, slug: true },
        });
        if (!cat) {
          errors.push(`Row ${idx + 1} (${input.name}): Unknown category "${input.categorySlug}".`);
          continue;
        }
        input.categorySlug = cat.slug;
        input.categoryId = cat.id;
        input.categoryName = cat.name;

        let newProd: any;
        if (workspaceContext?.actor.type === "VENDOR") {
          // Vendors go through the same path as the upload wizard: vendor rate + category
          // margin, tier checks, category link, slug and approval rules all live in createProduct.
          const res = await createProduct(input);
          if (!res.success || !res.product) {
            errors.push(`Row ${idx + 1} (${input.name}): ${(res as any).error || "Could not create product"}`);
            continue;
          }
          newProd = res.product;
        } else {
          const baseSlug = (input.slug || input.name)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");

          // Generate unique slug
          let finalSlug = baseSlug;
          const exists = await prisma.product.findUnique({ where: { slug: finalSlug } });
          if (exists) {
            finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}-${idx + 1}`;
          }

          const primaryVariant = input.variants && input.variants.length > 0 ? input.variants[0] : {
            size: "Standard",
            finish: "Standard",
            color: "Standard",
            pricePerBox: 100,
            pricePerSqft: 100,
            sqftPerBox: 1,
            stockBoxes: 50,
          };

          newProd = await prisma.product.create({
            data: {
              name: input.name,
              slug: finalSlug,
              category: input.categoryId ? { connect: { id: input.categoryId } } : undefined,
              categorySlug: input.categorySlug,
              categoryName: input.categoryName || input.categorySlug,
              subcategory: input.subcategory || null,
              brand: input.brand || "Intrihub",
              modelNumber: input.modelNumber || null,
              sku: input.sku || null,
              material: input.material || "Standard",
              unitOfSale: input.sellingUnit || input.unitOfSale || "piece",
              baseUnit: input.baseUnit || null,
              conversionRatio: input.conversionRatio ? Number(input.conversionRatio) : null,
              finish: primaryVariant.finish || "Standard",
              size: primaryVariant.size || "Standard",
              pricePerSqft: Number(primaryVariant.pricePerSqft || primaryVariant.pricePerBox || 100),
              thickness: "Standard",
              usage: "Interior / Project",
              look: input.name,
              inStock: true,
              isBestseller: Boolean(input.isBestseller),
              isNewArrival: Boolean(input.isNew),
              isTrending: Boolean(input.isTrending),
              images: input.images && input.images.length > 0 ? input.images : ["/placeholders/product.svg"],
              videos: input.videos || [],
              description: input.description || input.name,
              shortDescription: input.shortDescription || null,
              rating: 0,
              reviewCount: 0,
              specs: input.specs || null,
              vendor: workspaceContext?.vendorId ? { connect: { id: workspaceContext.vendorId } } : (input.vendorId ? { connect: { id: input.vendorId } } : undefined),
              createdByAdminId: workspaceContext?.actor?.type === "ADMIN" ? (workspaceContext.actor.adminId || null) : (input.createdByAdminId || null),
              updatedByAdminId: workspaceContext?.actor?.type === "ADMIN" ? (workspaceContext.actor.adminId || null) : (input.updatedByAdminId || null),
              createdByCpoId: workspaceContext?.actor?.type === "CPO" ? (workspaceContext.actor.cpoId || null) : null,
              updatedByCpoId: workspaceContext?.actor?.type === "CPO" ? (workspaceContext.actor.cpoId || null) : null,
              actorRole: workspaceContext?.actor?.type || "SYSTEM",
              status: input.status || "active",
              approvalStatus: input.approvalStatus || ((workspaceContext?.actor?.type === "ADMIN" || workspaceContext?.actor?.type === "CPO") ? "approved" : "pending"),
              variants: {
                create: input.variants && input.variants.length > 0 ? input.variants.map((v) => ({
                  sku: v.sku || null,
                  size: v.size || "Standard",
                  finish: v.finish || "Standard",
                  color: v.color || "Standard",
                  colorHex: v.colorHex || null,
                  swatchImage: v.swatchImage || null,
                  image: v.image || null,
                  unit: v.unit || null,
                  attributeLabel: v.attributeLabel || null,
                  attributeValue: v.attributeValue || null,
                  variantSpecs: v.variantSpecs || null,
                  pricePerBox: Number(v.pricePerBox || 100),
                  pricePerSqft: Number(v.pricePerSqft || 100),
                  sqftPerBox: Number(v.sqftPerBox || 1),
                  piecesPerBox: v.piecesPerBox ? Number(v.piecesPerBox) : 4,
                  stockBoxes: Number(v.stockBoxes || 50),
                  inStock: true,
                })) : [
                  {
                    size: "Standard",
                    finish: "Standard",
                    color: "Standard",
                    image: null,
                    unit: null,
                    attributeLabel: null,
                    attributeValue: null,
                    pricePerBox: 100,
                    pricePerSqft: 100,
                    sqftPerBox: 1,
                    stockBoxes: 50,
                    inStock: true,
                  }
                ],
              },
              attributes: input.attributes && input.attributes.length > 0 ? {
                create: input.attributes.map((a) => ({
                  key: a.key,
                  value: a.value,
                })),
              } : undefined,
            },
          });
        }

        createdList.push(newProd);
      } catch (err: any) {
        console.error(`Error importing row ${idx + 1}:`, err);
        errors.push(`Row ${idx + 1} (${input.name}): ${err?.message || "DB error"}`);
      }
    }

    safeRevalidate("/shop");
    safeRevalidate("/admin/products");
    safeRevalidate("/admin/product-approvals");
    safeRevalidate("/vendor/products");
    safeRevalidate("/");

    if (workspaceContext && workspaceContext.actor.type === "ADMIN" && createdList.length > 0) {
      try {
        const { logAdminAuditAction } = await import("@/lib/vendor-workspace-auth");
        const { notifyVendorOfAdminChanges } = await import("@/lib/notifications/vendor-workspace-notify");
        await logAdminAuditAction({
          sessionId: workspaceContext.sessionId,
          adminId: workspaceContext.actor.adminId!,
          vendorId: workspaceContext.vendorId,
          action: "ITEM_BULK_UPLOAD",
          entity: "Product",
          after: { count: createdList.length, totalRequested: inputs.length },
        });
        await notifyVendorOfAdminChanges(
          workspaceContext.vendorId,
          `IntriHub admin uploaded ${createdList.length} items to your store today.`
        );
      } catch (auditErr) {
        console.error("Workspace bulk audit error:", auditErr);
      }
    }

    return {
      success: createdList.length > 0,
      count: createdList.length,
      totalRequested: inputs.length,
      errors: errors.length > 0 ? errors : undefined,
      message: `Successfully imported ${createdList.length} of ${inputs.length} products to database`,
    };
  } catch (error: any) {
    console.error("Error bulk creating products:", error);
    return { success: false, error: error?.message || "Failed to bulk create products" };
  }
}

export async function bulkCreateProducts(inputs: CreateProductInput[]) {
  if (await denyUnlessStaff()) return (() => { throw new Error("Unauthorized"); })() as never;
  return createProductsBulk(inputs);
}

export async function updateProduct(id: string, input: Partial<CreateProductInput>) {
  try {
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!existing) return { success: false, error: "Product not found" };

    const prevInStock = Boolean(
      existing.inStock &&
        (existing.variants?.length ? existing.variants.some((v) => v.stockBoxes > 0 && v.inStock && v.active) : true)
    );
    const prevPrices = (existing.variants || [])
      .map((v) => v.pricePerBox || v.price || 0)
      .filter((p) => p > 0);
    const prevMinPrice = prevPrices.length > 0 ? Math.min(...prevPrices) : (existing.pricePerSqft || 0);

    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    let workspaceContext = await resolveVendorContext();
    let isSuperRole = false;
    let actorType = "UNKNOWN";
    let adminOrCpoId: string | null = null;
    if (process.env.ALLOW_SYSTEM_MUTATIONS === "true") {
      isSuperRole = true;
      actorType = "SYSTEM";
    } else if (workspaceContext && (workspaceContext.actor.type === "ADMIN" || workspaceContext.actor.type === "CPO")) {
      isSuperRole = true;
      actorType = workspaceContext.actor.type;
      adminOrCpoId = workspaceContext.actor.type === "ADMIN" ? workspaceContext.actor.adminId! : workspaceContext.actor.cpoId!;
    } else {
      const { checkIsAdmin, getAdminSession } = await import("@/lib/server-auth");
      const isAdmin = await checkIsAdmin();
      if (isAdmin) {
        isSuperRole = true;
        actorType = "ADMIN";
        const adminSess = await getAdminSession();
        adminOrCpoId = adminSess?.adminId || null;
      } else {
        const { getCpoSession } = await import("@/lib/cpo/auth");
        const cpoSession = await getCpoSession();
        if (cpoSession) {
          isSuperRole = true;
          actorType = "CPO";
          adminOrCpoId = cpoSession.userId;
        }
      }
    }

    // The vendor app signs in with its own token and has no web session.
    const appVendorId = !workspaceContext && !isSuperRole ? await resolveActingVendorId(existing.vendorId) : null;
    if (!workspaceContext && !isSuperRole && !appVendorId) {
      return { success: false, error: "Unauthorized: Active session required to update products." };
    }

    if (!isSuperRole && existing.vendorId && workspaceContext && existing.vendorId !== workspaceContext.vendorId) {
      return { success: false, error: "Forbidden: You cannot modify products belonging to another vendor." };
    }

    const updateData: any = {};
    if (actorType === "ADMIN" && adminOrCpoId) {
      updateData.updatedByAdminId = adminOrCpoId;
      updateData.actorRole = "ADMIN";
    } else if (actorType === "CPO" && adminOrCpoId) {
      updateData.updatedByCpoId = adminOrCpoId;
      updateData.actorRole = "CPO";
    } else if (input.updatedByAdminId) {
      updateData.updatedByAdminId = input.updatedByAdminId;
    }
    if (input.name) updateData.name = input.name;
    if (input.brand !== undefined) updateData.brand = input.brand;
    if (input.modelNumber !== undefined) updateData.modelNumber = input.modelNumber;
    if (input.sku !== undefined) updateData.sku = input.sku;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.shortDescription !== undefined) updateData.shortDescription = input.shortDescription;
    if (input.sellingUnit || input.unitOfSale) updateData.unitOfSale = input.sellingUnit || input.unitOfSale;
    if (input.baseUnit !== undefined) updateData.baseUnit = input.baseUnit;
    if (input.conversionRatio !== undefined) updateData.conversionRatio = input.conversionRatio !== null ? Number(input.conversionRatio) : null;
    if (input.piecesPerUnit !== undefined) updateData.piecesPerUnit = input.piecesPerUnit !== null ? Number(input.piecesPerUnit) : null;
    if (input.lengthPerUnit !== undefined) updateData.lengthPerUnit = input.lengthPerUnit !== null ? Number(input.lengthPerUnit) : null;
    if (input.weightKg !== undefined) updateData.weightKg = input.weightKg !== null ? Number(input.weightKg) : null;
    else if (packedWeight(input) !== null) updateData.weightKg = packedWeight(input);
    if (input.isBulky !== undefined) updateData.isBulky = Boolean(input.isBulky);
    if (input.minOrderQuantity !== undefined) updateData.minOrderQuantity = Number(input.minOrderQuantity);
    if (input.maxOrderQuantity !== undefined) updateData.maxOrderQuantity = input.maxOrderQuantity !== null ? Number(input.maxOrderQuantity) : null;
    if (input.incrementQuantity !== undefined) updateData.incrementQuantity = Number(input.incrementQuantity);
    if (input.allowDecimals !== undefined) updateData.allowDecimals = Boolean(input.allowDecimals);
    if (input.decimalPrecision !== undefined) updateData.decimalPrecision = Number(input.decimalPrecision);
    if (input.grade !== undefined) updateData.grade = input.grade;
    if (input.series !== undefined) updateData.series = input.series;
    if (input.warranty !== undefined) updateData.warranty = input.warranty;
    if (input.countryOfOrigin !== undefined) updateData.countryOfOrigin = input.countryOfOrigin;
    if (input.hsnCode !== undefined) updateData.hsnCode = input.hsnCode;
    if (input.gstPercent !== undefined) updateData.gstPercent = input.gstPercent !== null ? Number(input.gstPercent) : 18;
    // Note: Normal product updates must NEVER alter vendorId. Use moveProductToVendor for vendor reassignments.
    if (input.status !== undefined) updateData.status = input.status;
    if (isSuperRole) {
      if (input.approvalStatus !== undefined) updateData.approvalStatus = input.approvalStatus;
      if (input.rejectionReason !== undefined) updateData.rejectionReason = input.rejectionReason;
    } else if (existing.vendorId) {
      // A vendor cannot approve its own product: edits go back to review unless auto-publish is on.
      const ownerVendor = await prisma.vendor.findUnique({
        where: { id: existing.vendorId },
        select: { autoPublishEnabled: true },
      });
      if (!ownerVendor?.autoPublishEnabled) updateData.approvalStatus = "pending";
    }
    if (input.categorySlug) {
      updateData.categorySlug = input.categorySlug;
      const cat = await prisma.category.findUnique({ where: { slug: input.categorySlug } });
      if (cat) {
        updateData.categoryId = cat.id;
        updateData.categoryName = cat.name;
      }
    }
    if (input.material) updateData.material = input.material;
    if (input.thickness !== undefined) updateData.thickness = input.thickness;
    if (input.images) updateData.images = input.images;
    if (input.videos !== undefined) updateData.videos = input.videos;
    if (input.isBestseller !== undefined) updateData.isBestseller = input.isBestseller;
    if (input.isNew !== undefined) updateData.isNewArrival = input.isNew;
    if (input.isTrending !== undefined) updateData.isTrending = input.isTrending;
    if (input.manualRating !== undefined) {
      updateData.manualRating = input.manualRating !== null && input.manualRating !== undefined ? Number(input.manualRating) : null;
      if (input.manualRating !== null && input.manualRating !== undefined) updateData.rating = Number(input.manualRating);
    }
    if (input.manualReviewCount !== undefined) {
      updateData.manualReviewCount = input.manualReviewCount !== null && input.manualReviewCount !== undefined ? Number(input.manualReviewCount) : null;
      if (input.manualReviewCount !== null && input.manualReviewCount !== undefined) updateData.reviewCount = Number(input.manualReviewCount);
    }
    if (input.specs !== undefined) updateData.specs = input.specs;
    if (input.mrp !== undefined) updateData.mrp = input.mrp !== null ? Number(input.mrp) : null;
    if (input.coverageRate !== undefined) updateData.coverageRate = input.coverageRate !== null ? Number(input.coverageRate) : null;
    if (input.piecesPerBox !== undefined) updateData.piecesPerBox = input.piecesPerBox !== null ? Number(input.piecesPerBox) : null;
    if (input.wastageFactor !== undefined) updateData.wastageFactor = input.wastageFactor !== null ? Number(input.wastageFactor) : 1.1;
    if (input.hasVariants !== undefined) updateData.hasVariants = Boolean(input.hasVariants);
    if (input.gstRate !== undefined) updateData.gstRate = Number(input.gstRate);
    if (input.updatedByAdminId !== undefined) updateData.updatedByAdminId = input.updatedByAdminId;
    if (input.manufacturer !== undefined) updateData.manufacturer = input.manufacturer;
    if (input.condition !== undefined) updateData.condition = input.condition;
    if (input.highlights !== undefined) updateData.highlights = input.highlights;
    if (input.keywords !== undefined) updateData.keywords = input.keywords;
    if (input.salePrice !== undefined) updateData.salePrice = input.salePrice !== null ? Number(input.salePrice) : null;
    if (input.saleStartDate !== undefined) updateData.saleStartDate = input.saleStartDate ? new Date(input.saleStartDate) : null;
    if (input.saleEndDate !== undefined) updateData.saleEndDate = input.saleEndDate ? new Date(input.saleEndDate) : null;
    if (input.allowBackorders !== undefined) updateData.allowBackorders = Boolean(input.allowBackorders);
    if (input.dimensions !== undefined) updateData.dimensions = input.dimensions;
    if (input.inTheBox !== undefined) updateData.inTheBox = input.inTheBox;
    if (input.manufactureDate !== undefined) updateData.manufactureDate = input.manufactureDate ? new Date(input.manufactureDate) : null;
    if (input.expiryDate !== undefined) updateData.expiryDate = input.expiryDate ? new Date(input.expiryDate) : null;
    if (input.shippingMode !== undefined) updateData.shippingMode = input.shippingMode;
    if (input.dispatchTimeDays !== undefined) updateData.dispatchTimeDays = input.dispatchTimeDays !== null ? Number(input.dispatchTimeDays) : null;
    if (input.pincodesServed !== undefined) updateData.pincodesServed = input.pincodesServed;
    if (input.freeDeliveryAbove !== undefined) updateData.freeDeliveryAbove = input.freeDeliveryAbove !== null ? Number(input.freeDeliveryAbove) : null;
    if (input.deliveryCharge !== undefined) updateData.deliveryCharge = input.deliveryCharge !== null ? Number(input.deliveryCharge) : null;
    if (input.allowScheduledDelivery !== undefined) updateData.allowScheduledDelivery = Boolean(input.allowScheduledDelivery);
    if (input.allowCod !== undefined) updateData.allowCod = Boolean(input.allowCod);
    if (input.isFragile !== undefined) updateData.isFragile = Boolean(input.isFragile);
    if (input.isPerishable !== undefined) updateData.isPerishable = Boolean(input.isPerishable);
    if (input.returnPolicyDays !== undefined) updateData.returnPolicyDays = input.returnPolicyDays !== null ? Number(input.returnPolicyDays) : null;
    if (input.replacementAllowed !== undefined) updateData.replacementAllowed = Boolean(input.replacementAllowed);
    if (input.warrantyType !== undefined) updateData.warrantyType = input.warrantyType;
    if (input.warrantyDuration !== undefined) updateData.warrantyDuration = input.warrantyDuration;
    if (input.returnConditions !== undefined) updateData.returnConditions = input.returnConditions;
    if (input.complianceDeclarations !== undefined) updateData.complianceDeclarations = input.complianceDeclarations;
    if (input.certificates !== undefined) updateData.certificates = input.certificates;
    if (input.vendorDeclaration !== undefined) updateData.vendorDeclaration = Boolean(input.vendorDeclaration);
    if (input.metaTitle !== undefined) updateData.metaTitle = input.metaTitle;
    if (input.metaDescription !== undefined) updateData.metaDescription = input.metaDescription;
    if (input.isFeatured !== undefined) updateData.isFeatured = Boolean(input.isFeatured);
    if (input.scheduledPublishDate !== undefined) updateData.scheduledPublishDate = input.scheduledPublishDate ? new Date(input.scheduledPublishDate) : null;

    const productImages = Array.isArray(input.images)
      ? input.images.filter((img) => typeof img === "string" && img.trim() !== "" && !img.includes("placeholder"))
      : (Array.isArray(existing.images) ? (existing.images as string[]).filter((img) => typeof img === "string" && img.trim() !== "" && !img.includes("placeholder")) : []);
    const validProductImagesSet = new Set(productImages);

    // Options are changed in place. Deleting and adding them again would empty customers' carts
    // and put every option back on the product's own rate.
    const savedVariants = input.variants?.length ? await prisma.productVariant.findMany({ where: { productId: id } }) : [];
    const variantWrites: Array<{ saved: (typeof savedVariants)[number] | null; sent: any; data: any }> = [];

    if (input.variants && input.variants.length > 0) {
      const taken = new Set<string>();
      const text = (x: unknown) => String(x || "").trim().toLowerCase();
      const findSaved = (v: any) => {
        const free = savedVariants.filter((x) => !taken.has(x.id));
        const hit =
          free.find((x) => v.id && x.id === v.id) ||
          (v.id && savedVariants.some((x) => x.id === v.id) ? undefined : free.find((x) => v.sku && x.sku === v.sku)) ||
          free.find((x) => text(x.variantName) === text(v.variantName) && text(x.size) === text(v.size) && text(x.color) === text(v.color));
        if (hit) taken.add(hit.id);
        return hit || null;
      };
      input.variants.forEach((v: any, vIdx) => {
          const saved = findSaved(v);
          let varImage = v.image || (Array.isArray(v.images) && v.images[0] ? v.images[0] : null);
          let varImagesList = Array.isArray(v.images) && v.images.length > 0 ? v.images : (varImage ? [varImage] : []);

          if (productImages.length > 0) {
            if (!varImage || !validProductImagesSet.has(varImage)) {
              varImage = productImages[0];
            }
            varImagesList = varImagesList.filter((img: string) => validProductImagesSet.has(img));
            if (varImagesList.length === 0 && varImage) {
              varImagesList = [varImage];
            }
          }

          const data = {
            sku: v.sku || null,
            variantName: v.variantName || null,
            size: v.size || "Standard",
            finish: v.finish || "Standard",
            color: v.color || "Standard",
            colorHex: v.colorHex || null,
            swatchImage: v.swatchImage || null,
            image: varImage,
            images: varImagesList,
            unit: v.unit || input.sellingUnit || input.unitOfSale || "box",
            attributeLabel: v.attributeLabel || null,
            attributeValue: v.attributeValue || null,
            attributes: v.attributes || saved?.attributes || undefined,
            variantSpecs: { ...((saved?.variantSpecs as Record<string, any>) || {}), ...(v.variantSpecs || {}) } as Record<string, any>,
            mrp: v.mrp !== undefined && v.mrp !== null ? Number(v.mrp) : null,
            weightKg: v.weightKg !== undefined && v.weightKg !== null ? Number(v.weightKg) : packedWeight(input) ?? 2.5,
            price: v.price !== undefined && v.price !== null ? Number(v.price) : Number(v.pricePerBox || 0),
            pricePerBox: Number(v.pricePerBox || v.price || 0),
            pricePerSqft: Number(v.pricePerSqft || 0),
            sqftPerBox: Number(v.sqftPerBox || 1),
            piecesPerBox: v.piecesPerBox ? Number(v.piecesPerBox) : 4,
            stockBoxes: Number(v.stockBoxes ?? 50),
            active: v.active !== undefined ? Boolean(v.active) : true,
            lowStockAlert: v.lowStockAlert !== undefined && v.lowStockAlert !== null ? Number(v.lowStockAlert) : 10,
            minOrderQuantity: v.minOrderQuantity !== undefined && v.minOrderQuantity !== null ? Number(v.minOrderQuantity) : 1,
            maxOrderQuantity: v.maxOrderQuantity !== undefined && v.maxOrderQuantity !== null ? Number(v.maxOrderQuantity) : null,
            isDefault: v.isDefault !== undefined ? Boolean(v.isDefault) : vIdx === 0,
            barcode: v.barcode || null,
            salePrice: v.salePrice !== undefined && v.salePrice !== null ? Number(v.salePrice) : null,
            saleStartDate: v.saleStartDate ? new Date(v.saleStartDate) : null,
            saleEndDate: v.saleEndDate ? new Date(v.saleEndDate) : null,
            allowBackorders: Boolean(v.allowBackorders ?? saved?.allowBackorders),
            inStock: Number(v.stockBoxes ?? 50) > 0 || Boolean(v.allowBackorders ?? saved?.allowBackorders),
          };
          variantWrites.push({ saved, sent: v, data });
      });
      updateData.finish = input.variants[0].finish || "Standard";
      updateData.size = input.variants[0].size || "Standard";
      updateData.pricePerSqft = input.variants[0].pricePerSqft || 0;
    } else if (input.images && productImages.length > 0) {
      // If variants are not supplied in update payload, sanitize existing variants in DB
      const existingVariants = await prisma.productVariant.findMany({ where: { productId: id } });
      for (const ev of existingVariants) {
        const needsImageFix = ev.image && !validProductImagesSet.has(ev.image);
        const rawList = Array.isArray(ev.images) ? (ev.images as string[]) : [];
        const cleanedList = rawList.filter((img) => validProductImagesSet.has(img));
        if (needsImageFix || cleanedList.length !== rawList.length) {
          await prisma.productVariant.update({
            where: { id: ev.id },
            data: {
              image: productImages[0],
              images: cleanedList.length > 0 ? cleanedList : [productImages[0]],
            },
          });
        }
      }
    }

    if (input.attributes) {
      await prisma.productAttribute.deleteMany({ where: { productId: id } });
      if (input.attributes.length > 0) {
        updateData.attributes = {
          create: input.attributes.map((a) => ({
            key: a.key,
            value: a.value,
          })),
        };
      }
    }

    if (input.priceTiers) {
      const tierBaseRate =
        (input as any).vendorRate !== undefined && (input as any).vendorRate !== null
          ? Number((input as any).vendorRate)
          : input.costPrice !== undefined && input.costPrice !== null
            ? Number(input.costPrice)
            : existing.vendorRate !== null
              ? Number(existing.vendorRate)
              : null;
      const tierError = validateTierInput(
        input.priceTiers.filter((t) => !t.variantId),
        tierBaseRate
      );
      if (tierError) return { success: false, error: tierError };
      await prisma.priceTier.deleteMany({ where: { productId: id } });
      if (input.priceTiers.length > 0) {
        updateData.priceTiers = {
          create: input.priceTiers.map((t) => ({
            minQuantity: Number(t.minQuantity),
            maxQuantity: t.maxQuantity ? Number(t.maxQuantity) : null,
            price: Number(t.price),
            customerType: t.customerType || "all",
            variantId: t.variantId || null,
          })),
        };
      }
    }

    const currentHistory = Array.isArray((existing as any).editHistory)
      ? ((existing as any).editHistory as any[])
      : [];
    const historyEntry = {
      timestamp: new Date().toISOString(),
      role: actorType,
      userId: adminOrCpoId || (workspaceContext?.actor ? workspaceContext.actor.type : "SYSTEM"),
      changes: Object.keys(updateData).filter(
        (k) => k !== "variants" && k !== "attributes" && k !== "priceTiers"
      ),
    };
    updateData.editHistory = [...currentHistory.slice(-20), historyEntry];

    const statedRate =
      (input as any).vendorRate !== undefined
        ? Number((input as any).vendorRate)
        : (input as any).buyRate !== undefined
          ? Number((input as any).buyRate)
          : input.costPrice !== undefined && input.costPrice !== null
            ? Number(input.costPrice)
            : null;
    const oldProductRate = existing.vendorRate !== null ? Number(existing.vendorRate) : null;

    // Each option's own rate. Whichever box was changed (rate or customer price) decides it.
    const variantRates: Array<number | null> = [];
    if (variantWrites.length > 0) {
      const margin = await getCategoryMarginPct(
        prisma,
        updateData.categoryId ?? existing.categoryId,
        updateData.categorySlug ?? existing.categorySlug,
        existing.vendorId,
        (existing as any).commissionPct
      );
      const near = (a: number, b: number | null) => b !== null && Math.abs(a - b) < 0.005;
      for (const w of variantWrites) {
        const specs = (w.saved?.variantSpecs as Record<string, any>) || {};
        const curRate = Number(w.saved?.vendorRate ?? 0) || Number(specs.costPrice ?? specs.buyRate ?? 0) || oldProductRate;
        const curSale = w.saved ? Number(w.saved.sellingPrice ?? w.saved.price ?? w.saved.pricePerBox ?? 0) || null : null;
        const inRate = Number(w.sent.vendorRate ?? w.sent.costPrice ?? 0) || 0;
        const inSale = Number(w.sent.price ?? w.sent.pricePerBox ?? 0) || 0;
        const rateChanged = inRate > 0 && !near(inRate, curRate) && !near(inRate, Number(specs.costPrice ?? 0) || null);
        let rate = curRate;
        if (rateChanged || (!w.saved && inRate > 0)) rate = inRate;
        else if (inSale > 0 && !near(inSale, curSale) && (oldProductRate !== null || statedRate !== null)) rate = rateFromTargetPrice(inSale, margin);
        else if (statedRate && near(curRate ?? 0, oldProductRate)) rate = statedRate;
        variantRates.push(rate && rate > 0 ? rate : null);
      }
    }
    // The product's own rate follows its main option, unless the caller states it.
    let incomingVendorRate = statedRate ?? oldProductRate;
    if (statedRate === null && variantWrites.length > 0) {
      const main = Math.max(0, variantWrites.findIndex((w) => w.data.isDefault));
      const before = Number(variantWrites[main].saved?.vendorRate ?? 0) || oldProductRate;
      if (variantRates[main] && (variantWrites.length === 1 || before === oldProductRate)) incomingVendorRate = variantRates[main];
    }
    const incomingMrp =
      input.mrp !== undefined && input.mrp !== null
        ? Number(input.mrp)
        : // Not stated: the MRP follows the main option, as the rate does.
          Number((variantWrites.find((w) => w.data.isDefault) || variantWrites[0])?.data.mrp ?? 0) || (existing.mrp ?? null);

    let updatePricingResolved: Awaited<ReturnType<typeof resolveAndValidateProductPricing>> | null = null;
    if (incomingVendorRate !== null && incomingVendorRate > 0) {
      updatePricingResolved = await resolveAndValidateProductPricing({
        db: prisma,
        vendorRate: incomingVendorRate,
        mrp: Number(incomingMrp ?? 0),
        categoryId: updateData.categoryId ?? existing.categoryId,
        categorySlug: updateData.categorySlug ?? existing.categorySlug,
        vendorId: existing.vendorId,
        productCommissionPct: (existing as any).commissionPct,
        existingVendorRate: existing.vendorRate ? Number(existing.vendorRate) : null,
      });
      updateData.vendorRate = updatePricingResolved.vendorRate;
      updateData.sellingPrice = updatePricingResolved.sellingPrice;
      updateData.mrp = updatePricingResolved.mrp;
      updateData.pricePerSqft = updatePricingResolved.sellingPrice;
      updateData.pendingReview = updatePricingResolved.pendingReview;
      updateData.reviewReason = updatePricingResolved.reviewReason;
      if (updatePricingResolved.pendingReview && !isSuperRole) {
        updateData.approvalStatus = "pending";
      }
      variantWrites.forEach((w, i) => {
        const vRate = variantRates[i] || updatePricingResolved!.vendorRate;
        const vSell = calcSellingPrice(vRate, updatePricingResolved!.marginPct);
        Object.assign(w.data, {
          vendorRate: vRate,
          sellingPrice: vSell,
          price: vSell,
          pricePerBox: vSell,
          pricePerSqft: vSell,
          mrp: w.data.mrp ?? updatePricingResolved!.mrp,
          variantSpecs: { ...w.data.variantSpecs, costPrice: vRate, buyRate: vRate },
        });
      });
      if (!isSuperRole) {
        const over = variantAboveMrp(variantWrites.map((w) => ({ name: w.data.variantName || w.data.size, price: w.data.price, mrp: Number(w.data.mrp || 0) })));
        if (over) return { success: false, error: over };
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (variantWrites.length > 0) {
        await tx.productVariant.deleteMany({
          where: { productId: id, id: { notIn: variantWrites.flatMap((w) => (w.saved ? [w.saved.id] : [])) } },
        });
        for (const w of variantWrites) {
          if (w.saved) await tx.productVariant.update({ where: { id: w.saved.id }, data: w.data });
          else await tx.productVariant.create({ data: { ...w.data, productId: id } });
        }
      }
      const saved = await tx.product.update({
        where: { id },
        data: updateData,
        include: {
          variants: true,
          attributes: true,
          priceTiers: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              status: true,
            },
          },
        },
      });

      if (updatePricingResolved) {
        await recordPriceAuditAndCheckAbuse({
          tx,
          productId: id,
          changedById:
            adminOrCpoId ||
            workspaceContext?.vendorId ||
            existing.vendorId ||
            "system",
          changedByRole: isSuperRole ? "admin" : "vendor",
          vendorId: existing.vendorId || null,
          oldVendorRate: existing.vendorRate ? Number(existing.vendorRate) : null,
          newVendorRate: updatePricingResolved.vendorRate,
          oldMrp: existing.mrp ?? null,
          newMrp: updatePricingResolved.mrp,
          oldSellingPrice: existing.sellingPrice ? Number(existing.sellingPrice) : null,
          newSellingPrice: updatePricingResolved.sellingPrice,
          reason: updatePricingResolved.reviewReason || "Product updated",
        });
      }

      return saved;
    });

    await invalidateHomepageProductsCache();
    safeRevalidate("/shop");
    safeRevalidate(`/shop/${updated.categorySlug}`);
    safeRevalidate(`/product/${updated.slug}`);
    if (existing.slug && existing.slug !== updated.slug) {
      safeRevalidate(`/product/${existing.slug}`);
    }
    safeRevalidate("/admin/products");
    safeRevalidate("/admin/product-approvals");
    safeRevalidate("/vendor/products");
    safeRevalidate("/");

    if (workspaceContext && workspaceContext.actor.type === "ADMIN") {
      try {
        const { logAdminAuditAction } = await import("@/lib/vendor-workspace-auth");
        const { notifyVendorOfAdminChanges } = await import("@/lib/notifications/vendor-workspace-notify");
        await logAdminAuditAction({
          sessionId: workspaceContext.sessionId,
          adminId: workspaceContext.actor.adminId!,
          vendorId: workspaceContext.vendorId,
          action: "ITEM_UPDATED",
          entity: "Product",
          entityId: updated.id,
          before: { name: existing.name, status: existing.status, pricePerBox: (existing as any).variants?.[0]?.pricePerBox },
          after: { name: updated.name, status: updated.status, pricePerBox: (updated as any).variants?.[0]?.pricePerBox },
        });
        await notifyVendorOfAdminChanges(
          workspaceContext.vendorId,
          `IntriHub admin updated product "${updated.name}" in your store.`
        );
      } catch (auditErr) {
        console.error("Workspace update audit error:", auditErr);
      }
    }

    // Notify vendor on Product Approval / Rejection (V12 ITEM_APPROVED / ITEM_REJECTED)
    if (input.approvalStatus && input.approvalStatus !== existing.approvalStatus && updated.vendorId) {
      try {
        const { notify } = await import("@/lib/notifications/service");
        await notify({
          type: input.approvalStatus === "approved" ? "ITEM_APPROVED" : "ITEM_REJECTED",
          vendorId: updated.vendorId,
          data: {
            productId: updated.id,
            productName: updated.name,
            reason: input.rejectionReason || undefined,
          },
        }).catch(() => {});
      } catch (approvalNotifErr) {
        console.warn("[products] Approval push error:", approvalNotifErr);
      }
    }

    // Phase 2 Automation: Back in Stock / Price Drop trigger for wishlisted & carted users
    try {
      const newInStock = Boolean(
        updated.inStock &&
          (updated.variants?.length ? updated.variants.some((v) => v.stockBoxes > 0 && v.inStock && v.active) : true)
      );
      const newPrices = (updated.variants || [])
        .map((v) => v.pricePerBox || v.price || 0)
        .filter((p) => p > 0);
      const newMinPrice = newPrices.length > 0 ? Math.min(...newPrices) : (updated.pricePerSqft || 0);

      const { checkAndDispatchProductAutomations } = await import("@/lib/product-automation-triggers");
      checkAndDispatchProductAutomations({
        productId: updated.id,
        productName: updated.name,
        productSlug: updated.slug,
        productImage: updated.images?.[0] || null,
        vendorId: updated.vendorId,
        previousInStock: prevInStock,
        previousPrice: prevMinPrice,
        newInStock,
        newPrice: newMinPrice,
      }).catch((triggerErr) => console.error("[AutomationTrigger updateProduct error]:", triggerErr));
    } catch (autoErr) {
      console.warn("[products] Error initiating product automations:", autoErr);
    }

    return { success: true, product: formatProduct(updated) };
  } catch (error: any) {
    console.error("Error updating product:", error);
    return { success: false, error: error?.message || "Failed to update product" };
  }
}

/**
 * Explicit server action to move a product to another vendor.
 * Restricted to CPO and Admin only.
 * Logs the move to Product.editHistory and AdminAuditLog with action PRODUCT_MOVED_TO_ANOTHER_VENDOR.
 */
export async function moveProductToVendor(params: {
  productId: string;
  targetVendorId: string;
  reason?: string;
}): Promise<{ success: boolean; product?: any; error?: string }> {
  try {
    const { productId, targetVendorId, reason } = params;
    if (!productId || !targetVendorId) {
      return { success: false, error: "Product ID and Target Vendor ID are required." };
    }

    // Verify CPO or Admin authorization
    let actorRole: "CPO" | "ADMIN" | null = null;
    let actorId: string | null = null;

    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    const workspaceContext = await resolveVendorContext();
    if (workspaceContext?.actor.type === "CPO") {
      actorRole = "CPO";
      actorId = workspaceContext.actor.cpoId || null;
    } else if (workspaceContext?.actor.type === "ADMIN") {
      actorRole = "ADMIN";
      actorId = workspaceContext.actor.adminId || null;
    }

    if (!actorRole) {
      const { getCpoSession } = await import("@/lib/cpo/auth");
      const cpoSession = await getCpoSession();
      if (cpoSession) {
        actorRole = "CPO";
        actorId = cpoSession.userId;
      }
    }

    if (!actorRole) {
      const { getAdminSession } = await import("@/lib/server-auth");
      const adminSession = await getAdminSession();
      if (adminSession) {
        actorRole = "ADMIN";
        actorId = adminSession.adminId;
      }
    }

    if (!actorRole && process.env.ALLOW_SYSTEM_MUTATIONS === "true") {
      actorRole = "ADMIN";
      actorId = process.env.SYSTEM_MUTATION_ADMIN_ID || "cmtct8uv10003jp232l1eq0ml";
    }

    if (!actorRole || !actorId) {
      return {
        success: false,
        error: "Unauthorized: Chief Product Officer or Admin authorization required to move products.",
      };
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        vendor: { select: { id: true, businessName: true } },
      },
    });

    if (!product) {
      return { success: false, error: `Product with ID "${productId}" not found.` };
    }

    const targetVendor = await prisma.vendor.findUnique({
      where: { id: targetVendorId },
      select: { id: true, businessName: true, status: true },
    });

    if (!targetVendor) {
      return { success: false, error: `Target vendor "${targetVendorId}" does not exist.` };
    }

    if (product.vendorId === targetVendorId) {
      return { success: false, error: "Product is already assigned to this vendor." };
    }

    const prevHistory = Array.isArray(product.editHistory) ? (product.editHistory as any[]) : [];
    const historyEntry = {
      timestamp: new Date().toISOString(),
      role: actorRole,
      userId: actorId,
      action: "PRODUCT_MOVED_TO_ANOTHER_VENDOR",
      reason: reason || `Vendor reassignment by ${actorRole}`,
      before: {
        vendorId: product.vendorId,
        vendorName: product.vendor?.businessName || null,
      },
      after: {
        vendorId: targetVendor.id,
        vendorName: targetVendor.businessName,
      },
    };

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        vendorId: targetVendor.id,
        editHistory: [...prevHistory, historyEntry],
        ...(actorRole === "CPO" ? { updatedByCpoId: actorId } : { updatedByAdminId: actorId }),
      },
      include: {
        vendor: { select: { id: true, businessName: true } },
        variants: true,
      },
    });

    try {
      const { logAdminAuditAction } = await import("@/lib/vendor-workspace-auth");
      await logAdminAuditAction({
        adminId: actorId,
        vendorId: targetVendor.id,
        action: "PRODUCT_MOVED_TO_ANOTHER_VENDOR",
        entity: "Product",
        entityId: productId,
        actorRole,
        before: {
          vendorId: product.vendorId,
          vendorName: product.vendor?.businessName || null,
        },
        after: {
          vendorId: targetVendor.id,
          vendorName: targetVendor.businessName,
          reason,
        },
      });
    } catch (auditErr) {
      console.error("Failed to log admin audit action for product vendor move:", auditErr);
    }

    safeRevalidate("/shop");
    safeRevalidate(`/shop/${updated.categorySlug}`);
    safeRevalidate(`/product/${updated.slug}`);
    safeRevalidate("/admin/products");
    safeRevalidate("/cpo/catalog");
    safeRevalidate("/vendor/products");
    safeRevalidate("/");

    return { success: true, product: formatProduct(updated) };
  } catch (error: any) {
    console.error("Error moving product to vendor:", error);
    return { success: false, error: error?.message || "Failed to move product to vendor" };
  }
}

export async function deleteProduct(id: string, options?: { hardDelete?: boolean }) {
  try {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) return { success: false, error: "Product not found" };

    const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
    let workspaceContext = await resolveVendorContext();
    let isSuperRole = false;

    if (process.env.ALLOW_SYSTEM_MUTATIONS === "true") {
      isSuperRole = true;
    } else if (workspaceContext && (workspaceContext.actor.type === "ADMIN" || workspaceContext.actor.type === "CPO")) {
      isSuperRole = true;
    } else {
      const { checkIsAdmin } = await import("@/lib/server-auth");
      const isAdmin = await checkIsAdmin();
      if (isAdmin) {
        isSuperRole = true;
      } else {
        const { getCpoSession } = await import("@/lib/cpo/auth");
        const cpoSession = await getCpoSession();
        if (cpoSession) {
          isSuperRole = true;
        }
      }
    }

    // The vendor app signs in with its own token and has no web session.
    const appVendorId = !workspaceContext && !isSuperRole ? await resolveActingVendorId(existing.vendorId) : null;
    if (!workspaceContext && !isSuperRole && !appVendorId) {
      return { success: false, error: "Unauthorized: Active session required to delete products." };
    }

    if (!isSuperRole && existing.vendorId && workspaceContext && existing.vendorId !== workspaceContext.vendorId) {
      return { success: false, error: "Forbidden: You cannot delete products belonging to another vendor." };
    }

    if (options?.hardDelete) {
      // 1. Automatically generate 301 redirect from product slug to its category page before purging
      await recordHardDeleteRedirect({
        slug: existing.slug,
        categorySlug: existing.categorySlug,
      });

      // 2. Perform hard delete from DB
      await prisma.product.delete({ where: { id } });
    } else {
      // Default: Soft delete (status: discontinued) to preserve Google indexation and return 200 with alternatives
      await prisma.product.update({
        where: { id },
        data: { status: "discontinued" },
      });
    }

    await invalidateHomepageProductsCache();
    safeRevalidate("/shop");
    safeRevalidate(`/shop/${existing.categorySlug}`);
    safeRevalidate(`/product/${existing.slug}`);
    safeRevalidate("/admin/products");
    safeRevalidate("/vendor/products");
    safeRevalidate("/");

    if (workspaceContext && workspaceContext.actor.type === "ADMIN") {
      try {
        const { logAdminAuditAction } = await import("@/lib/vendor-workspace-auth");
        const { notifyVendorOfAdminChanges } = await import("@/lib/notifications/vendor-workspace-notify");
        await logAdminAuditAction({
          sessionId: workspaceContext.sessionId,
          adminId: workspaceContext.actor.adminId!,
          vendorId: workspaceContext.vendorId,
          action: "ITEM_DELETED",
          entity: "Product",
          entityId: existing.id,
          before: { name: existing.name, slug: existing.slug },
        });
        await notifyVendorOfAdminChanges(
          workspaceContext.vendorId,
          `IntriHub admin removed product "${existing.name}" from your store.`
        );
      } catch (auditErr) {
        console.error("Workspace delete audit error:", auditErr);
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error("Error deleting product:", error);
    return { success: false, error: error?.message || "Failed to delete product" };
  }
}

export async function checkDuplicateProduct(params: {
  vendorId?: string | null;
  name: string;
  brand?: string | null;
  modelNumber?: string | null;
  excludeProductId?: string | null;
}): Promise<{ isDuplicate: boolean; duplicateName?: string; duplicateId?: string }> {
  try {
    if (!params.name || !params.vendorId) {
      return { isDuplicate: false };
    }

    const trimmedName = params.name.trim();
    if (trimmedName.length < 3) {
      return { isDuplicate: false };
    }

    const where: any = {
      vendorId: params.vendorId,
      name: { equals: trimmedName, mode: "insensitive" },
    };

    if (params.brand && params.brand.trim()) {
      where.brand = { equals: params.brand.trim(), mode: "insensitive" };
    }
    if (params.modelNumber && params.modelNumber.trim()) {
      where.modelNumber = { equals: params.modelNumber.trim(), mode: "insensitive" };
    }
    if (params.excludeProductId) {
      where.id = { not: params.excludeProductId };
    }

    const match = await prisma.product.findFirst({
      where,
      select: { id: true, name: true },
    });

    if (match) {
      return {
        isDuplicate: true,
        duplicateName: match.name,
        duplicateId: match.id,
      };
    }
    return { isDuplicate: false };
  } catch (err) {
    console.error("Duplicate check error:", err);
    return { isDuplicate: false };
  }
}

export async function softDeleteProduct(id: string) {
  return deleteProduct(id, { hardDelete: false });
}

export async function hardDeleteProduct(id: string) {
  return deleteProduct(id, { hardDelete: true });
}

// ────────────────────────────────────────────────────────────
// Phase 6: Bulk Operations, Clone Listing & Multi-Variant Conversion
// ────────────────────────────────────────────────────────────

/**
 * Clones an existing product listing as a Draft.
 */
export async function cloneProduct(productId: string, customTitle?: string) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        variants: true,
        attributes: true,
        priceTiers: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Source product not found for cloning" };
    }

    const clonedName = customTitle?.trim() || `${existing.name} (Copy)`;

    const input: CreateProductInput = {
      name: clonedName,
      categorySlug: existing.categorySlug,
      categoryName: existing.categoryName,
      categoryId: existing.categoryId,
      subcategory: existing.subcategory,
      brand: existing.brand,
      modelNumber: existing.modelNumber ? `${existing.modelNumber}-COPY` : null,
      sku: existing.sku ? `${existing.sku}-COPY` : null,
      material: existing.material,
      description: existing.description,
      shortDescription: existing.shortDescription,
      images: existing.images,
      videos: existing.videos,
      unitOfSale: existing.unitOfSale,
      hasVariants: existing.hasVariants,
      mrp: existing.mrp,
      vendorId: existing.vendorId,
      manufacturer: existing.manufacturer,
      condition: existing.condition,
      highlights: existing.highlights,
      keywords: existing.keywords,
      countryOfOrigin: existing.countryOfOrigin,
      hsnCode: existing.hsnCode,
      gstPercent: existing.gstPercent,
      gstRate: existing.gstRate,
      salePrice: existing.salePrice,
      saleStartDate: existing.saleStartDate ? existing.saleStartDate.toISOString() : null,
      saleEndDate: existing.saleEndDate ? existing.saleEndDate.toISOString() : null,
      allowBackorders: existing.allowBackorders,
      dimensions: existing.dimensions as any,
      inTheBox: existing.inTheBox,
      manufactureDate: existing.manufactureDate ? existing.manufactureDate.toISOString() : null,
      expiryDate: existing.expiryDate ? existing.expiryDate.toISOString() : null,
      shippingMode: existing.shippingMode,
      dispatchTimeDays: existing.dispatchTimeDays,
      pincodesServed: existing.pincodesServed,
      freeDeliveryAbove: existing.freeDeliveryAbove,
      deliveryCharge: existing.deliveryCharge,
      allowScheduledDelivery: existing.allowScheduledDelivery,
      allowCod: existing.allowCod,
      isFragile: existing.isFragile,
      isPerishable: existing.isPerishable,
      returnPolicyDays: existing.returnPolicyDays,
      replacementAllowed: existing.replacementAllowed,
      warrantyType: existing.warrantyType,
      warrantyDuration: existing.warrantyDuration,
      returnConditions: existing.returnConditions,
      complianceDeclarations: existing.complianceDeclarations as any,
      certificates: existing.certificates,
      vendorDeclaration: existing.vendorDeclaration,
      metaTitle: existing.metaTitle,
      metaDescription: existing.metaDescription,
      isFeatured: false,
      status: "draft",
      approvalStatus: "pending",
      variants: existing.variants.map((v, idx) => ({
        sku: v.sku ? `${v.sku}-COPY` : null,
        variantName: v.variantName || `Variant ${idx + 1}`,
        size: v.size,
        finish: v.finish,
        color: v.color,
        colorHex: v.colorHex,
        swatchImage: v.swatchImage,
        image: v.image,
        images: v.images,
        unit: v.unit,
        attributeLabel: v.attributeLabel,
        attributeValue: v.attributeValue,
        attributes: (v.attributes as any) || null,
        mrp: v.mrp,
        price: v.price || v.pricePerBox,
        pricePerBox: v.pricePerBox,
        pricePerSqft: v.pricePerSqft,
        sqftPerBox: v.sqftPerBox,
        stockBoxes: v.stockBoxes,
        active: v.active,
        lowStockAlert: v.lowStockAlert,
        minOrderQuantity: v.minOrderQuantity,
        maxOrderQuantity: v.maxOrderQuantity,
        isDefault: idx === 0,
        barcode: null,
        salePrice: v.salePrice,
        allowBackorders: v.allowBackorders,
      })),
      attributes: existing.attributes.map((a) => ({
        key: a.key,
        value: a.value,
      })),
      priceTiers: existing.priceTiers.map((t) => ({
        minQuantity: t.minQuantity,
        maxQuantity: t.maxQuantity,
        price: t.price,
        customerType: t.customerType,
      })),
    };

    return createProduct(input);
  } catch (err: any) {
    console.error("Error cloning product:", err);
    return { success: false, error: err?.message || "Failed to clone product listing" };
  }
}

/**
 * Converts an existing single-item listing into a multi-variety product.
 */
export async function convertSingleToMultiVariant(productId: string, variants: any[]) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    if (!variants || variants.length === 0) {
      return { success: false, error: "At least 1 variant is required to convert to multi-variety" };
    }

    return updateProduct(productId, {
      hasVariants: true,
      variants,
    });
  } catch (err: any) {
    console.error("Error converting product to multi-variant:", err);
    return { success: false, error: err?.message || "Failed to convert product" };
  }
}

/**
 * Bulk updates common attributes (e.g. status, low stock alert, shipping mode) for multiple products.
 */
export async function bulkUpdateProducts(
  productIds: string[],
  updates: {
    status?: "active" | "paused" | "draft" | "archived";
    shippingMode?: string;
    dispatchTimeDays?: number;
    returnPolicyDays?: number;
    allowCod?: boolean;
    allowBackorders?: boolean;
    freeDeliveryAbove?: number;
  }
) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    if (!productIds || productIds.length === 0) {
      return { success: false, error: "No products provided for bulk update" };
    }

    const res = await prisma.product.updateMany({
      where: { id: { in: productIds } },
      data: updates as any,
    });

    safeRevalidate("/vendor/products");
    safeRevalidate("/admin/products");
    safeRevalidate("/cpo/catalog");
    safeRevalidate("/shop");

    return {
      success: true,
      updatedCount: res.count,
      message: `Successfully updated ${res.count} products`,
    };
  } catch (err: any) {
    console.error("Error in bulkUpdateProducts:", err);
    return { success: false, error: err?.message || "Failed to bulk update products" };
  }
}

/**
 * Generates a standard CSV header string for product uploads.
 */
export async function generateProductCsvTemplate(): Promise<string> {
  const headers = [
    "name",
    "categorySlug",
    "brand",
    "sellingPrice",
    "mrp",
    "stockQuantity",
    "unitOfSale",
    "sku",
    "description",
    "highlights",
    "imageUrl",
    "countryOfOrigin",
    "gstRate",
    "hsnCode",
    "dispatchTimeDays",
    "returnPolicyDays",
  ];
  const sampleRow = [
    "Royal Oak Vitrified Floor Tile 600x600mm",
    "tiles-stone",
    "Kajaria",
    "450",
    "550",
    "100",
    "box",
    "KAJ-ROY-600",
    "Premium vitrified digital floor tiles with mirror polish.",
    "Stain resistant|Anti-skid|Water resistant",
    "https://images.unsplash.com/photo-1590381105924-c72589b9ef3f?auto=format&fit=crop&w=800&q=80",
    "India",
    "18",
    "6907",
    "2",
    "7",
  ];
  return `${headers.join(",")}\n${sampleRow.map((v) => `"${v}"`).join(",")}`;
}

/**
 * Parses CSV text and performs bulk creation of products.
 */
export async function parseCsvAndBulkCreate(csvText: string, defaultVendorId?: string) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      return { success: false, error: "CSV file is empty or missing data rows" };
    }

    // Simple robust CSV line splitter handling quotes
    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          inQuotes = !inQuotes;
        } else if (c === "," && !inQuotes) {
          result.push(cur.trim());
          cur = "";
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result.map((s) => s.replace(/^"|"$/g, "").trim());
    };

    const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
    const productsToCreate: CreateProductInput[] = [];

    for (let r = 1; r < lines.length; r++) {
      const values = parseLine(lines[r]);
      if (values.length < 3) continue;

      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = values[idx] || "";
      });

      if (!row["name"]) continue;

      const price = parseFloat(row["sellingprice"] || row["price"] || "0") || 100;
      const mrp = parseFloat(row["mrp"] || "0") || Math.round(price * 1.3);
      const stock = parseInt(row["stockquantity"] || row["stock"] || "50", 10) || 50;
      const highlights = (row["highlights"] || "").split("|").map((h) => h.trim()).filter(Boolean);
      const images = (row["imageurl"] || row["images"] || "").split("|").map((img) => img.trim()).filter(Boolean);

      productsToCreate.push({
        name: row["name"],
        categorySlug: row["categoryslug"] || "tiles-stone",
        categoryName: row["categoryslug"] || "Tiles & Stone",
        brand: row["brand"] || "Intrihub",
        material: "Standard",
        description: row["description"] || `${row["name"]} - High quality building material supplied by IntriHub.`,
        unitOfSale: row["unitofsale"] || "box",
        sku: row["sku"] || null,
        vendorId: defaultVendorId || null,
        mrp,
        gstRate: parseFloat(row["gstrate"] || "18") || 18,
        gstPercent: parseFloat(row["gstrate"] || "18") || 18,
        hsnCode: row["hsncode"] || null,
        countryOfOrigin: row["countryoforigin"] || "India",
        highlights: highlights.length > 0 ? highlights : ["Durable quality", "Manufactured to standard benchmarks"],
        images: images.length > 0 ? images : ["/placeholders/product.svg"],
        dispatchTimeDays: parseInt(row["dispatchtimedays"] || "2", 10) || 2,
        returnPolicyDays: parseInt(row["returnpolicydays"] || "7", 10) || 7,
        hasVariants: false,
        variants: [
          {
            variantName: "Standard",
            size: "Standard",
            finish: "Standard",
            color: "Standard",
            unit: row["unitofsale"] || "box",
            price,
            pricePerBox: price,
            pricePerSqft: price,
            sqftPerBox: 1,
            stockBoxes: stock,
            mrp,
            active: true,
            isDefault: true,
            sku: row["sku"] || null,
            images: images.length > 0 ? images : [],
          },
        ],
      });
    }

    if (productsToCreate.length === 0) {
      return { success: false, error: "No valid product rows found in CSV" };
    }

    return createProductsBulk(productsToCreate);
  } catch (err: any) {
    console.error("Error parsing CSV:", err);
    return { success: false, error: err?.message || "Failed to parse CSV file" };
  }
}

// ── ⚡ INSTANT UPDATE: QUICK RATES (MRP, SALE RATE, BUY RATE) & STOCK ──
export interface QuickRateVariantItem {
  id?: string;
  sku?: string | null;
  variantName?: string | null;
  mrp?: number | null;
  saleRate?: number;
  buyRate?: number | null;
  stock?: number;
}

export interface QuickUpdateRatesAndStockInput {
  productId: string;
  mrp?: number | null;
  saleRate?: number;
  buyRate?: number | null;
  stock?: number;
  variants?: QuickRateVariantItem[];
}

export async function quickUpdateProductRatesAndStock(input: QuickUpdateRatesAndStockInput) {
  try {
    const { productId } = input;
    if (!productId) return { success: false, error: "Product ID is required" };

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!product) return { success: false, error: "Product not found" };
    // Callable from any browser: only the shop that owns the item, or IntriHub staff, may change it.
    const ownsIt = Boolean(product.vendorId && (await resolveActingVendorId(product.vendorId)) === product.vendorId);
    if (!ownsIt && !(await isAdminCaller())) return { success: false, error: "You can only change your own items" };
    if (input.variants) input.variants = input.variants.filter((v) => product.variants.some((x) => x.id === v.id));

    const prevInStock = Boolean(
      product.inStock &&
        (product.variants?.length ? product.variants.some((v) => v.stockBoxes > 0 && v.inStock && v.active) : true)
    );
    const prevPrices = (product.variants || [])
      .map((v) => v.pricePerBox || v.price || 0)
      .filter((p) => p > 0);
    const prevMinPrice = prevPrices.length > 0 ? Math.min(...prevPrices) : (product.pricePerSqft || 0);

    // The vendor may change either box: their own rate (buyRate) or the customer
    // price (saleRate). Work out which one actually changed and derive the other
    // from the commission, like the upload form does.
    const quickMargin = await getCategoryMarginPct(
      prisma,
      product.categoryId,
      product.categorySlug,
      product.vendorId,
      (product as any).commissionPct
    );
    const num = (v: unknown) => (v === undefined || v === null || (v as any) === "" ? undefined : Number(v));
    const sameMoney = (a?: number | null, b?: number | null) =>
      a !== undefined && a !== null && b !== undefined && b !== null && Math.abs(Number(a) - Number(b)) < 0.005;
    {
      const curRate = product.vendorRate !== null && product.vendorRate !== undefined ? Number(product.vendorRate) : null;
      const curSale = Number(product.sellingPrice ?? product.pricePerSqft ?? 0) || null;
      const inBuy = num(input.buyRate);
      const inSale = num(input.saleRate);
      const specsNow = (product.specs as Record<string, any>) || {};
      // The edit screens pre-fill "buy rate" from the rate or from specs; only a value
      // that matches none of them is a real change by the vendor.
      const buyChanged =
        inBuy !== undefined &&
        inBuy > 0 &&
        ![curRate, num(specsNow.buyRate), num(specsNow.costPrice)].some((v) => sameMoney(inBuy, v ?? null));
      const saleChanged = inSale !== undefined && inSale > 0 && !sameMoney(inSale, curSale);
      if (saleChanged && !buyChanged) {
        input.buyRate = rateFromTargetPrice(inSale!, quickMargin);
      } else if (!buyChanged && curRate !== null) {
        input.buyRate = curRate;
      }
    }

    // App and website send variant fields under different names; accept both.
    if (input.variants) {
      input.variants = input.variants.map((raw: any) => {
        const existingV = product.variants.find((x) => x.id === raw.id);
        const vSpecs = ((existingV?.variantSpecs as Record<string, any>) || {});
        const curSale = existingV ? Number(existingV.pricePerBox || existingV.price || 0) || null : null;
        const curBuy = num(vSpecs.buyRate ?? vSpecs.costPrice) ?? null;
        const sale = num(raw.saleRate ?? raw.pricePerBox ?? raw.price);
        const buy = num(raw.buyRate ?? raw.costPrice);
        const stock = num(raw.stock ?? raw.stockBoxes);
        const item: QuickRateVariantItem = { id: raw.id, mrp: num(raw.mrp) ?? undefined, stock };
        const saleChanged = sale !== undefined && sale > 0 && !sameMoney(sale, curSale);
        const pSpecs = (product.specs as Record<string, any>) || {};
        // This option's own rate. The product's rate stands in only when the option has none, otherwise
        // setting an option to the same rate as another one would look like "no change".
        const own = [existingV?.vendorRate != null ? Number(existingV.vendorRate) : null, curBuy].filter((v) => v !== null);
        const knownBuys = own.length ? own : [product.vendorRate !== null ? Number(product.vendorRate) : null, num(pSpecs.buyRate) ?? null, num(pSpecs.costPrice) ?? null];
        const buyChanged = buy !== undefined && buy > 0 && !knownBuys.some((v) => sameMoney(buy, v));
        if (saleChanged && !buyChanged) {
          item.saleRate = sale;
          item.buyRate = rateFromTargetPrice(sale!, quickMargin);
        } else if (buyChanged) {
          // Both changed: the rate decides, so the price always keeps the commission.
          item.buyRate = buy;
          item.saleRate = calcSellingPrice(buy!, quickMargin);
        } else {
          item.saleRate = sale;
          item.buyRate = buy;
        }
        return item;
      });
      if (!(await isAdminCaller())) {
        const over = variantAboveMrp(
          input.variants.map((v) => {
            const was = product.variants.find((x) => x.id === v.id)!;
            return { name: was.variantName || was.size, price: Number(v.saleRate ?? was.sellingPrice ?? was.price ?? 0), mrp: Number(v.mrp ?? was.mrp ?? 0) };
          })
        );
        if (over) return { success: false, error: over };
      }
      // Single-variant product: the master boxes are the only rate the vendor sees,
      // so a master change must reach that variant even if its row was left as is.
      if (product.variants.length === 1 && input.variants.length === 1) {
        const only = input.variants[0];
        const curSale = Number(product.variants[0].pricePerBox || product.variants[0].price || 0) || null;
        if (sameMoney(only.saleRate, curSale) || only.saleRate === undefined) {
          delete (only as any).saleRate;
          delete (only as any).buyRate;
          (only as any).pendingMaster = true;
        }
      }
    }

    const existingSpecs = (product.specs as Record<string, any>) || {};
    const newSpecs = {
      ...existingSpecs,
      ...(input.buyRate !== undefined ? { costPrice: input.buyRate !== null ? Number(input.buyRate) : null, buyRate: input.buyRate !== null ? Number(input.buyRate) : null } : {}),
    };

    const productUpdateData: any = {
      specs: newSpecs,
    };

    if (input.mrp !== undefined) {
      productUpdateData.mrp = input.mrp !== null ? Number(input.mrp) : null;
    }
    if (input.saleRate !== undefined) {
      productUpdateData.pricePerSqft = Number(input.saleRate);
    }
    if (input.stock !== undefined) {
      productUpdateData.inStock = Number(input.stock) > 0;
    }

    const effectiveRate =
      input.buyRate !== undefined && input.buyRate !== null
        ? Number(input.buyRate)
        : product.vendorRate !== null
          ? Number(product.vendorRate)
          : null;
    const effectiveQuickMrp =
      input.mrp !== undefined && input.mrp !== null
        ? Number(input.mrp)
        : product.mrp ?? null;

    if (effectiveRate !== null && effectiveRate > 0) {
      const quickResolved = await resolveAndValidateProductPricing({
        db: prisma,
        vendorRate: effectiveRate,
        mrp: Number(effectiveQuickMrp ?? 0),
        categoryId: product.categoryId,
        categorySlug: product.categorySlug,
        vendorId: product.vendorId,
        productCommissionPct: (product as any).commissionPct,
        existingVendorRate: product.vendorRate ? Number(product.vendorRate) : null,
      });
      productUpdateData.vendorRate = quickResolved.vendorRate;
      productUpdateData.sellingPrice = quickResolved.sellingPrice;
      productUpdateData.mrp = quickResolved.mrp;
      productUpdateData.pricePerSqft = quickResolved.sellingPrice;
      productUpdateData.pendingReview = quickResolved.pendingReview;
      productUpdateData.reviewReason = quickResolved.reviewReason;
      if (quickResolved.pendingReview) {
        productUpdateData.approvalStatus = "pending";
      }
      input.saleRate = quickResolved.sellingPrice;

      await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: productId },
          data: productUpdateData,
        });
        await recordPriceAuditAndCheckAbuse({
          tx,
          productId,
          changedById: product.vendorId || "vendor",
          changedByRole: "vendor",
          vendorId: product.vendorId || null,
          oldVendorRate: product.vendorRate ? Number(product.vendorRate) : null,
          newVendorRate: quickResolved.vendorRate,
          oldMrp: product.mrp ?? null,
          newMrp: quickResolved.mrp,
          oldSellingPrice: product.sellingPrice ? Number(product.sellingPrice) : null,
          newSellingPrice: quickResolved.sellingPrice,
          reason: quickResolved.reviewReason || "Quick rate & stock update",
        });
      });
    }

    if (input.variants?.length === 1 && (input.variants[0] as any).pendingMaster) {
      const only: any = input.variants[0];
      delete only.pendingMaster;
      if (input.saleRate !== undefined) only.saleRate = Number(input.saleRate);
      if (input.buyRate !== undefined && input.buyRate !== null) only.buyRate = Number(input.buyRate);
      if (only.mrp === undefined && input.mrp !== undefined && input.mrp !== null) only.mrp = Number(input.mrp);
      if (only.stock === undefined && input.stock !== undefined) only.stock = Number(input.stock);
    }

    // Update variants
    if (input.variants && input.variants.length > 0) {
      for (const vItem of input.variants) {
        if (vItem.id) {
          const existingV = product.variants.find((x) => x.id === vItem.id);
          const vSpecs = (existingV?.variantSpecs as Record<string, any>) || {};
          const updatedVSpecs = {
            ...vSpecs,
            ...(vItem.buyRate !== undefined ? { costPrice: vItem.buyRate !== null ? Number(vItem.buyRate) : null, buyRate: vItem.buyRate !== null ? Number(vItem.buyRate) : null } : {}),
          };

          const varUpdateData: any = {
            variantSpecs: updatedVSpecs,
          };
          if (vItem.mrp !== undefined) varUpdateData.mrp = vItem.mrp !== null ? Number(vItem.mrp) : null;
          if (vItem.saleRate !== undefined) {
            const num = Number(vItem.saleRate);
            varUpdateData.price = num;
            varUpdateData.pricePerBox = num;
            varUpdateData.pricePerSqft = num;
            varUpdateData.sellingPrice = num; // the price customers see and pay
          }
          if (vItem.buyRate) varUpdateData.vendorRate = Number(vItem.buyRate);
          if (vItem.stock !== undefined) {
            const sNum = Number(vItem.stock);
            varUpdateData.stockBoxes = sNum;
            varUpdateData.inStock = sNum > 0;
          }

          await prisma.productVariant.update({
            where: { id: vItem.id },
            data: varUpdateData,
          });
        }
      }
    } else if (product.variants.length > 0) {
      // Single product or bulk sync: update all variants with primary values
      for (const existingV of product.variants) {
        const vSpecs = (existingV.variantSpecs as Record<string, any>) || {};
        const updatedVSpecs = {
          ...vSpecs,
          ...(input.buyRate !== undefined ? { costPrice: input.buyRate !== null ? Number(input.buyRate) : null, buyRate: input.buyRate !== null ? Number(input.buyRate) : null } : {}),
        };

        const varUpdateData: any = {
          variantSpecs: updatedVSpecs,
        };
        if (input.mrp !== undefined) varUpdateData.mrp = input.mrp !== null ? Number(input.mrp) : null;
        if (input.saleRate !== undefined) {
          const num = Number(input.saleRate);
          varUpdateData.price = num;
          varUpdateData.pricePerBox = num;
          varUpdateData.pricePerSqft = num;
          varUpdateData.sellingPrice = num;
        }
        if (input.buyRate) varUpdateData.vendorRate = Number(input.buyRate);
        if (input.stock !== undefined) {
          const sNum = Number(input.stock);
          varUpdateData.stockBoxes = sNum;
          varUpdateData.inStock = sNum > 0;
        }

        await prisma.productVariant.update({
          where: { id: existingV.id },
          data: varUpdateData,
        });
      }
    }

    await prisma.product.update({
      where: { id: productId },
      data: productUpdateData,
    });

    // Phase 2 Automation Trigger: Back in Stock / Price Drop for wishlisted & carted users
    try {
      const updatedFull = await prisma.product.findUnique({
        where: { id: productId },
        include: { variants: true },
      });
      if (updatedFull) {
        const newInStock = Boolean(
          updatedFull.inStock &&
            (updatedFull.variants?.length ? updatedFull.variants.some((v) => v.stockBoxes > 0 && v.inStock && v.active) : true)
        );
        const newPrices = (updatedFull.variants || [])
          .map((v) => v.pricePerBox || v.price || 0)
          .filter((p) => p > 0);
        const newMinPrice = newPrices.length > 0 ? Math.min(...newPrices) : (updatedFull.pricePerSqft || 0);

        const { checkAndDispatchProductAutomations } = await import("@/lib/product-automation-triggers");
        checkAndDispatchProductAutomations({
          productId: updatedFull.id,
          productName: updatedFull.name,
          productSlug: updatedFull.slug,
          productImage: updatedFull.images?.[0] || null,
          vendorId: updatedFull.vendorId,
          previousInStock: prevInStock,
          previousPrice: prevMinPrice,
          newInStock,
          newPrice: newMinPrice,
        }).catch((triggerErr) => console.error("[AutomationTrigger quickUpdate error]:", triggerErr));
      }
    } catch (autoErr) {
      console.warn("[products] Error initiating quickUpdate product automations:", autoErr);
    }

    safeRevalidate("/admin/products");
    safeRevalidate("/vendor/products");
    safeRevalidate("/cpo/catalog");
    if (product.slug) {
      safeRevalidate(`/product/${product.slug}`);
    }

    return { success: true, message: "Rates & stock updated instantly" };
  } catch (err: any) {
    console.error("Error in quickUpdateProductRatesAndStock:", err);
    return { success: false, error: err?.message || "Failed to update rates and stock" };
  }
}



