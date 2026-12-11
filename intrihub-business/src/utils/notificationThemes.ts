import {
  Bell,
  ShoppingBag,
  Clock,
  AlertTriangle,
  XCircle,
  Truck,
  Timer,
  RotateCcw,
  CalendarX,
  PackageMinus,
  IndianRupee,
  AlertOctagon,
  CheckCircle2,
  Ban,
  Star,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react-native";

export interface BusinessNotificationTheme {
  label: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  cardBg: string;
  borderColor: string;
  ctaLabel: string;
  Icon: any;
}

const THEMES: Record<string, BusinessNotificationTheme> = {
  ORDER_NEW: {
    label: "NEW ORDER",
    accentColor: "#DC2626",
    badgeBg: "#FEE2E2",
    badgeText: "#991B1B",
    cardBg: "#FFF5F5",
    borderColor: "#FECACA",
    ctaLabel: "Accept Order",
    Icon: ShoppingBag,
  },
  PENDING_VENDOR_APPROVAL: {
    label: "ACTION REQUIRED",
    accentColor: "#DC2626",
    badgeBg: "#FEE2E2",
    badgeText: "#991B1B",
    cardBg: "#FFF5F5",
    borderColor: "#FECACA",
    ctaLabel: "Review Order",
    Icon: AlertTriangle,
  },
  ORDER_AUTO_ACCEPTED: {
    label: "AUTO ACCEPTED",
    accentColor: "#059669",
    badgeBg: "#D1FAE5",
    badgeText: "#065F46",
    cardBg: "#F0FDF4",
    borderColor: "#A7F3D0",
    ctaLabel: "View Order",
    Icon: CheckCircle2,
  },
  ORDER_ACCEPT_REMINDER: {
    label: "ACCEPT REMINDER",
    accentColor: "#EA580C",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    cardBg: "#FFF7ED",
    borderColor: "#FED7AA",
    ctaLabel: "Accept Now",
    Icon: Clock,
  },
  ORDER_SCHEDULED_DUE: {
    label: "SCHEDULED DISPATCH",
    accentColor: "#0D9488",
    badgeBg: "#CCFBF1",
    badgeText: "#115E59",
    cardBg: "#F0FDFA",
    borderColor: "#99F6E4",
    ctaLabel: "Prepare Dispatch",
    Icon: Timer,
  },
  ORDER_EXPIRED: {
    label: "ORDER EXPIRED",
    accentColor: "#B91C1C",
    badgeBg: "#FEE2E2",
    badgeText: "#7F1D1D",
    cardBg: "#FEF2F2",
    borderColor: "#FCA5A5",
    ctaLabel: "View Details",
    Icon: XCircle,
  },
  ORDER_CANCELLED_BY_CUSTOMER: {
    label: "CANCELLED",
    accentColor: "#EF4444",
    badgeBg: "#FEE2E2",
    badgeText: "#991B1B",
    cardBg: "#FEF2F2",
    borderColor: "#FECACA",
    ctaLabel: "View Order",
    Icon: Ban,
  },
  DELIVERY_PARTNER_ASSIGNED: {
    label: "RIDER ASSIGNED",
    accentColor: "#2563EB",
    badgeBg: "#DBEAFE",
    badgeText: "#1E40AF",
    cardBg: "#EFF6FF",
    borderColor: "#BFDBFE",
    ctaLabel: "Track Rider",
    Icon: Truck,
  },
  PICKUP_DELAY: {
    label: "PICKUP DELAY",
    accentColor: "#C2410C",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    cardBg: "#FFF7ED",
    borderColor: "#FDBA74",
    ctaLabel: "Check SLA",
    Icon: AlertTriangle,
  },
  RETURN_REQUEST: {
    label: "RETURN REQUEST",
    accentColor: "#7C3AED",
    badgeBg: "#EDE9FE",
    badgeText: "#5B21B6",
    cardBg: "#F5F3FF",
    borderColor: "#DDD6FE",
    ctaLabel: "Review Return",
    Icon: RotateCcw,
  },
  SLOT_FULL: {
    label: "SLOT CAPACITY",
    accentColor: "#D97706",
    badgeBg: "#FEF3C7",
    badgeText: "#92400E",
    cardBg: "#FFFBEB",
    borderColor: "#FDE68A",
    ctaLabel: "Manage Slots",
    Icon: CalendarX,
  },
  LOW_STOCK: {
    label: "LOW STOCK",
    accentColor: "#F97316",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    cardBg: "#FFF7ED",
    borderColor: "#FED7AA",
    ctaLabel: "Restock Item",
    Icon: PackageMinus,
  },
  PAYOUT_SETTLED: {
    label: "PAYOUT SETTLED",
    accentColor: "#047857",
    badgeBg: "#D1FAE5",
    badgeText: "#065F46",
    cardBg: "#ECFDF5",
    borderColor: "#A7F3D0",
    ctaLabel: "View Earnings",
    Icon: IndianRupee,
  },
  PAYOUT_FAILED: {
    label: "PAYOUT FAILED",
    accentColor: "#DC2626",
    badgeBg: "#FEE2E2",
    badgeText: "#991B1B",
    cardBg: "#FEF2F2",
    borderColor: "#FECACA",
    ctaLabel: "Fix Bank Details",
    Icon: AlertOctagon,
  },
  PRODUCT_APPROVED: {
    label: "PRODUCT LIVE",
    accentColor: "#10B981",
    badgeBg: "#D1FAE5",
    badgeText: "#065F46",
    cardBg: "#ECFDF5",
    borderColor: "#A7F3D0",
    ctaLabel: "View Catalog",
    Icon: CheckCircle2,
  },
  PRODUCT_REJECTED: {
    label: "LISTING REJECTED",
    accentColor: "#B91C1C",
    badgeBg: "#FEE2E2",
    badgeText: "#7F1D1D",
    cardBg: "#FEF2F2",
    borderColor: "#FCA5A5",
    ctaLabel: "Fix Listing",
    Icon: Ban,
  },
  NEW_REVIEW: {
    label: "NEW REVIEW",
    accentColor: "#B45309",
    badgeBg: "#FEF3C7",
    badgeText: "#78350F",
    cardBg: "#FFFBEB",
    borderColor: "#FDE68A",
    ctaLabel: "Read Review",
    Icon: Star,
  },
  SUPPORT_MESSAGE: {
    label: "SUPPORT REPLY",
    accentColor: "#0284C7",
    badgeBg: "#E0F2FE",
    badgeText: "#075985",
    cardBg: "#F0F9FF",
    borderColor: "#BAE6FD",
    ctaLabel: "Open Support",
    Icon: MessageSquare,
  },
  KYC_STATUS: {
    label: "KYC UPDATE",
    accentColor: "#4F46E5",
    badgeBg: "#E0E7FF",
    badgeText: "#3730A3",
    cardBg: "#EEF2FF",
    borderColor: "#C7D2FE",
    ctaLabel: "View Status",
    Icon: ShieldCheck,
  },
};

const DEFAULT_THEME: BusinessNotificationTheme = {
  label: "STORE UPDATE",
  accentColor: "#003478",
  badgeBg: "#E0E7FF",
  badgeText: "#1E3A8A",
  cardBg: "#FFFFFF",
  borderColor: "#E2E8F0",
  ctaLabel: "Open",
  Icon: Bell,
};

export function getBusinessNotificationTheme(
  notifType?: string,
  legacyType?: string
): BusinessNotificationTheme {
  const key = (notifType || "").toUpperCase().trim();
  if (key && THEMES[key]) return THEMES[key];

  switch (legacyType) {
    case "approval_required":
      return THEMES.PENDING_VENDOR_APPROVAL;
    case "auto_accepted":
      return THEMES.ORDER_AUTO_ACCEPTED;
    case "sla_warning":
      return THEMES.PICKUP_DELAY;
    case "rider_arrived":
      return THEMES.DELIVERY_PARTNER_ASSIGNED;
    case "unacknowledged":
      return THEMES.ORDER_ACCEPT_REMINDER;
    default:
      return DEFAULT_THEME;
  }
}
