export type Finish = "Matte" | "Glossy" | "Textured" | "Satin" | "Polished" | string;
export type Material = "Ceramic" | "Vitrified" | "Porcelain" | "Natural Stone" | "Mosaic" | "Wood" | "Metal" | "Brass" | "PVC" | "CPVC" | "Vinyl" | "Composite" | "Other" | string;

export type UnitOfSale = "box" | "sqft" | "piece" | "meter" | "coil" | "kg" | "pack" | "roll" | "litre" | "liter" | "can" | "bottle" | "set" | "sheet" | "slab" | "bucket" | "drum" | "tube" | "packet" | "carton" | "dozen" | "ton" | string;

/** Raw tier row. `price` is a VENDOR rate — only sent to vendor/admin views. See lib/tier-pricing.ts. */
export type PriceTier = {
  id?: string;
  minQuantity: number;
  maxQuantity?: number | null;
  price: number;
  customerType?: string;
  variantId?: string | null;
};

/** Customer-facing quantity price: unit price once the cart line reaches minQuantity. */
export type TierPrice = {
  minQuantity: number;
  maxQuantity: number | null;
  unitPrice: number;
};

export type ProductAttribute = {
  id?: string;
  key: string;
  value: string;
};

export type ProductVariant = {
  id: string;
  sku?: string | null;
  variantName?: string | null;
  size: string; // e.g. "600x600mm", "4L", "19mm x 4x8ft", "Standard"
  finish: Finish | string;
  color: string; // e.g. "Grey", "Alaska White"
  colorHex?: string | null; // e.g. "#808080"
  swatchImage?: string | null;
  image?: string | null;
  images?: string[];
  unit?: string | null;
  attributeLabel?: string | null; // e.g. "Volume", "Dimension", "Color", "Size"
  attributeValue?: string | null; // e.g. "4L", "19mm x 4x8ft", "Ivory White"
  attributes?: Record<string, any> | null;
  variantSpecs?: any;
  weightKg?: number | null; // in kg (e.g. 2.5, 18, 4)
  mrp?: number | null; // List price / MRP in INR
  price?: number | null; // Direct selling price
  costPrice?: number | null; // Landing / purchase cost (For Margin Calculation)
  pricePerBox: number; // in INR (price for selling unit / pack / box / can / sheet)
  pricePerSqft: number; // base / equivalent unit price
  sqftPerBox: number; // conversion factor / coverage
  piecesPerBox?: number;
  stockBoxes: number;
  inStock?: boolean;
  active?: boolean;
  lowStockAlert?: number | null;
  minOrderQuantity?: number | null;
  maxOrderQuantity?: number | null;
  isDefault?: boolean;
  barcode?: string | null;
  priceTiers?: PriceTier[];
  tierPrices?: TierPrice[];
  salePrice?: number | null;
  saleStartDate?: Date | string | null;
  saleEndDate?: Date | string | null;
  allowBackorders?: boolean;
  // 🏷️ Badges & Marketing Labels
  customBadgeText?: string | null;
  badgeColor?: string | null;
  tags?: string[];
  showAutoDiscount?: boolean;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  brand?: string;
  modelNumber?: string | null;
  sku?: string | null;
  categorySlug: string;
  categoryName: string;
  subcategory?: string;
  description: string;
  shortDescription?: string | null;
  material: Material;
  images: string[];
  videos?: string[];
  hasVariants?: boolean;
  gstRate?: number | null;
  unitOfSale?: UnitOfSale;
  sellingUnit?: UnitOfSale;
  baseUnit?: string | null;
  conversionRatio?: number | null;
  piecesPerUnit?: number | null;
  lengthPerUnit?: number | null;
  weightKg?: number | null;
  minOrderQuantity?: number;
  maxOrderQuantity?: number | null;
  incrementQuantity?: number;
  allowDecimals?: boolean;
  decimalPrecision?: number;
  mrp?: number | null; // Product level MRP
  costPrice?: number | null; // Product level Cost Price (For Margin Calculation)
  pricePerSqft?: number; // Base / equivalent unit price
  pricePerBox?: number;
  stockBoxes?: number;
  grade?: string | null;
  series?: string | null;
  warranty?: string | null;
  hsnCode?: string | null;
  gstPercent?: number;
  attributes?: ProductAttribute[];
  variants: ProductVariant[];
  priceTiers?: PriceTier[];
  // 🏷️ Badges & Marketing Labels
  customBadgeText?: string | null;
  badgeColor?: string | null;
  showAutoDiscount?: boolean;
  rating: number;
  avgRating?: number | null;
  reviewCount: number;
  manualRating?: number | null;
  manualReviewCount?: number | null;
  isBestseller: boolean;
  isNew: boolean;
  isTrending?: boolean;
  inStock?: boolean;
  tags?: string[];
  vendorId?: string | null;
  vendorName?: string | null;
  vendorCommissionRate?: number | null;
  vendor?: {
    id: string;
    businessName: string;
    status: string;
  };
  status?: "active" | "paused" | "draft" | "archived" | "discontinued" | "out_of_stock";
  approvalStatus?: "pending" | "approved" | "rejected";
  rejectionReason?: string | null;
  createdByAdminId?: string | null;
  updatedByAdminId?: string | null;
  createdByCpoId?: string | null;
  updatedByCpoId?: string | null;
  actorRole?: string | null;
  coverageRate?: number | null;
  piecesPerBox?: number | null;
  wastageFactor?: number | null;
  size?: string;
  finish?: string;
  look?: string;
  thickness?: string;
  usage?: string;
  specs?: {
    waterAbsorption?: string;
    slipResistance?: string;
    thickness?: string;
    surfaceFinish?: string;
    breakingStrength?: string;
    frostResistance?: string;
    [key: string]: string | undefined;
  };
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
  isBulky?: boolean;
  isPerishable?: boolean;
  returnPolicyDays?: number | null;
  replacementAllowed?: boolean;
  warrantyType?: string | null;
  warrantyDuration?: string | null;
  returnConditions?: string | null;
  complianceDeclarations?: Record<string, any> | null;
  certificates?: string[];
  vendorDeclaration?: boolean;
  countryOfOrigin?: string | null;
  condition?: string | null;
  highlights?: string[];
  keywords?: string[];
  metaTitle?: string | null;
  metaDescription?: string | null;
  isFeatured?: boolean;
  scheduledPublishDate?: string | Date | null;
};

// Clean platform slate — 0 static mock products
export const products: Product[] = [];

// ── Helpers ───────────────────────────────────────────────────────────

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getProductsByCategory(categorySlug: string): Product[] {
  return products.filter((p) => p.categorySlug === categorySlug);
}

export function getBestsellers(limit = 8): Product[] {
  return products.filter((p) => p.isBestseller).slice(0, limit);
}

export function getTrending(limit = 8): Product[] {
  return [...products].sort((a, b) => b.rating * b.reviewCount - a.rating * a.reviewCount).slice(0, limit);
}

export function getNewArrivals(limit = 8): Product[] {
  return products.filter((p) => p.isNew).slice(0, limit);
}

export function getLowestPrice(product: Product): number {
  if (!product?.variants || product.variants.length === 0) return (product as any)?.pricePerSqft || 0;
  return Math.min(...product.variants.map((v) => v.pricePerSqft));
}

export function getLowestBoxPrice(product: Product): number {
  if (!product?.variants || product.variants.length === 0) return 0;
  return Math.min(...product.variants.map((v) => v.pricePerBox));
}

export function getDefaultVariant(product: Product): ProductVariant | undefined {
  return product?.variants?.[0];
}
