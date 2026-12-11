import { resolveDeepLinkRoute } from "../src/utils/deepLinkRouter";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    if (!path) return "/(tabs)/home";
    const lower = path.toLowerCase();
    if (
      lower.includes("oauth") ||
      lower.includes("checkout") ||
      lower.includes("notification-settings") ||
      lower.includes("privacy") ||
      lower.includes("support") ||
      lower.includes("terms")
    ) {
      return path;
    }

    const resolved = resolveDeepLinkRoute(path);
    if (resolved && resolved !== "/") {
      return resolved;
    }

    return path;
  } catch {
    return "/(tabs)/home";
  }
}
