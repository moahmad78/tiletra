import { AppNotification } from "../types";

export type NotificationCardVariant =
  | "hero_dark"
  | "editorial_serif"
  | "receipt_mono"
  | "timeline_track"
  | "urgent_split"
  | "luxe_glass";

export type NotificationIconName =
  | "Package"
  | "CheckCircle2"
  | "Box"
  | "Truck"
  | "Navigation"
  | "Clock"
  | "CheckCheck"
  | "CalendarCheck"
  | "AlarmClock"
  | "AlertOctagon"
  | "XCircle"
  | "Timer"
  | "RotateCcw"
  | "BadgeCheck"
  | "CornerDownLeft"
  | "Tag"
  | "ShoppingBag"
  | "TrendingDown"
  | "PackageCheck"
  | "Ticket"
  | "Layers"
  | "Star"
  | "MessageSquare"
  | "ShieldCheck";

export interface NotificationVisualTheme {
  key: string;
  variant: NotificationCardVariant;
  iconName: NotificationIconName;
  eyebrow: string;
  watermark: string;
  ctaLabel: string;
  gradientColors: [string, string, ...string[]];
  cardBg: string;
  borderColor: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  titleColor: string;
  bodyColor: string;
  heroTitleColor: string;
  titleFont: "PlusJakartaSans_800ExtraBold" | "PlusJakartaSans_700Bold" | "serif" | "monospace";
  bodyFont: "PlusJakartaSans_400Regular" | "PlusJakartaSans_500Medium" | "serif" | "monospace";
  categoryGroup: "orders" | "alerts" | "offers" | "account";
  progressStep?: 1 | 2 | 3 | 4;
}

