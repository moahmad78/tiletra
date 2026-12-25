"use server";
import { COMPANY, companyGstin } from "@/lib/company";
import { denyUnlessStaff } from "@/lib/action-guard";

import { prisma } from "@/lib/prisma";
import { safeRevalidate } from "@/lib/formatters";
import { requireAdminAction } from "@/lib/admin-guard";
import {
  DEFAULT_DELIVERY_SLOTS,
  MASTER_DELIVERY_SLOTS,
  sanitizeDeliverySlots,
  type DeliverySlotDefinition,
} from "@/lib/delivery-slots";
import {
  DEFAULT_APP_VERSION_SETTINGS,
  type AppVersionSettings,
} from "@/lib/semver";

export async function getStoreSettings() {
  try {
    let settings = await prisma.storeSettings.findFirst();
    if (!settings) {
      settings = await prisma.storeSettings.create({
        data: {
          storeName: "Intrihub",
          contactPhone: "+91 70901 20211",
          whatsappNumber: "+91 70901 20211",
          email: "support@intrihub.com",
          address: "Intrihub Central Supply Hub, Begur, Bangalore, Karnataka - 560114",
          gstNumber: COMPANY.gstin,
          freeDeliveryThreshold: 0,
          standardDeliveryFee: 0,
          deliveryFeeEnabled: false,
          bikeDeliveryRate: 0,
          fourWheelerDeliveryRate: 0,
          weightThresholdKg: 20,
          lowStockThreshold: 25,
          codEnabled: true,
          codMaxLimit: 25000,
          codBlockedPincodes: ["560099", "560088"],
          estimatedDelivery: "Within 60 Minutes",
        } as any,
      });
    }
    if (settings) {
      return {
        ...settings,
        gstNumber: companyGstin(settings.gstNumber),
        standardDeliveryFee: 0,
        deliveryFeeEnabled: false,
        freeDeliveryThreshold: 0,
        bikeDeliveryRate: 0,
        fourWheelerDeliveryRate: 0,
        appVersionConfig: ((settings as any).appVersionConfig as AppVersionSettings) || DEFAULT_APP_VERSION_SETTINGS,
      };
    }
    return settings;
  } catch (error) {
    console.error("Error fetching store settings:", error);
    return null;
  }
}

export async function updateStoreSettings(data: {
  storeName?: string;
  contactPhone?: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  gstNumber?: string;
  freeDeliveryThreshold?: number;
  standardDeliveryFee?: number;
  deliveryFeeEnabled?: boolean;
  bikeDeliveryRate?: number;
  fourWheelerDeliveryRate?: number;
  weightThresholdKg?: number;
  lowStockThreshold?: number;
  codEnabled?: boolean;
  codMaxLimit?: number;
  codBlockedPincodes?: string[];
  estimatedDelivery?: string;
  autoAcceptOrders?: boolean;
  cancelWindowMinutes?: number;
  readyMinutes?: number;
  awaitingVendorTimeoutMinutes?: number;
  codAutoAcceptCap?: number;
  alertStepTimings?: any;
  appVersionConfig?: Partial<AppVersionSettings> | any;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    let settings = await prisma.storeSettings.findFirst();
    if (settings) {
      settings = await prisma.storeSettings.update({
        where: { id: settings.id },
        data: data as any,
      });
    } else {
      settings = await prisma.storeSettings.create({
        data: data as any,
      });
    }

    // Comprehensive revalidation across storefront and admin
    safeRevalidate("/admin/settings");
    safeRevalidate("/admin");
    safeRevalidate("/");
    safeRevalidate("/cart");
    safeRevalidate("/checkout");
    safeRevalidate("/shop");
    safeRevalidate("/contact");
    safeRevalidate("/shipping-policy");
    safeRevalidate("/returns-policy");
    safeRevalidate("/about");
    safeRevalidate("/faq");

    return { success: true, settings };
  } catch (error: any) {
    console.error("Error updating store settings:", error);
    return { success: false, error: error?.message || "Failed to update settings" };
  }
}

export async function toggleAdminAutoAcceptOrders(enabled: boolean) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  const res = await updateStoreSettings({ autoAcceptOrders: enabled });
  safeRevalidate("/admin/orders");
  safeRevalidate("/admin/settings");
  return res;
}

