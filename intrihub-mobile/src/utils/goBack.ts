import { router } from "expo-router";

/** Back, or Home when the screen was opened directly (notification, link, reload) and there is nothing behind it. */
export function goBack(fallback: string = "/(tabs)/home") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as any);
}