const THEMES: Record<string, NotificationVisualTheme> = {
  ORDER_PLACED: {
    key: "ORDER_PLACED",
    variant: "receipt_mono",
    iconName: "Package",
    eyebrow: "U01 • ORDER RECEIPT",
    watermark: "#01",
    ctaLabel: "View Receipt",
    gradientColors: ["#052A51", "#0C4A6E"],
    cardBg: "#F8FAFC",
    borderColor: "#CBD5E1",
    accentColor: "#0284C7",
    badgeBg: "#E0F2FE",
    badgeText: "#0369A1",
    titleColor: "#0F172A",
    bodyColor: "#475569",
    heroTitleColor: "#FFFFFF",
    titleFont: "monospace",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
  },
  ORDER_ACCEPTED: {
    key: "ORDER_ACCEPTED",
    variant: "hero_dark",
    iconName: "CheckCircle2",
    eyebrow: "U03 • CONFIRMED",
    watermark: "OK",
    ctaLabel: "Order Details",
    gradientColors: ["#064E3B", "#059669"],
    cardBg: "#0F172A",
    borderColor: "#10B981",
    accentColor: "#34D399",
    badgeBg: "rgba(16,185,129,0.2)",
    badgeText: "#6EE7B7",
    titleColor: "#F8FAFC",
    bodyColor: "#CBD5E1",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "orders",
  },
  ORDER_PACKED: {
    key: "ORDER_PACKED",
    variant: "editorial_serif",
    iconName: "Box",
    eyebrow: "U04 • WAREHOUSE",
    watermark: "BOX",
    ctaLabel: "Inspect Order",
    gradientColors: ["#312E81", "#4F46E5"],
    cardBg: "#EEF2FF",
    borderColor: "#C7D2FE",
    accentColor: "#4338CA",
    badgeBg: "#E0E7FF",
    badgeText: "#3730A3",
    titleColor: "#1E1B4B",
    bodyColor: "#4338CA",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
  },
  ORDER_DISPATCHED: {
    key: "ORDER_DISPATCHED",
    variant: "timeline_track",
    iconName: "Truck",
    eyebrow: "U04 • IN TRANSIT",
    watermark: "GO",
    ctaLabel: "Track Dispatch",
    gradientColors: ["#1E3A8A", "#2563EB"],
    cardBg: "#FFFFFF",
    borderColor: "#BFDBFE",
    accentColor: "#2563EB",
    badgeBg: "#DBEAFE",
    badgeText: "#1D4ED8",
    titleColor: "#0F172A",
    bodyColor: "#475569",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
    progressStep: 2,
  },
  ORDER_OUT_FOR_DELIVERY: {
    key: "ORDER_OUT_FOR_DELIVERY",
    variant: "timeline_track",
    iconName: "Navigation",
    eyebrow: "U05 • LIVE RIDER",
    watermark: "60M",
    ctaLabel: "Live Map",
    gradientColors: ["#9A3412", "#F26522"],
    cardBg: "#FFF7ED",
    borderColor: "#FED7AA",
    accentColor: "#EA580C",
    badgeBg: "#FFEDD5",
    badgeText: "#C2410C",
    titleColor: "#431407",
    bodyColor: "#7C2D12",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
    progressStep: 3,
  },
  ORDER_ARRIVING_SOON: {
    key: "ORDER_ARRIVING_SOON",
    variant: "urgent_split",
    iconName: "Clock",
    eyebrow: "U06 • 5 MINS AWAY",
    watermark: "NOW",
    ctaLabel: "Meet Partner",
    gradientColors: ["#B45309", "#F59E0B"],
    cardBg: "#FFFBEB",
    borderColor: "#FCD34D",
    accentColor: "#D97706",
    badgeBg: "#FEF3C7",
    badgeText: "#92400E",
    titleColor: "#451A03",
    bodyColor: "#78350F",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
  },
  ORDER_DELIVERED: {
    key: "ORDER_DELIVERED",
    variant: "luxe_glass",
    iconName: "CheckCheck",
    eyebrow: "U07 • DELIVERED",
    watermark: "DONE",
    ctaLabel: "View Summary",
    gradientColors: ["#047857", "#10B981", "#34D399"],
    cardBg: "#ECFDF5",
    borderColor: "#A7F3D0",
    accentColor: "#059669",
    badgeBg: "#D1FAE5",
    badgeText: "#065F46",
    titleColor: "#064E3B",
    bodyColor: "#047857",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
  },
  SCHEDULED_CONFIRMED: {
    key: "SCHEDULED_CONFIRMED",
    variant: "editorial_serif",
    iconName: "CalendarCheck",
    eyebrow: "U12 • SLOT LOCKED",
    watermark: "SLOT",
    ctaLabel: "Manage Slot",
    gradientColors: ["#0F766E", "#14B8A6"],
    cardBg: "#F0FDFA",
    borderColor: "#99F6E4",
    accentColor: "#0D9488",
    badgeBg: "#CCFBF1",
    badgeText: "#115E59",
    titleColor: "#134E4A",
    bodyColor: "#0F766E",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "orders",
  },
  SCHEDULED_REMINDER: {
    key: "SCHEDULED_REMINDER",
    variant: "receipt_mono",
    iconName: "AlarmClock",
    eyebrow: "U12 • 1 HR REMINDER",
    watermark: "1HR",
    ctaLabel: "Prepare Site",
    gradientColors: ["#1D4ED8", "#38BDF8"],
    cardBg: "#F0F9FF",
    borderColor: "#BAE6FD",
    accentColor: "#0284C7",
    badgeBg: "#E0F2FE",
    badgeText: "#075985",
    titleColor: "#0C4A6E",
    bodyColor: "#0369A1",
    heroTitleColor: "#FFFFFF",
    titleFont: "monospace",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "orders",
  },
  PAYMENT_FAILED: {
    key: "PAYMENT_FAILED",
    variant: "urgent_split",
    iconName: "AlertOctagon",
    eyebrow: "U02 • ACTION NEEDED",
    watermark: "RETRY",
    ctaLabel: "Retry Payment",
    gradientColors: ["#991B1B", "#EF4444"],
    cardBg: "#FEF2F2",
    borderColor: "#FCA5A5",
    accentColor: "#DC2626",
    badgeBg: "#FEE2E2",
    badgeText: "#991B1B",
    titleColor: "#7F1D1D",
    bodyColor: "#991B1B",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "alerts",
  },
  ORDER_CANCELLED: {
    key: "ORDER_CANCELLED",
    variant: "hero_dark",
    iconName: "XCircle",
    eyebrow: "U08 • CANCELLED",
    watermark: "VOID",
    ctaLabel: "View Reason",
    gradientColors: ["#27272A", "#52525B"],
    cardBg: "#18181B",
    borderColor: "#3F3F46",
    accentColor: "#F87171",
    badgeBg: "rgba(248,113,113,0.18)",
    badgeText: "#FCA5A5",
    titleColor: "#FAFAFA",
    bodyColor: "#A1A1AA",
    heroTitleColor: "#FFFFFF",
    titleFont: "monospace",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "alerts",
  },
  ORDER_DELAYED: {
    key: "ORDER_DELAYED",
    variant: "timeline_track",
    iconName: "Timer",
    eyebrow: "U09 • ETA UPDATED",
    watermark: "WAIT",
    ctaLabel: "Check New ETA",
    gradientColors: ["#7C2D12", "#EA580C"],
    cardBg: "#FFF7ED",
    borderColor: "#FDBA74",
    accentColor: "#C2410C",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    titleColor: "#431407",
    bodyColor: "#9A3412",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_700Bold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "alerts",
    progressStep: 2,
  },
  REFUND_INITIATED: {
    key: "REFUND_INITIATED",
    variant: "receipt_mono",
    iconName: "RotateCcw",
    eyebrow: "U10 • REFUND QUEUED",
    watermark: "₹",
    ctaLabel: "Track Refund",
    gradientColors: ["#581C87", "#9333EA"],
    cardBg: "#FAF5FF",
    borderColor: "#E9D5FF",
    accentColor: "#7E22CE",
    badgeBg: "#F3E8FF",
    badgeText: "#6B21A8",
    titleColor: "#3B0764",
    bodyColor: "#6B21A8",
    heroTitleColor: "#FFFFFF",
    titleFont: "monospace",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "alerts",
  },
  REFUND_COMPLETED: {
    key: "REFUND_COMPLETED",
    variant: "luxe_glass",
    iconName: "BadgeCheck",
    eyebrow: "U10 • MONEY CREDITED",
    watermark: "PAID",
    ctaLabel: "Verify Credit",
    gradientColors: ["#065F46", "#10B981"],
    cardBg: "#ECFDF5",
    borderColor: "#6EE7B7",
    accentColor: "#047857",
    badgeBg: "#D1FAE5",
    badgeText: "#065F46",
    titleColor: "#022C22",
    bodyColor: "#065F46",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "alerts",
  },
  RETURN_STATUS: {
    key: "RETURN_STATUS",
    variant: "editorial_serif",
    iconName: "CornerDownLeft",
    eyebrow: "U11 • PICKUP SCHEDULED",
    watermark: "RET",
    ctaLabel: "Return Status",
    gradientColors: ["#334155", "#64748B"],
    cardBg: "#F1F5F9",
    borderColor: "#CBD5E1",
    accentColor: "#334155",
    badgeBg: "#E2E8F0",
    badgeText: "#1E293B",
    titleColor: "#0F172A",
    bodyColor: "#475569",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "alerts",
  },
  PROMO_OFFER: {
    key: "PROMO_OFFER",
    variant: "luxe_glass",
    iconName: "Tag",
    eyebrow: "U13 • FLASH DEAL",
    watermark: "20%",
    ctaLabel: "Shop Offer",
    gradientColors: ["#BE123C", "#F43F5E", "#FB7185"],
    cardBg: "#FFF1F2",
    borderColor: "#FECDD3",
    accentColor: "#E11D48",
    badgeBg: "#FFE4E6",
    badgeText: "#9F1239",
    titleColor: "#881337",
    bodyColor: "#BE123C",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "offers",
  },
  CART_ABANDONED: {
    key: "CART_ABANDONED",
    variant: "urgent_split",
    iconName: "ShoppingBag",
    eyebrow: "U14 • CART WAITING",
    watermark: "CART",
    ctaLabel: "Checkout Now",
    gradientColors: ["#C2410C", "#F97316"],
    cardBg: "#FFF7ED",
    borderColor: "#FED7AA",
    accentColor: "#EA580C",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    titleColor: "#431407",
    bodyColor: "#7C2D12",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "offers",
  },
  WISHLIST_PRICE_DROP: {
    key: "WISHLIST_PRICE_DROP",
    variant: "hero_dark",
    iconName: "TrendingDown",
    eyebrow: "U15 • PRICE DROP",
    watermark: "-15%",
    ctaLabel: "Grab Deal",
    gradientColors: ["#4C1D95", "#7C3AED"],
    cardBg: "#1E1B4B",
    borderColor: "#8B5CF6",
    accentColor: "#A78BFA",
    badgeBg: "rgba(167,139,250,0.2)",
    badgeText: "#DDD6FE",
    titleColor: "#F5F3FF",
    bodyColor: "#C4B5FD",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "offers",
  },
  BACK_IN_STOCK: {
    key: "BACK_IN_STOCK",
    variant: "editorial_serif",
    iconName: "PackageCheck",
    eyebrow: "U15 • RESTOCKED",
    watermark: "NEW",
    ctaLabel: "Order Before Gone",
    gradientColors: ["#115E59", "#0D9488"],
    cardBg: "#F0FDFA",
    borderColor: "#5EEAD4",
    accentColor: "#0F766E",
    badgeBg: "#CCFBF1",
    badgeText: "#115E59",
    titleColor: "#134E4A",
    bodyColor: "#0F766E",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "offers",
  },
  COUPON_EXPIRING: {
    key: "COUPON_EXPIRING",
    variant: "receipt_mono",
    iconName: "Ticket",
    eyebrow: "U16 • EXPIRES TONIGHT",
    watermark: "SAVE",
    ctaLabel: "Apply Coupon",
    gradientColors: ["#92400E", "#D97706"],
    cardBg: "#FEFCE8",
    borderColor: "#FDE047",
    accentColor: "#CA8A04",
    badgeBg: "#FEF08A",
    badgeText: "#854D0E",
    titleColor: "#713F12",
    bodyColor: "#854D0E",
    heroTitleColor: "#FFFFFF",
    titleFont: "monospace",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "offers",
  },
  NEW_ARRIVALS: {
    key: "NEW_ARRIVALS",
    variant: "luxe_glass",
    iconName: "Layers",
    eyebrow: "U17 • CURATED COLLECTION",
    watermark: "2026",
    ctaLabel: "Explore Catalog",
    gradientColors: ["#0F172A", "#1E293B", "#334155"],
    cardBg: "#F8FAFC",
    borderColor: "#CBD5E1",
    accentColor: "#0F172A",
    badgeBg: "#E2E8F0",
    badgeText: "#0F172A",
    titleColor: "#0F172A",
    bodyColor: "#334155",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "offers",
  },
  REVIEW_REQUEST: {
    key: "REVIEW_REQUEST",
    variant: "editorial_serif",
    iconName: "Star",
    eyebrow: "U18 • FEEDBACK",
    watermark: "5.0",
    ctaLabel: "Rate Experience",
    gradientColors: ["#854D0E", "#EAB308"],
    cardBg: "#FEFCE8",
    borderColor: "#FDE68A",
    accentColor: "#B45309",
    badgeBg: "#FEF3C7",
    badgeText: "#92400E",
    titleColor: "#451A03",
    bodyColor: "#78350F",
    heroTitleColor: "#FFFFFF",
    titleFont: "serif",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "account",
  },
  SUPPORT_REPLY: {
    key: "SUPPORT_REPLY",
    variant: "hero_dark",
    iconName: "MessageSquare",
    eyebrow: "U19 • CONCIERGE DESK",
    watermark: "HELP",
    ctaLabel: "Read Reply",
    gradientColors: ["#0369A1", "#0EA5E9"],
    cardBg: "#0C4A6E",
    borderColor: "#38BDF8",
    accentColor: "#38BDF8",
    badgeBg: "rgba(56,189,248,0.22)",
    badgeText: "#BAE6FD",
    titleColor: "#F0F9FF",
    bodyColor: "#BAE6FD",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_700Bold",
    bodyFont: "PlusJakartaSans_400Regular",
    categoryGroup: "account",
  },
  ACCOUNT_UPDATE: {
    key: "ACCOUNT_UPDATE",
    variant: "luxe_glass",
    iconName: "ShieldCheck",
    eyebrow: "U20 • ACCOUNT & SECURITY",
    watermark: "ID",
    ctaLabel: "Open Account",
    gradientColors: ["#003478", "#1D4ED8"],
    cardBg: "#EFF6FF",
    borderColor: "#BFDBFE",
    accentColor: "#003478",
    badgeBg: "#DBEAFE",
    badgeText: "#1E40AF",
    titleColor: "#1E3A8A",
    bodyColor: "#1D4ED8",
    heroTitleColor: "#FFFFFF",
    titleFont: "PlusJakartaSans_800ExtraBold",
    bodyFont: "PlusJakartaSans_500Medium",
    categoryGroup: "account",
  },
};

