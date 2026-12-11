/**
 * IntriHub — Logistics & Delivery Automation Configuration
 *
 * Delhivery is the sole third-party shipping & courier provider.
 * No fallback to external providers is enabled.
 */

export const DELIVERY_CONFIG = {
  // ── SLA Packing Timer ──────────────────────────────────────────────────
  /** Minutes the vendor gets to pack an order after acceptance */
  PACKING_SLA_MINUTES: 10,

  /** Send a "hurry up" push to vendor this many minutes before deadline */
  PACKING_WARNING_MINUTES: 3,

  // ── Sole Courier Provider ──────────────────────────────────────────────
  /** Exclusive third-party shipping provider */
  THIRD_PARTY_PROVIDER: "delhivery" as const,

  // ── Delhivery Pan-India Express & Surface Logistics ────────────────────
  DELHIVERY: {
    ENABLED: true,
    BASE_URL: process.env.DELHIVERY_BASE_URL || "https://track.delhivery.com",
    DEFAULT_SHIPPING_MODE: (process.env.DELHIVERY_SHIPPING_MODE || "Surface") as
      | "Surface"
      | "Express",
    AUTO_ASSIGN_ENABLED: true,
  },

  // ── Geo-Fencing ────────────────────────────────────────────────────────
  GEO_FENCING_ENABLED: true,

  // ── SLA Cron ───────────────────────────────────────────────────────────
  SLA_CRON_INTERVAL_SECONDS: 60,
} as const;