let cachedBanners: { data: any[]; timestamp: number } | null = null;
const BANNERS_CACHE_TTL = 1000 * 60 * 5; // 5 minutes in-memory cache

export async function invalidateOfferBannersCache(): Promise<void> {
  cachedBanners = null;
}

function sanitizeBanner<T extends { title?: string | null; badge?: string | null; subtitle?: string | null }>(b: T): T {
  let title = b.title || "";
  let badge = b.badge || "";
  let subtitle = b.subtitle || "";

  if (title.includes("15,000") || /free delivery/i.test(title)) {
    title = "Every Material. Every Space.";
  }
  if (badge.includes("15,000") || /zero shipping/i.test(badge) || /free delivery/i.test(badge)) {
    badge = "Factory Direct";
  }
  if (subtitle.includes("15,000") || /free delivery/i.test(subtitle)) {
    subtitle = "Electricals, hardware, plywood, paint, tiles and POP from verified Bengaluru sellers";
  }

  return { ...b, title, badge, subtitle };
}

export async function getOfferBanners() {
  const now = Date.now();
  if (cachedBanners && now - cachedBanners.timestamp < BANNERS_CACHE_TTL) {
    return cachedBanners.data;
  }

  try {
    const banners = await prisma.offerBanner.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
    });
    const sanitized = banners.map(sanitizeBanner);
    cachedBanners = { data: sanitized, timestamp: now };
    return sanitized;
  } catch (error) {
    console.error("Error fetching banners:", error);
    return [];
  }
}

export async function getAllOfferBanners() {
  if (await denyUnlessStaff()) return [] as never;
  try {
    const banners = await prisma.offerBanner.findMany({
      orderBy: { order: "asc" },
    });
    return banners;
  } catch (error) {
    console.error("Error fetching all banners:", error);
    return [];
  }
}

export async function createOfferBanner(data: {
  title: string;
  subtitle?: string;
  badge?: string;
  cta?: string;
  href?: string;
  image: string;
  bgGradient?: string;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const count = await prisma.offerBanner.count();
    const banner = await prisma.offerBanner.create({
      data: {
        title: data.title,
        subtitle: data.subtitle || "",
        badge: data.badge || "Special Offer",
        cta: data.cta || "Shop Now",
        href: data.href || "/shop",
        image: data.image,
        bgGradient: data.bgGradient || "from-[#052a51]/95 via-[#052a51]/80 to-transparent",
        order: count,
        isActive: true,
      },
    });

    await invalidateOfferBannersCache();
    safeRevalidate("/admin/content");
    safeRevalidate("/");
    safeRevalidate("/shop");
    return { success: true, banner };
  } catch (error: any) {
    console.error("Error creating banner:", error);
    return { success: false, error: error?.message || "Failed to create banner" };
  }
}

export async function updateOfferBanner(id: string, data: any) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const banner = await prisma.offerBanner.update({
      where: { id },
      data,
    });

    await invalidateOfferBannersCache();
    safeRevalidate("/admin/content");
    safeRevalidate("/");
    safeRevalidate("/shop");
    return { success: true, banner };
  } catch (error: any) {
    console.error("Error updating banner:", error);
    return { success: false, error: error?.message || "Failed to update banner" };
  }
}

export async function deleteOfferBanner(id: string) {
  try {
    const auth = await requireAdminAction();
    if (!auth.authorized) return { success: false, error: auth.error || "Unauthorized" };
    await prisma.offerBanner.delete({ where: { id } });

    await invalidateOfferBannersCache();
    safeRevalidate("/admin/content");
    safeRevalidate("/");
    safeRevalidate("/shop");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting banner:", error);
    return { success: false, error: error?.message || "Failed to delete banner" };
  }
}

// Homepage Hero Settings
export async function getHomepageHeroSettings() {
  try {
    const setting = await prisma.setting.findUnique({
      where: { key: "homepage_hero" },
    });
    if (setting && setting.value) {
      return JSON.parse(setting.value);
    }
  } catch (e) {
    console.error("Error fetching homepage hero:", e);
  }

  return {
    headline: "Bengaluru's one-stop shop for every building material",
    subheadline: "Electricals, hardware, plywood, paint, tiles and POP with direct pricing and fast site delivery",
    badge: "Direct Factory Pricing",
    ctaText: "Shop All Materials",
    ctaHref: "/shop",
    bgImage: "/placeholders/product.svg",
  };
}