export function resolveNotificationTheme(item: AppNotification): NotificationVisualTheme {
  const rawType = (item.type || "").toUpperCase();
  if (THEMES[rawType]) return THEMES[rawType];

  const text = `${item.title || ""} ${item.message || ""} ${item.link || ""}`.toLowerCase();

  if (text.includes("payment failed") || text.includes("u02")) return THEMES.PAYMENT_FAILED;
  if (text.includes("arriving soon") || text.includes("5 mins") || text.includes("u06")) return THEMES.ORDER_ARRIVING_SOON;
  if (text.includes("out for delivery") || text.includes("u05")) return THEMES.ORDER_OUT_FOR_DELIVERY;
  if (text.includes("dispatched") || text.includes("u04 order dispatched")) return THEMES.ORDER_DISPATCHED;
  if (text.includes("packed") || text.includes("u04 order packed")) return THEMES.ORDER_PACKED;
  if (text.includes("accepted") || text.includes("u03")) return THEMES.ORDER_ACCEPTED;
  if (text.includes("delivered") || text.includes("u07")) return THEMES.ORDER_DELIVERED;
  if (text.includes("cancelled") || text.includes("u08")) return THEMES.ORDER_CANCELLED;
  if (text.includes("delayed") || text.includes("u09")) return THEMES.ORDER_DELAYED;
  if (text.includes("refund initiated") || text.includes("u10 refund initiated")) return THEMES.REFUND_INITIATED;
  if (text.includes("refund completed") || text.includes("credited") || text.includes("u10 refund completed")) return THEMES.REFUND_COMPLETED;
  if (text.includes("return") || text.includes("u11")) return THEMES.RETURN_STATUS;
  if (text.includes("scheduled confirmed") || text.includes("slot confirmed")) return THEMES.SCHEDULED_CONFIRMED;
  if (text.includes("scheduled reminder") || text.includes("u12 scheduled reminder")) return THEMES.SCHEDULED_REMINDER;
  if (text.includes("order placed") || text.includes("u01")) return THEMES.ORDER_PLACED;
  if (text.includes("cart") || text.includes("u14")) return THEMES.CART_ABANDONED;
  if (text.includes("price drop") || text.includes("u15 price drop")) return THEMES.WISHLIST_PRICE_DROP;
  if (text.includes("back in stock") || text.includes("u15 back in stock")) return THEMES.BACK_IN_STOCK;
  if (text.includes("coupon") || text.includes("u16")) return THEMES.COUPON_EXPIRING;
  if (text.includes("new arrivals") || text.includes("u17")) return THEMES.NEW_ARRIVALS;
  if (text.includes("offer") || text.includes("promo") || text.includes("u13")) return THEMES.PROMO_OFFER;
  if (text.includes("rate") || text.includes("review") || text.includes("u18")) return THEMES.REVIEW_REQUEST;
  if (text.includes("support") || text.includes("ticket") || text.includes("u19")) return THEMES.SUPPORT_REPLY;
  if (text.includes("account") || text.includes("u20")) return THEMES.ACCOUNT_UPDATE;

  return THEMES.ACCOUNT_UPDATE;
}
