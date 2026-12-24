import type { Product, ProductVariant, Material, Finish } from "@/lib/data/products";
import { getDiscountPercent } from "@/lib/pricing";
import { buildCustomerTierPrices, type TierRow } from "@/lib/tier-pricing";

export async function safeRevalidate(path: string) {
  try {
    if (typeof window === "undefined") {
      const { revalidatePath } = await import("next/cache");
      revalidatePath(path);
      revalidatePath(path, "page");
      revalidatePath(path, "layout");
    }
  } catch {
    // Graceful no-op when called outside Next.js request context
  }
}

export function formatPrice(n: number | string): string {
  const num = typeof n === "number" ? n : Number(n) || 0;
  return "₹" + num.toLocaleString("en-IN");
}

export function getPriceUnitSuffix(
  product?: { unitOfSale?: string | null; categorySlug?: string | null; categoryName?: string | null } | null
): string {
  if (!product) return "";
  const unit = (product.unitOfSale || "").toLowerCase().trim();
  const catSlug = (product.categorySlug || "").toLowerCase().trim();
  const catName = (product.categoryName || "").toLowerCase().trim();

  // 1. Granite products -> "sqft"
  if (
    unit === "sqft" ||
    unit === "sq.ft" ||
    unit === "sq_ft" ||
    catSlug === "granite" ||
    catSlug.includes("granite") ||
    catName.includes("granite")
  ) {
    return "sqft";
  }

  // 2. Tiles & Stone products -> "box"
  if (
    unit === "box" ||
    catSlug === "tiles-stone" ||
    catSlug === "tiles" ||
    catSlug.includes("tile") ||
    catName.includes("tile")
  ) {
    return "box";
  }

  // 3. All other categories -> no unit text appears
  return "";
}

export function getProductPriceInfo(product: Product, variant?: ProductVariant | null) {
  const activeVariants = (product?.variants || []).filter((vr) => vr.active !== false);
  const isMultiVariant = Boolean(product?.hasVariants) || activeVariants.length > 1;
  const variantPrices = activeVariants
    .map((vr) => Number(vr.price || vr.pricePerBox || 0))
    .filter((p) => p > 0);
  const minPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : null;
  const maxPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : null;

  // "From ₹x" goes with the MRP of the option that costs x.
  const cheapest = minPrice ? activeVariants.find((vr) => Number(vr.price || vr.pricePerBox || 0) === minPrice) : undefined;
  const v = variant || (isMultiVariant ? cheapest : undefined) || (activeVariants.length > 0 ? activeVariants[0] : null);
  const basePrice =
    (v?.price !== undefined && v?.price !== null && Number(v.price) > 0 ? Number(v.price) : null) ||
    v?.pricePerBox ||
    v?.pricePerSqft ||
    (product as any)?.price ||
    (product as any)?.pricePerSqft ||
    499;

  const price = (!variant && isMultiVariant && minPrice) ? minPrice : basePrice;

  const existingMrp =
    (v as any)?.mrp ??
    (v as any)?.originalPrice ??
    product?.mrp ??
    (product as any)?.originalPrice ??
    null;

  let mrp: number | null = null;
  if (existingMrp !== null && Number(existingMrp) > price) {
    mrp = Number(existingMrp);
  }

  const discountPercent = mrp !== null ? getDiscountPercent(mrp, price) : 0;
  const hasDiscount = discountPercent > 0;
  const unitSuffix = getPriceUnitSuffix(product);

  const formattedPrice =
    !variant && isMultiVariant && minPrice
      ? `From ${formatPrice(minPrice)}`
      : formatPrice(price);

  return {
    price,
    mrp,
    minPrice,
    maxPrice,
    isMultiVariant,
    discountPercent,
    unitSuffix,
    formattedPrice,
    formattedMrp: mrp ? formatPrice(mrp) : null,
  };
}

export function formatUnitLabel(unitOfSale?: string | null): string {
  if (!unitOfSale) return "/sq.ft";
  const u = unitOfSale.toLowerCase().trim();
  switch (u) {
    case "sqft":
    case "sq.ft":
    case "sq_ft":
      return "/sq.ft";
    case "box":
      return "/box";
    case "piece":
    case "pc":
      return "/piece";
    case "meter":
    case "m":
    case "metre":
      return "/meter";
    case "coil":
      return "/coil";
    case "kg":
      return "/kg";
    case "pack":
      return "/pack";
    case "roll":
      return "/roll";
    case "litre":
    case "liter":
    case "l":
      return "/litre";
    case "can":
      return "/can";
    case "bottle":
      return "/bottle";
    case "set":
      return "/set";
    case "sheet":
      return "/sheet";
    default:
      return `/${unitOfSale}`;
  }
}

