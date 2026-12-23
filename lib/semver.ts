export interface AppPlatformConfig {
  latestVersion: string;
  latestVersionCode?: number;
  minSupportedVersion: string;
  minSupportedVersionCode?: number;
  forceUpdate?: boolean;
  storeUrl: string;
  message?: string;
  title?: string;
  releaseNotes?: string[];
}

export interface AppVersionSettings {
  customer: {
    android: AppPlatformConfig;
    ios: AppPlatformConfig;
  };
  business: {
    android: AppPlatformConfig;
    ios: AppPlatformConfig;
  };
}

export const DEFAULT_APP_VERSION_SETTINGS: AppVersionSettings = {
  customer: {
    android: {
      latestVersion: "1.3.1",
      latestVersionCode: 42,
      minSupportedVersion: "1.2.0",
      minSupportedVersionCode: 30,
      forceUpdate: false,
      storeUrl: "https://play.google.com/store/apps/details?id=com.intrihub.app",
      message: "A fresh update of IntriHub is available with high-clarity notification style, live deal countdowns, and performance fixes.",
      title: "New Update Available! 🚀",
      releaseNotes: [
        "Brand-new notification style with deal banners & countdown timers",
        "Faster 1-tap checkout and order tracking deep links",
        "Performance & stability improvements",
      ],
    },
    ios: {
      latestVersion: "1.2.20",
      latestVersionCode: 39,
      minSupportedVersion: "1.2.0",
      minSupportedVersionCode: 30,
      forceUpdate: false,
      storeUrl: "https://apps.apple.com/app/id6470000000",
      message: "Update IntriHub on iOS for enhanced reliability and performance.",
      title: "iOS Update Available! 🍎",
      releaseNotes: ["Bug fixes and security updates", "Smoother navigation"],
    },
  },
  business: {
    android: {
      latestVersion: "1.1.1",
      latestVersionCode: 46,
      minSupportedVersion: "1.0.10",
      minSupportedVersionCode: 25,
      forceUpdate: false,
      storeUrl: "https://play.google.com/store/apps/details?id=com.intrihub.business",
      message: "Update Intrihub Business for instant high-priority order alerts, loud chimes, and smooth order fulfillment.",
      title: "Business Update Available! 📦",
      releaseNotes: [
        "Loud looping siren alert for incoming customer orders",
        "10-minute countdown SLA acceptance timer",
        "Multi-device alert auto-dismissal",
        "Background battery & DND permission checklist",
        "High-priority FCM notification channels",
      ],
    },
    ios: {
      latestVersion: "1.0.35",
      latestVersionCode: 43,
      minSupportedVersion: "1.0.10",
      minSupportedVersionCode: 25,
      forceUpdate: false,
      storeUrl: "https://apps.apple.com/app/id6470000001",
      message: "Update Intrihub Business for updated order workflows and stock sync.",
      title: "Business iOS Update Available! 📦",
      releaseNotes: ["Vendor catalog sync enhancements", "Stability and notification updates"],
    },
  },
};

export function isValidSemver(v?: string | null): boolean {
  if (!v) return false;
  return /^\d+(\.\d+){1,2}$/.test(v.trim());
}

export function compareSemver(v1: string, v2: string): number {
  const p1 = (v1 || "").trim().split(".").map((n) => parseInt(n, 10) || 0);
  const p2 = (v2 || "").trim().split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(p1.length, p2.length);
  for (let i = 0; i < len; i++) {
    const num1 = p1[i] ?? 0;
    const num2 = p2[i] ?? 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}
