import { prisma } from "@/lib/prisma";
import { type AppPlatformConfig, type AppVersionSettings, compareSemver, isValidSemver } from "@/lib/semver";

/**
 * Shared engine to resolve app version update policy.
 * Compares both semantic versions (major.minor.patch) and numeric versionCodes.
 * If config is empty/unset, it gracefully returns updateAvailable: false (no false popups).
 */
export async function resolveAppVersionPolicy({
  app,
  platform = "android",
  installedVersion,
  installedVersionCode,
}: {
  app: "customer" | "business";
  platform?: "android" | "ios";
  installedVersion?: string | null;
  installedVersionCode?: number | null;
}) {
  const normPlatform: "android" | "ios" =
    platform.includes("ios") || platform.includes("apple") ? "ios" : "android";
  const normApp: "customer" | "business" =
    app.includes("biz") || app.includes("business") || app.includes("vendor")
      ? "business"
      : "customer";

  // Fetch configuration from StoreSettings in database
  let targetConfig: AppPlatformConfig | null = null;
  try {
    const settings = await prisma.storeSettings.findFirst({
      select: { appVersionConfig: true },
    });
    if (settings?.appVersionConfig) {
      const fullConfig = settings.appVersionConfig as unknown as AppVersionSettings;
      targetConfig = fullConfig?.[normApp]?.[normPlatform] || null;
    }
  } catch (err) {
    console.warn("[resolveAppVersionPolicy] Error reading DB storeSettings:", err);
  }

  // If no DB config exists, do NOT trigger false popups with arbitrary defaults
  if (!targetConfig || !targetConfig.latestVersion) {
    const defaultStoreUrl =
      normPlatform === "ios"
        ? "https://apps.apple.com/app/id6470000000"
        : `https://play.google.com/store/apps/details?id=${normApp === "business" ? "com.intrihub.business" : "com.intrihub.app"}`;

    return {
      success: true,
      app: normApp,
      platform: normPlatform,
      latestVersion: installedVersion || "0.0.0",
      latestVersionCode: installedVersionCode || null,
      minSupportedVersion: installedVersion || "0.0.0",
      minSupportedVersionCode: null,
      forceUpdate: false,
      updateAvailable: false,
      storeUrl: defaultStoreUrl,
      title: "App is Up to Date",
      message: "You are running the latest version of IntriHub.",
      releaseNotes: [],
      installedVersion: installedVersion || null,
      installedVersionCode: installedVersionCode || null,
      timestamp: new Date().toISOString(),
    };
  }

  const latestVersion = targetConfig.latestVersion.trim();
  const latestVersionCode =
    targetConfig.latestVersionCode !== undefined && targetConfig.latestVersionCode !== null
      ? Number(targetConfig.latestVersionCode)
      : null;

  const minSupportedVersion = targetConfig.minSupportedVersion
    ? targetConfig.minSupportedVersion.trim()
    : latestVersion;
  const minSupportedVersionCode =
    targetConfig.minSupportedVersionCode !== undefined && targetConfig.minSupportedVersionCode !== null
      ? Number(targetConfig.minSupportedVersionCode)
      : null;

  const storeUrl =
    targetConfig.storeUrl ||
    (normPlatform === "ios"
      ? "https://apps.apple.com/app/id6470000000"
      : `https://play.google.com/store/apps/details?id=${normApp === "business" ? "com.intrihub.business" : "com.intrihub.app"}`);

  const title =
    targetConfig.title ||
    (normApp === "business" ? "Business Update Available! 📦" : "New Update Available! 🚀");
  const message =
    targetConfig.message ||
    (normApp === "business"
      ? "Update Intrihub Business for instant order alerts, stock sync, and performance stability."
      : "A fresh update of IntriHub is available with faster catalog browsing and smooth checkout.");
  const releaseNotes = Array.isArray(targetConfig.releaseNotes) ? targetConfig.releaseNotes : [];

  // Compare installed vs latest
  let isSemverOutdated = false;
  if (installedVersion && isValidSemver(installedVersion) && isValidSemver(latestVersion)) {
    isSemverOutdated = compareSemver(installedVersion, latestVersion) < 0;
  }

  let isCodeOutdated = false;
  if (
    installedVersionCode !== undefined &&
    installedVersionCode !== null &&
    latestVersionCode !== null &&
    !isNaN(installedVersionCode)
  ) {
    isCodeOutdated = installedVersionCode < latestVersionCode;
  }

  const updateAvailable = isSemverOutdated || isCodeOutdated;

  // Compare installed vs minSupported & forceUpdate flag
  let isSemverBelowMin = false;
  if (installedVersion && isValidSemver(installedVersion) && isValidSemver(minSupportedVersion)) {
    isSemverBelowMin = compareSemver(installedVersion, minSupportedVersion) < 0;
  }

  let isCodeBelowMin = false;
  if (
    installedVersionCode !== undefined &&
    installedVersionCode !== null &&
    minSupportedVersionCode !== null &&
    !isNaN(installedVersionCode)
  ) {
    isCodeBelowMin = installedVersionCode < minSupportedVersionCode;
  }

  const forceUpdate = Boolean(targetConfig.forceUpdate) || isSemverBelowMin || isCodeBelowMin;

  return {
    success: true,
    app: normApp,
    platform: normPlatform,
    latestVersion,
    latestVersionCode,
    minSupportedVersion,
    minSupportedVersionCode,
    forceUpdate,
    updateAvailable,
    storeUrl,
    title,
    message,
    releaseNotes,
    installedVersion: installedVersion || null,
    installedVersionCode: installedVersionCode || null,
    timestamp: new Date().toISOString(),
  };
}