export async function updateHomepageHeroSettings(data: {
  headline?: string;
  subheadline?: string;
  badge?: string;
  ctaText?: string;
  ctaHref?: string;
  bgImage?: string;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const existing = await getHomepageHeroSettings();
    const merged = { ...existing, ...data };

    await prisma.setting.upsert({
      where: { key: "homepage_hero" },
      update: { value: JSON.stringify(merged) },
      create: { key: "homepage_hero", value: JSON.stringify(merged) },
    });

    safeRevalidate("/admin/content");
    safeRevalidate("/");
    safeRevalidate("/shop");

    return { success: true, hero: merged };
  } catch (error: any) {
    console.error("Error updating homepage hero:", error);
    return { success: false, error: error?.message || "Failed to update hero settings" };
  }
}

// Announcements & Ticker
export async function getHomepageAnnouncements() {
  try {
    const setting = await prisma.setting.findUnique({
      where: { key: "homepage_announcements" },
    });
    if (setting && setting.value) {
      return JSON.parse(setting.value);
    }
  } catch (e) {
    console.error("Error fetching announcements:", e);
  }

  return {
    enabled: true,
    text: "🚚 Direct Doorstep Pallet Freight across Bangalore | Factory Direct Rates",
    linkText: "Shop Deals",
    linkHref: "/shop",
  };
}

export async function updateHomepageAnnouncements(data: {
  enabled?: boolean;
  text?: string;
  linkText?: string;
  linkHref?: string;
}) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
  try {
    const existing = await getHomepageAnnouncements();
    const merged = { ...existing, ...data };

    await prisma.setting.upsert({
      where: { key: "homepage_announcements" },
      update: { value: JSON.stringify(merged) },
      create: { key: "homepage_announcements", value: JSON.stringify(merged) },
    });

    safeRevalidate("/admin/content");
    safeRevalidate("/");
    safeRevalidate("/shop");

    return { success: true, announcements: merged };
  } catch (error: any) {
    console.error("Error updating announcements:", error);
    return { success: false, error: error?.message || "Failed to update announcements" };
  }
}

// ── Store Delivery Slots Configuration (Admin Master Controls) ───────────────
export async function getStoreDeliverySlotsConfig(): Promise<{
  activeSlots: DeliverySlotDefinition[];
  defaultSlots: DeliverySlotDefinition[];
  masterSlots: DeliverySlotDefinition[];
}> {
  try {
    const settings = await prisma.storeSettings.findFirst({
      select: { deliverySlots: true },
    });

    const activeSlots = settings?.deliverySlots
      ? sanitizeDeliverySlots(settings.deliverySlots)
      : DEFAULT_DELIVERY_SLOTS;

    return {
      activeSlots,
      defaultSlots: DEFAULT_DELIVERY_SLOTS,
      masterSlots: MASTER_DELIVERY_SLOTS,
    };
  } catch (error) {
    console.error("Error fetching delivery slots config:", error);
    return {
      activeSlots: DEFAULT_DELIVERY_SLOTS,
      defaultSlots: DEFAULT_DELIVERY_SLOTS,
      masterSlots: MASTER_DELIVERY_SLOTS,
    };
  }
}

export async function updateStoreDeliverySlotsConfig(slots: DeliverySlotDefinition[]): Promise<{
  success: boolean;
  slots?: DeliverySlotDefinition[];
  error?: string;
}> {
  try {
    const sanitized = sanitizeDeliverySlots(slots);

    let settings = await prisma.storeSettings.findFirst({ select: { id: true } });
    if (settings) {
  if (await denyUnlessStaff()) return { success: false, error: "Unauthorized" } as never;
      await prisma.storeSettings.update({
        where: { id: settings.id },
        data: { deliverySlots: sanitized as any },
      });
    } else {
      await prisma.storeSettings.create({
        data: { deliverySlots: sanitized as any } as any,
      });
    }

    safeRevalidate("/admin/settings");
    safeRevalidate("/checkout");
    safeRevalidate("/checkout-v2");

    return { success: true, slots: sanitized };
  } catch (error: any) {
    console.error("Error updating delivery slots config:", error);
    return { success: false, error: error?.message || "Failed to update delivery slots" };
  }
}