export function formatUnitName(unitOfSale?: string | null): string {
  if (!unitOfSale) return "sq.ft";
  const u = unitOfSale.toLowerCase().trim();
  switch (u) {
    case "sqft":
    case "sq.ft":
    case "sq_ft":
      return "sq.ft";
    case "box":
      return "box";
    case "piece":
    case "pc":
      return "piece";
    case "meter":
    case "m":
      return "meter";
    case "coil":
      return "coil";
    case "kg":
      return "kg";
    case "pack":
      return "pack";
    case "roll":
      return "roll";
    case "litre":
    case "liter":
    case "l":
      return "litre";
    case "can":
      return "can";
    case "bottle":
      return "bottle";
    case "set":
      return "set";
    case "sheet":
      return "sheet";
    default:
      return unitOfSale;
  }
}

export function formatProduct(
  dbProduct: any,
  options?: { includeVendorFields?: boolean; marginPct?: number } | number
): Product & {
  sellingPrice?: number;
  discountPercent?: number;
  vendorRate?: number | null;
  pendingReview?: boolean;
  reviewReason?: string | null;
} {
  const includeVendorFields = Boolean(
    typeof options === "object" && options !== null && options.includeVendorFields
  );
  const rawProductImages = Array.isArray(dbProduct.images) && dbProduct.images.length > 0 && dbProduct.images[0] && dbProduct.images[0] !== "/placeholders/product.svg"
    ? dbProduct.images.filter((img: string) => typeof img === "string" && img.trim() !== "" && !img.includes("placeholder"))
    : [];
  const rawImagesSet = new Set(rawProductImages);

  // Quantity tiers: raw rows carry vendor rates, so they only leave the server with vendor fields.
  // Customers get `tierPrices` (their own unit prices), and only when the caller knows the margin.
  const rawTierRows: TierRow[] = Array.isArray(dbProduct.priceTiers) ? dbProduct.priceTiers : [];
  const tierMarginPct =
    typeof options === "object" && options !== null && typeof options.marginPct === "number"
      ? options.marginPct
      : null;
  const productRefRate =
    dbProduct.vendorRate !== null && dbProduct.vendorRate !== undefined ? Number(dbProduct.vendorRate) : null;

  // The database gives the options back in any order once one is changed: keep the order they were made in.
  const inOrder: any = [...(dbProduct.variants || [])].sort(
    (a: any, b: any) => (a.createdAt && b.createdAt ? +new Date(a.createdAt) - +new Date(b.createdAt) : 0) || String(a.id).localeCompare(String(b.id))
  );
  const variants: ProductVariant[] = inOrder.map((v: any) => {
    const rawVImg = v.image || (Array.isArray(v.images) && v.images.length > 0 ? v.images[0] : null);
    // If the product has explicit active photos, variants must not reference old deleted images
    const cleanVImage = rawProductImages.length > 0
      ? (rawVImg && rawImagesSet.has(rawVImg) ? rawVImg : rawProductImages[0])
      : rawVImg;

    const rawVImagesList = Array.isArray(v.images) && v.images.length > 0
      ? v.images.filter((img: string) => typeof img === "string" && img.trim() !== "")
      : (cleanVImage ? [cleanVImage] : []);

    const cleanVImages = rawProductImages.length > 0
      ? rawVImagesList.filter((img: string) => rawImagesSet.has(img))
      : rawVImagesList;

    const rawVariantSpecs = v.variantSpecs && typeof v.variantSpecs === "object" ? { ...v.variantSpecs } : null;
    if (rawVariantSpecs && !includeVendorFields) {
      delete rawVariantSpecs.costPrice;
      delete rawVariantSpecs.buyRate;
    }

    const vSellingPrice =
      v.sellingPrice !== null && v.sellingPrice !== undefined
        ? Number(v.sellingPrice)
        : v.price !== null && v.price !== undefined
          ? Number(v.price)
          : Number(v.pricePerBox || 0);

    return {
      id: v.id,
      sku: v.sku || null,
      variantName: v.variantName || null,
      size: v.size || "Standard",
      finish: (v.finish as Finish) || "Glossy",
      color: v.color || "Standard",
      colorHex: v.colorHex || null,
      swatchImage: v.swatchImage || null,
      image: cleanVImage || (cleanVImages.length > 0 ? cleanVImages[0] : null),
      images: cleanVImages.length > 0 ? cleanVImages : (cleanVImage ? [cleanVImage] : []),
      unit: v.unit || null,
      attributeLabel: v.attributeLabel || null,
      attributeValue: v.attributeValue || null,
      attributes: v.attributes || null,
      variantSpecs: rawVariantSpecs,
      weightKg: v.weightKg ? Number(v.weightKg) : null,
      mrp: v.mrp ? Number(v.mrp) : null,
      ...(includeVendorFields
        ? {
            vendorRate: v.vendorRate !== null && v.vendorRate !== undefined ? Number(v.vendorRate) : null,
            costPrice:
              (v as any).variantSpecs?.costPrice !== undefined && (v as any).variantSpecs?.costPrice !== null
                ? Number((v as any).variantSpecs.costPrice)
                : ((v as any).costPrice !== undefined && (v as any).costPrice !== null ? Number((v as any).costPrice) : null),
          }
        : {}),
      price: vSellingPrice,
      sellingPrice: vSellingPrice,
      pricePerBox: vSellingPrice,
      pricePerSqft: Number(v.pricePerSqft || 0),
      sqftPerBox: Number(v.sqftPerBox || 1),
      piecesPerBox: v.piecesPerBox ? Number(v.piecesPerBox) : 4,
      stockBoxes: Number(v.stockBoxes ?? 50),
      inStock: v.inStock ?? true,
      active: v.active !== undefined ? Boolean(v.active) : true,
      lowStockAlert: v.lowStockAlert !== undefined && v.lowStockAlert !== null ? Number(v.lowStockAlert) : 10,
      minOrderQuantity: v.minOrderQuantity !== undefined && v.minOrderQuantity !== null ? Number(v.minOrderQuantity) : 1,
      maxOrderQuantity: v.maxOrderQuantity !== undefined && v.maxOrderQuantity !== null ? Number(v.maxOrderQuantity) : null,
      isDefault: Boolean(v.isDefault),
      barcode: v.barcode || null,
      ...(includeVendorFields
        ? { priceTiers: rawTierRows.filter((t: any) => !t.variantId || t.variantId === v.id) }
        : {}),
      tierPrices:
        tierMarginPct !== null
          ? buildCustomerTierPrices({
              baseVendorRate:
                v.vendorRate !== null && v.vendorRate !== undefined
                  ? Number(v.vendorRate)
                  : Number(productRefRate || 0),
              productRefRate,
              tiers: rawTierRows,
              variantId: v.id,
              marginPct: tierMarginPct,
            }).filter((t) => t.unitPrice < vSellingPrice) // buying more never shows a higher price
          : [],
    };
  });

  // Fallback variant if none exists
  if (variants.length === 0) {
    const pSqft = Number(dbProduct.pricePerSqft || 45);
    variants.push({
      id: `${dbProduct.id}-var-default`,
      variantName: "Standard",
      size: dbProduct.size || "Standard",
      finish: (dbProduct.finish as Finish) || "Glossy",
      color: "Standard",
      price: pSqft * 40,
      pricePerBox: pSqft * 40,
      pricePerSqft: pSqft,
      sqftPerBox: dbProduct.unitOfSale === "sqft" || dbProduct.unitOfSale === "box" ? 16 : 1,
      stockBoxes: dbProduct.inStock ? 50 : 0,
      inStock: dbProduct.inStock ?? true,
      active: true,
      isDefault: true,
    });
  }

  const defaultSpecs = {
    waterAbsorption: "< 0.05% (Impervious)",
    slipResistance: "R10 / Class B",
    thickness: dbProduct.thickness || "",
    surfaceFinish: dbProduct.finish || "Glossy",
    breakingStrength: "≥ 1300 N",
    frostResistance: "Resistant",
  };

  const specs = dbProduct.specs && typeof dbProduct.specs === "object"
    ? { ...defaultSpecs, ...(dbProduct.specs as Record<string, any>) }
    : { ...defaultSpecs };
  if (!includeVendorFields && specs) {
    delete (specs as any).costPrice;
    delete (specs as any).buyRate;
  }

  const resolvedSelling =
    dbProduct.sellingPrice !== null && dbProduct.sellingPrice !== undefined
      ? Number(dbProduct.sellingPrice)
      : Number(variants[0]?.price || dbProduct.pricePerSqft || 0);
  const resolvedMrp = dbProduct.mrp ? Number(dbProduct.mrp) : null;
  const resolvedDiscountPct = resolvedMrp ? getDiscountPercent(resolvedMrp, resolvedSelling) : 0;

  // colorRates holds the vendor's rate per colour, so customers never get it.
  const attributes = (dbProduct.attributes || [])
    .filter((a: any) => includeVendorFields || a.key !== "colorRates")
    .map((a: any) => ({
    id: a.id,
    key: a.key,
    value: a.value,
  }));

  return {
    id: dbProduct.id,
    name: dbProduct.name,
    slug: dbProduct.slug,
    brand: dbProduct.brand || "Intrihub",
    sku: dbProduct.sku || null,
    categorySlug: dbProduct.categorySlug,
    categoryName: dbProduct.categoryName,
    description: dbProduct.description || "",
    material: (dbProduct.material as Material) || "Vitrified",
    unitOfSale: (dbProduct.unitOfSale as any) || "box",
    hasVariants: Boolean(dbProduct.hasVariants),
    gstRate: dbProduct.gstRate !== undefined && dbProduct.gstRate !== null ? Number(dbProduct.gstRate) : (dbProduct.gstPercent ? Number(dbProduct.gstPercent) : 18),
    mrp: resolvedMrp,
    sellingPrice: resolvedSelling,
    discountPercent: resolvedDiscountPct,
    ...(includeVendorFields
      ? {
          vendorRate: dbProduct.vendorRate !== null && dbProduct.vendorRate !== undefined ? Number(dbProduct.vendorRate) : null,
          priceTiers: rawTierRows.map((t: any) => ({
            id: t.id,
            minQuantity: Number(t.minQuantity),
            maxQuantity: t.maxQuantity ?? null,
            price: Number(t.price),
            customerType: t.customerType || "all",
            variantId: t.variantId ?? null,
          })),
          pendingReview: Boolean(dbProduct.pendingReview),
          reviewReason: dbProduct.reviewReason || null,
          costPrice:
            (dbProduct as any).specs?.costPrice !== undefined && (dbProduct as any).specs?.costPrice !== null
              ? Number((dbProduct as any).specs.costPrice)
              : ((dbProduct as any).costPrice !== undefined && (dbProduct as any).costPrice !== null
                  ? Number((dbProduct as any).costPrice)
                  : (variants[0]?.costPrice ?? null)),
        }
      : {}),
    pricePerSqft: dbProduct.pricePerSqft ? Number(dbProduct.pricePerSqft) : undefined,
    attributes,
    images: Array.isArray(dbProduct.images) && dbProduct.images.length > 0 && dbProduct.images[0] && dbProduct.images[0] !== "/placeholders/product.svg"
      ? dbProduct.images.filter((img: string) => typeof img === "string" && img.trim() !== "")
      : dbProduct.variants?.[0]?.image
      ? [dbProduct.variants[0].image]
      : ["/images/placeholder-product.svg"],
    variants,
    rating: dbProduct.manualRating !== null && dbProduct.manualRating !== undefined
      ? Number(dbProduct.manualRating)
      : Number(dbProduct.avgRating || 0),
    reviewCount: dbProduct.manualReviewCount !== null && dbProduct.manualReviewCount !== undefined
      ? Number(dbProduct.manualReviewCount)
      : Number(dbProduct.reviewCount || 0),
    avgRating: Number(dbProduct.avgRating || dbProduct.manualRating || 0),
    manualRating: dbProduct.manualRating !== null && dbProduct.manualRating !== undefined ? Number(dbProduct.manualRating) : null,
    manualReviewCount: dbProduct.manualReviewCount !== null && dbProduct.manualReviewCount !== undefined ? Number(dbProduct.manualReviewCount) : null,
    isBestseller: Boolean(dbProduct.isBestseller),
    isNew: Boolean(dbProduct.isNewArrival),
    tags: Array.isArray(dbProduct.tags) ? dbProduct.tags : [],
    vendorId: dbProduct.vendorId || null,
    vendorName: dbProduct.vendor?.businessName || null,
    ...(includeVendorFields
      ? {
          vendorCommissionRate: dbProduct.vendor?.commissionRate !== undefined ? Number(dbProduct.vendor.commissionRate) : 15.0,
        }
      : {}),
    status: dbProduct.status || "active",
    approvalStatus: dbProduct.approvalStatus || "approved",
    rejectionReason: dbProduct.rejectionReason || null,
    createdByAdminId: dbProduct.createdByAdminId || null,
    updatedByAdminId: dbProduct.updatedByAdminId || null,
    createdByCpoId: dbProduct.createdByCpoId || null,
    updatedByCpoId: dbProduct.updatedByCpoId || null,
    actorRole: dbProduct.actorRole || null,
    coverageRate: dbProduct.coverageRate !== undefined && dbProduct.coverageRate !== null ? Number(dbProduct.coverageRate) : null,
    piecesPerBox: dbProduct.piecesPerBox !== undefined && dbProduct.piecesPerBox !== null ? Number(dbProduct.piecesPerBox) : null,
    wastageFactor: dbProduct.wastageFactor !== undefined && dbProduct.wastageFactor !== null ? Number(dbProduct.wastageFactor) : 1.1,
    specs,
    dimensions: dbProduct.dimensions || null,
    inTheBox: dbProduct.inTheBox || null,
    manufactureDate: dbProduct.manufactureDate || null,
    expiryDate: dbProduct.expiryDate || null,
    shippingMode: dbProduct.shippingMode || "standard",
    dispatchTimeDays: dbProduct.dispatchTimeDays ?? 2,
    pincodesServed: Array.isArray(dbProduct.pincodesServed) ? dbProduct.pincodesServed : [],
    freeDeliveryAbove: dbProduct.freeDeliveryAbove !== null && dbProduct.freeDeliveryAbove !== undefined ? Number(dbProduct.freeDeliveryAbove) : null,
    deliveryCharge: dbProduct.deliveryCharge !== null && dbProduct.deliveryCharge !== undefined ? Number(dbProduct.deliveryCharge) : null,
    allowScheduledDelivery: dbProduct.allowScheduledDelivery ?? true,
    allowCod: dbProduct.allowCod ?? true,
    isFragile: Boolean(dbProduct.isFragile),
    isPerishable: Boolean(dbProduct.isPerishable),
    returnPolicyDays: dbProduct.returnPolicyDays ?? 7,
    replacementAllowed: dbProduct.replacementAllowed ?? true,
    warrantyType: dbProduct.warrantyType || "brand",
    warrantyDuration: dbProduct.warrantyDuration || "1 Year",
    returnConditions: dbProduct.returnConditions || null,
    complianceDeclarations: dbProduct.complianceDeclarations || null,
    certificates: Array.isArray(dbProduct.certificates) ? dbProduct.certificates : [],
    vendorDeclaration: dbProduct.vendorDeclaration ?? true,
    countryOfOrigin: dbProduct.countryOfOrigin || "India",
    condition: dbProduct.condition || "New",
    highlights: Array.isArray(dbProduct.highlights) ? dbProduct.highlights : [],
    keywords: Array.isArray(dbProduct.keywords) ? dbProduct.keywords : [],
    metaTitle: dbProduct.metaTitle || null,
    metaDescription: dbProduct.metaDescription || null,
    isFeatured: Boolean(dbProduct.isFeatured),
    scheduledPublishDate: dbProduct.scheduledPublishDate || null,
    weightKg: dbProduct.weightKg !== null && dbProduct.weightKg !== undefined ? Number(dbProduct.weightKg) : (variants[0]?.weightKg ?? 2.5),
    isBulky: Boolean(dbProduct.isBulky),
    hsnCode: dbProduct.hsnCode || null,
    gstPercent: dbProduct.gstPercent ? Number(dbProduct.gstPercent) : (dbProduct.gstRate ? Number(dbProduct.gstRate) : 18),
    pricePerBox: variants[0]?.pricePerBox ?? (dbProduct.pricePerSqft ? Number(dbProduct.pricePerSqft) * (dbProduct.coverageRate || 16) : 0),
    stockBoxes: variants[0]?.stockBoxes ?? (dbProduct.inStock ? 50 : 0),
    thickness: dbProduct.thickness || "",
    finish: dbProduct.finish || "Glossy",
    size: dbProduct.size || "Standard",
  };
}

/** A shop's own item, with the rates only the shop itself and IntriHub may see. */
export function withOwnRates(row: any): Product {
  const p: any = formatProduct(row, { includeVendorFields: true });
  p.costPrice = p.vendorRate ?? null;
  p.approvalStatus = row.approvalStatus;
  p.rejectionReason = row.rejectionReason;
  p.variants = p.variants.map((v: any) => ({ ...v, costPrice: v.vendorRate ?? v.costPrice ?? null }));
  return p;
}
