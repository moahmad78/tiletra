import { useEffect, useRef } from "react";
import { Platform, Linking, AppState, AppStateStatus } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { handleWhitelistedDeepLink } from "../utils/deepLinkRouter";
import { registerPushToken } from "../api/push";
import { useAuthStore } from "../store/authStore";

// Check if running inside Expo Go
const isExpoGo =
  Constants.appOwnership === "expo" ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let Notifications: typeof import("expo-notifications") | null = null;
let cachedCustomerPushToken: string | null = null;

if (!isExpoGo && Platform.OS !== "web") {
  try {
    Notifications = require("expo-notifications");
    Notifications?.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (err) {
    console.warn("[PushNotifications] Could not initialize notification handler:", err);
  }
}

/**
 * Unregister push token from backend upon user logout.
 */
export async function unregisterCustomerPushToken(): Promise<void> {
  const token = cachedCustomerPushToken;
  if (!token) return;

  try {
    const { unregisterPushToken } = await import("../api/push");
    await unregisterPushToken(token);
    cachedCustomerPushToken = null;
    console.log("⚡ [PushNotifications] Customer push token unregistered successfully on logout");
  } catch (err: any) {
    console.warn("⚠️ [PushNotifications] Error unregistering customer push token on logout:", err?.message);
  }
}

/**
 * Explicit token registration helper called after successful login and on app launch.
 * Enforces that user is authenticated before sending token to backend.
 */
export async function registerCustomerPushToken(): Promise<string | null> {
  if (Platform.OS === "web" || isExpoGo || !Notifications) {
    return null;
  }

  const user = useAuthStore.getState().user;
  if (!user?.id) {
    // Never attempt remote registration while unauthenticated
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      Constants.easConfig?.projectId ||
      "7c786f97-0217-4a68-b51f-14499a3311a2";

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

    if (tokenData?.data) {
      cachedCustomerPushToken = tokenData.data;
      await registerPushToken(tokenData.data, Platform.OS);
      console.log("⚡ [PushNotifications] Customer push token registered:", tokenData.data.slice(-6));
      return tokenData.data;
    }
  } catch (err: any) {
    console.warn("[PushNotifications] Failed to register customer push token:", err?.message);
  }

  return null;
}

const handledTapKeys = new Set<string>();
let pendingAuthTap: {
  dedupeKey: string;
  logId?: string;
  inAppNotificationId?: string;
  deepLinkTarget: string;
} | null = null;

function extractNotificationUrlParams(url: string): {
  logId?: string;
  inAppNotificationId?: string;
  isOAuthCallback: boolean;
} {
  try {
    const qIdx = url.indexOf("?");
    if (qIdx === -1) {
      return { isOAuthCallback: /\/\/oauth(?:[/?#]|$)/i.test(url) };
    }
    const params = new URLSearchParams(url.slice(qIdx + 1));
    const isOAuthCallback =
      /\/\/oauth(?:[/?#]|$)/i.test(url) ||
      params.has("accessToken") ||
      params.has("refreshToken");
    const logId = params.get("notifLogId") || params.get("logId") || undefined;
    const inAppNotificationId = params.get("inAppNotificationId") || undefined;
    return { logId, inAppNotificationId, isOAuthCallback };
  } catch {
    return { isOAuthCallback: false };
  }
}

function dispatchNotificationTap(tap: {
  dedupeKey: string;
  logId?: string;
  inAppNotificationId?: string;
  deepLinkTarget: string;
}): void {
  if (handledTapKeys.has(tap.dedupeKey)) {
    return;
  }

  if (!useAuthStore.getState().user?.id) {
    pendingAuthTap = tap;
    return;
  }

  handledTapKeys.add(tap.dedupeKey);
  if (handledTapKeys.size > 100) {
    const first = handledTapKeys.values().next().value;
    if (first) handledTapKeys.delete(first);
  }

  if (tap.logId || tap.inAppNotificationId) {
    import("../api/client")
      .then(({ apiClient }) => {
        if (tap.logId) {
          apiClient
            .post("/api/mobile/notifications/open", {
              logId: tap.logId,
              ...(tap.inAppNotificationId ? { inAppNotificationId: tap.inAppNotificationId } : {}),
            })
            .catch(() => {});
        } else if (tap.inAppNotificationId) {
          apiClient.patch(`/api/mobile/notifications/${tap.inAppNotificationId}/read`).catch(() => {});
        }
      })
      .catch(() => {});
  }

  handleWhitelistedDeepLink(tap.deepLinkTarget);
}

export function usePushNotifications() {
  const { user } = useAuthStore();
  const notificationListener = useRef<any>(null);
  const responseListener = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS === "web" || isExpoGo || !Notifications) {
      return;
    }

    const notif = Notifications;

    async function initChannels() {
      if (Platform.OS === "android") {
        try {
          const importanceMax = notif.AndroidImportance.MAX;
          const importanceDefault = notif.AndroidImportance.DEFAULT;
          const visibilityPublic = notif.AndroidNotificationVisibility?.PUBLIC ?? 1;

          // Dedicated App Update Channel with official company ringtone
          await notif.setNotificationChannelAsync("app_update_ring_v1", {
            name: "App Updates & Releases",
            description: "IntriHub app update reminders with official ringtone",
            importance: importanceMax,
            vibrationPattern: [0, 350, 200, 350],
            enableVibrate: true,
            lightColor: "#003478",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          // PRD v1 Ringtone-Enabled User Channels (v2)
          await notif.setNotificationChannelAsync("user_success_ring_v2", {
            name: "Order Confirmations & Deliveries",
            description: "Notifications for placed, accepted, and successfully delivered orders",
            importance: importanceMax,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#10B981",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_alert_ring_v2", {
            name: "Order & Payment Alerts",
            description: "Alerts for payment failures, cancellations, delays, and refunds",
            importance: importanceMax,
            vibrationPattern: [0, 500, 250, 500],
            lightColor: "#EF4444",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_arrival_ring_v2", {
            name: "Delivery Partner Arriving",
            description: "Live tracking alerts when partner is out for delivery or arriving soon",
            importance: importanceMax,
            vibrationPattern: [0, 300, 150, 300],
            lightColor: "#F26522",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_promo_ring_v2", {
            name: "Discounts & Exclusive Offers",
            description: "Personalized promotions, price drops, and cart reminders",
            importance: importanceMax,
            lightColor: "#F26522",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("default_ring_v2", {
            name: "General Updates & Support",
            description: "Support replies, review requests, and account updates",
            importance: importanceMax,
            lightColor: "#6B7280",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          // Legacy v1 Channels kept for compatibility
          await notif.setNotificationChannelAsync("user_success_v1", {
            name: "Order Confirmations & Deliveries (Legacy)",
            importance: importanceMax,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#10B981",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_alert_v1", {
            name: "Order & Payment Alerts (Legacy)",
            importance: importanceMax,
            vibrationPattern: [0, 500, 250, 500],
            lightColor: "#EF4444",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_arrival_v1", {
            name: "Delivery Partner Arriving (Legacy)",
            importance: importanceMax,
            vibrationPattern: [0, 300, 150, 300],
            lightColor: "#F26522",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("user_promo_v1", {
            name: "Discounts & Exclusive Offers (Legacy)",
            importance: importanceMax,
            lightColor: "#F26522",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("default_v1", {
            name: "General Updates & Support (Legacy)",
            importance: importanceMax,
            lightColor: "#6B7280",
            sound: "ring.mp3",
            lockscreenVisibility: visibilityPublic,
          });

          // Legacy Channels for compatibility
          await notif.setNotificationChannelAsync("orders_high_importance", {
            name: "Order Updates",
            importance: importanceMax,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#F26522",
            sound: "default",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("reminders_default", {
            name: "Cart Reminders",
            importance: importanceDefault,
            vibrationPattern: [0, 250, 250],
            lightColor: "#F26522",
            sound: "default",
            lockscreenVisibility: visibilityPublic,
          });

          await notif.setNotificationChannelAsync("offers_default", {
            name: "Exclusive Offers & Discounts",
            importance: importanceDefault,
            vibrationPattern: [0, 250],
            lightColor: "#F26522",
            sound: "default",
          });
        } catch (e) {
          console.warn("[PushNotifications] Channel setup error:", e);
        }
      }
    }

    initChannels();

    // Register token if user is authenticated and flush any queued notification tap
    if (user?.id) {
      registerCustomerPushToken().catch(() => {});
      if (pendingAuthTap) {
        const queued = pendingAuthTap;
        pendingAuthTap = null;
        dispatchNotificationTap(queued);
      }
    }

    // Re-register when app comes back to foreground
    const appStateSub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active" && useAuthStore.getState().user?.id) {
        registerCustomerPushToken().catch(() => {});
      }
    });

    const handleNotificationResponse = (response: any) => {
      try {
        const data = response?.notification?.request?.content?.data;
        const logId = data?.logId || data?.notificationId;
        const inAppNotificationId = data?.inAppNotificationId;

        const deepLinkTarget =
          data?.target ||
          data?.deepLink ||
          data?.ctaUrl ||
          (data?.storeUrl ? data.storeUrl : null) ||
          (data?.type === "app_update" ? "market://details?id=com.intrihub.app" : null) ||
          (data?.orderId ? `order:${data.orderId}` : null) ||
          (data?.productId ? `product:${data.productId}` : null) ||
          data?.screen ||
          "/";

        const dedupeKey = String(
          logId || inAppNotificationId || response?.notification?.request?.identifier || deepLinkTarget
        );

        dispatchNotificationTap({
          dedupeKey,
          logId,
          inAppNotificationId,
          deepLinkTarget,
        });
      } catch (e) {
        console.warn("[PushNotifications] Error handling notification response:", e);
      }
    };

    const handleIncomingUrl = (url: string | null | undefined) => {
      if (!url) return;
      const { logId, inAppNotificationId, isOAuthCallback } = extractNotificationUrlParams(url);
      if (isOAuthCallback) return;
      if (!logId && !inAppNotificationId && !/^(intrihub|intrihub-qa):\/\//i.test(url)) return;

      const dedupeKey = String(logId || inAppNotificationId || url);
      dispatchNotificationTap({
        dedupeKey,
        logId,
        inAppNotificationId,
        deepLinkTarget: url,
      });
    };

    const urlSub = Linking.addEventListener("url", (event) => {
      handleIncomingUrl(event?.url);
    });

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (initialUrl) handleIncomingUrl(initialUrl);
      })
      .catch(() => {});

    try {
      notificationListener.current = notif.addNotificationReceivedListener((notification: any) => {
        console.log("Customer foreground push notification received:", notification);
      });

      responseListener.current = notif.addNotificationResponseReceivedListener(handleNotificationResponse);

      // Handle cold-start tap when customer app was killed
      notif.getLastNotificationResponseAsync()
        .then((lastResponse: any) => {
          if (lastResponse) {
            console.log("⚡ [PushNotifications] Cold start tap detected:", lastResponse);
            handleNotificationResponse(lastResponse);
          }
        })
        .catch((err: any) => console.warn("Failed to check customer last notification response:", err));
    } catch (err) {
      console.warn("[PushNotifications] Could not attach notification listeners:", err);
    }

    return () => {
      appStateSub.remove();
      urlSub.remove();
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [user?.id]);
}
