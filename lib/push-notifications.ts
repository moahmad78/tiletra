import { prisma } from "@/lib/prisma";

export interface ExpoPushPayload {
  to: string | string[];
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: "default" | "order_alert" | string | null;
  priority?: "default" | "normal" | "high";
  badge?: number;
  channelId?: string;
  image?: string | null;
  mutableContent?: boolean;
  userId?: string;
  dataOnly?: boolean;
}

export function buildStandardPushPayload(params: {
  to: string | string[];
  title: string;
  body: string;
  imageUrl?: string | null;
  deepLink?: string;
  channelId?: string;
  sound?: string | null;
  priority?: "default" | "normal" | "high";
  expiresAt?: number;
  countdownEndsAt?: number;
  data?: Record<string, any>;
  userId?: string;
  dataOnly?: boolean;
  badge?: number;
  ctaLabel?: string;
  ctaUrl?: string;
  forceLegacy?: boolean;
}): ExpoPushPayload {
  const resolvedImage = toAbsoluteHttpsUrl(params.imageUrl);
  return {
    to: params.to,
    title: params.title,
    body: params.body,
    sound: params.sound ?? "default",
    priority: params.priority ?? "high",
    channelId: params.channelId,
    image: resolvedImage ?? null,
    mutableContent: Boolean(resolvedImage),
    userId: params.userId,
    badge: params.badge,
    dataOnly: params.dataOnly,
    data: {
      ...(params.data || {}),
      ...(params.deepLink ? { deepLink: params.deepLink } : {}),
      ...(resolvedImage ? { imageUrl: resolvedImage } : {}),
      ...(params.expiresAt ? { expiresAt: params.expiresAt } : {}),
      ...(params.countdownEndsAt ? { countdownEndsAt: params.countdownEndsAt } : {}),
    },
  };
}

/**
 * Resolves any relative or insecure URL to an absolute public HTTPS URL for push payloads.
 * Expo and mobile notification services reject relative URLs (e.g. /uploads/image.webp).
 */
export function toAbsoluteHttpsUrl(url: string | null | undefined): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("http://")) {
    return trimmed.replace(/^http:\/\//, "https://");
  }
  const origin = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "https://intrihub.com"
  ).replace(/\/$/, "");
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const absolute = `${origin}${path}`;
  return absolute.replace(/^http:\/\//, "https://");
}

/**
 * Resolves a device token's application target ('user' vs 'business')
 * using explicit appType if available, or reliably falling back to role and semver appVersion prefix.
 * Customer app: 'user' (version 1.2.x, customer role)
 * Vendor/Business app: 'business' (version 1.0.x, vendor/rider/admin role)
 */
export function resolveTokenAppType(tokenRecord: {
  appType?: string | null;
  role?: string | null;
  appVersion?: string | null;
}): "user" | "business" | "user_qa" {
  if (tokenRecord.appType === "user_qa") return "user_qa";
  if (tokenRecord.appType === "business") return "business";
  if (tokenRecord.appType === "user") return "user";
  const version = (tokenRecord.appVersion || "").trim();
  if (version.startsWith("1.0.")) return "business";
  if (version.startsWith("1.2.")) return "user";
  const role = (tokenRecord.role || "").toLowerCase();
  if (role === "vendor" || role === "rider" || role === "admin" || role === "cpo") return "business";
  return "user";
}

/**
 * Checks if a token record is active and not stale (> 60 days since last seen).
 */
export function isTokenActive(tokenRecord: { lastSeenAt?: Date | string | null }): boolean {
  if (!tokenRecord.lastSeenAt) return true;
  const ageMs = Date.now() - new Date(tokenRecord.lastSeenAt).getTime();
  return ageMs < 60 * 24 * 60 * 60 * 1000; // 60 days
}

// Queue for asynchronous Expo receipt checks
interface PendingReceipt {
  ticketId: string;
  token: string;
  tokenSuffix: string;
  userId?: string;
  enqueuedAt: number;
}
const pendingReceiptsQueue: PendingReceipt[] = [];
const MAX_RECEIPTS_QUEUE = 500;

/**
 * Checks pending Expo push receipts for delivery failures, invalid credentials,
 * or unregistered devices.
 */
export async function checkPendingExpoReceipts(): Promise<void> {
  if (pendingReceiptsQueue.length === 0) return;

  const now = Date.now();
  // Check receipts that are at least 10 seconds old
  const readyToCheck = pendingReceiptsQueue.filter((item) => now - item.enqueuedAt >= 10000);
  if (readyToCheck.length === 0) return;

  // Process in batches of up to 100
  const batch = readyToCheck.slice(0, 100);
  const ticketIds = batch.map((b) => b.ticketId);

  // Remove batch from queue
  ticketIds.forEach((id) => {
    const idx = pendingReceiptsQueue.findIndex((item) => item.ticketId === id);
    if (idx !== -1) pendingReceiptsQueue.splice(idx, 1);
  });

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };
    if (process.env.EXPO_ACCESS_TOKEN) {
      headers["Authorization"] = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    }

    const res = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
      method: "POST",
      headers,
      body: JSON.stringify({ ids: ticketIds }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      console.warn("[Expo Push Receipts] Failed to fetch receipts status:", res.status);
      return;
    }

    const json = await res.json();
    const receipts = json.data || {};

    for (const item of batch) {
      const receipt = receipts[item.ticketId];
      if (!receipt) continue;

      if (receipt.status === "error") {
        const errType = receipt.details?.error || receipt.message || "UnknownReceiptError";
        console.error(
          `[Expo Push Receipt Error] ticketId=${item.ticketId} userId=${item.userId || "unknown"} token=...${item.tokenSuffix} error=${errType} message=${receipt.message}`
        );

        if (errType === "InvalidCredentials") {
          console.error(
            "🚨 [Expo Push FATAL] InvalidCredentials: Check FCM V1 Service Account key in expo.dev dashboard!"
          );
        } else if (errType === "MismatchSenderId") {
          console.error(
            "🚨 [Expo Push FATAL] MismatchSenderId: Project FCM credentials do not match google-services.json!"
          );
        } else if (errType === "DeviceNotRegistered") {
          console.warn(`[Expo Push] DeviceNotRegistered for token ending in ...${item.tokenSuffix}. Deactivating exact token.`);
          if (item.token) {
            await prisma.deviceToken
              .updateMany({
                where: { token: item.token, isActive: true },
                data: { isActive: false },
              })
              .catch((err: any) => console.warn("[Expo Push] Failed to deactivate dead token:", err));
          }
        }
      } else if (receipt.status === "ok") {
        console.log(`[Expo Push Receipt OK] ticketId=${item.ticketId} token=...${item.tokenSuffix}`);
      }
    }
  } catch (receiptErr) {
    console.warn("[Expo Push Receipts Check Error]", receiptErr);
  }
}

/**
 * iPhone plays only wav files that ship inside the app, never mp3. The order ring there is a
 * longer copy, because an iPhone plays the sound once and stops.
 */
export function iosPushSound(sound: string | null | undefined): string {
  if (!sound) return "default";
  if (sound === "ring.mp3") return "order_ring.wav";
  return sound.replace(/\.mp3$/, ".wav");
}

/** Which of these push tokens belong to an iPhone. */
async function findIosTokens(tokens: string[]): Promise<Set<string>> {
  try {
    const rows = await prisma.deviceToken.findMany({
      where: { token: { in: tokens }, platform: "ios" },
      select: { token: true },
    });
    return new Set(rows.map((r) => r.token));
  } catch (err) {
    console.warn("[Expo Push] Could not read device platforms:", err);
    return new Set();
  }
}

/**
 * Sends a push notification payload directly to Expo's Push API endpoint.
 * Works across foreground, background, locked and killed app states.
 */
export async function sendExpoPushNotification(payload: ExpoPushPayload): Promise<{
  success: boolean;
  ticket?: any;
  error?: string;
}> {
  try {
    const pushTokens = Array.isArray(payload.to) ? payload.to : [payload.to];
    const validTokens = pushTokens.filter(
      (t) => typeof t === "string" && (t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["))
    );

    if (validTokens.length === 0) {
      return { success: false, error: "No valid Expo push tokens provided" };
    }

    // Resolve image to absolute HTTPS URL if present in payload or data
    const rawImage =
      payload.image ||
      (payload.data?.imageUrl as string | undefined) ||
      (payload.data?.bannerUrl as string | undefined);
    const resolvedImage = toAbsoluteHttpsUrl(rawImage);

    const iosTokens = await findIosTokens(validTokens);

    // Standardized payload format for every push
    const messages = validTokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      sound: iosTokens.has(to) ? iosPushSound(payload.sound) : payload.sound || "default",
      // A new order also shows on an iPhone that is in Focus or Do Not Disturb.
      ...(iosTokens.has(to) && payload.sound === "ring.mp3" ? { interruptionLevel: "time-sensitive" } : {}),
      priority: payload.priority || "high",
      channelId: payload.channelId || "orders_high_importance",
      data: {
        ...(payload.data || {}),
        type: payload.data?.type || "GENERAL",
        orderId: payload.data?.orderId,
        ...(resolvedImage ? { imageUrl: resolvedImage } : {}),
      },
      // Expo reads the picture from richContent.image (Android shows it as the big image).
      ...(resolvedImage ? { image: resolvedImage, richContent: { image: resolvedImage } } : {}),
      ...(payload.mutableContent !== undefined
        ? { mutableContent: payload.mutableContent }
        : resolvedImage
        ? { mutableContent: true }
        : {}),
    }));

    const headers: Record<string, string> = {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    };

    if (process.env.EXPO_ACCESS_TOKEN) {
      headers["Authorization"] = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    }

    // Expo accepts at most 100 messages per request: send in chunks, and retry a chunk once
    // on a network error, 429 or 5xx so a brief outage does not drop an order alert.
    const allTickets: any[] = [];
    let anyHttpOk = false;
    for (let start = 0; start < messages.length; start += 100) {
      const chunk = messages.slice(start, start + 100);
      let chunkTickets: any[] | null = null;
      for (let attempt = 1; attempt <= 2 && chunkTickets === null; attempt++) {
        try {
          const res = await fetch("https://exp.host/--/api/v2/push/send", {
            method: "POST",
            headers,
            body: JSON.stringify(chunk),
            signal: AbortSignal.timeout(8000),
          });
          if ((res.status === 429 || res.status >= 500) && attempt === 1) {
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          const json = await res.json().catch(() => ({}));
          if (res.ok) anyHttpOk = true;
          const data = json?.data;
          chunkTickets = Array.isArray(data) ? data : data ? [data] : chunk.map(() => ({ status: "error", message: json?.errors?.[0]?.message || `HTTP ${res.status}` }));
        } catch (fetchErr: any) {
          if (attempt === 2) {
            chunkTickets = chunk.map(() => ({ status: "error", message: fetchErr?.message || "Network error" }));
          } else {
            await new Promise((r) => setTimeout(r, 800));
          }
        }
      }
      allTickets.push(...(chunkTickets || []));
    }
    const responseData = { data: allTickets };

    // Process tickets and handle error details
    if (responseData && responseData.data) {
      const tickets = Array.isArray(responseData.data) ? responseData.data : [responseData.data];

      for (let i = 0; i < tickets.length; i++) {
        const ticket = tickets[i];
        const targetToken = validTokens[i] || "";
        const tokenSuffix = targetToken.slice(-6);

        if (ticket.status === "ok") {
          if (ticket.id && pendingReceiptsQueue.length < MAX_RECEIPTS_QUEUE) {
            pendingReceiptsQueue.push({
              ticketId: ticket.id,
              token: targetToken,
              tokenSuffix,
              userId: payload.userId,
              enqueuedAt: Date.now(),
            });
          }
        } else if (ticket.status === "error") {
          const errorCode = ticket.details?.error || "UNKNOWN_ERROR";
          console.error(
            `[Expo Push Error] userId=${payload.userId || "unknown"} token=...${tokenSuffix} message=${ticket.message} details.error=${errorCode}`
          );

          // Clean up unregistered device tokens immediately
          if (errorCode === "DeviceNotRegistered" && targetToken) {
            try {
              await deleteDeadPushToken(targetToken);
              console.log(`[Expo Push] Deleted unregistered token ending in ...${tokenSuffix}`);
            } catch (delErr) {
              console.warn("[Expo Push] Failed to delete dead token:", delErr);
            }
          }
        }
      }
    }

    // Lazy check previous receipts
    checkPendingExpoReceipts().catch(() => {});

    // Success only when at least one device ticket was accepted by Expo.
    const okCount = allTickets.filter((t) => t?.status === "ok").length;
    return {
      success: okCount > 0,
      ticket: responseData,
      ...(okCount === 0 ? { error: anyHttpOk ? "Expo rejected every push ticket" : "Expo push request failed" } : {}),
    };
  } catch (error: any) {
    console.error("[Expo Push Notification Error]", error);
    return { success: false, error: error?.message || "Failed to send push notification" };
  }
}

/**
 * Removes a dead / unregistered push token from all database tables.
 */
async function deleteDeadPushToken(token: string): Promise<void> {
  await Promise.allSettled([
    prisma.deviceToken.deleteMany({ where: { token } }),
    (prisma as any).mobilePushToken.deleteMany({ where: { token } }),
    (prisma as any).user.updateMany({
      where: { pushToken: token },
      data: { pushToken: null },
    }),
  ]);
}

/**
 * Registers an Expo push token against a verified user ID and role in PostgreSQL.
 * Upserts DeviceToken and MobilePushToken, and sets User.pushToken.
 */
export async function registerPushToken(params: {
  userId: string;
  role?: string;
  token: string;
  platform?: string;
  appVersion?: string;
  deviceId?: string;
  appType?: string;
}) {
  try {
    const { userId, role = "customer", token, platform = "android", appVersion, deviceId } = params;
    if (!userId) {
      return { success: false, error: "User ID is required" };
    }

    const cleanToken = String(token || "").trim();
    if (!cleanToken || (!cleanToken.startsWith("ExponentPushToken[") && !cleanToken.startsWith("ExpoPushToken["))) {
      return { success: false, error: "Invalid Expo push token format" };
    }

    // 1. DeviceToken is the single source of truth for all push tokens.
    // Writes to legacy tables (MobilePushToken and User.pushToken) are stopped.
    // Legacy tables remain strictly read-only for fallback / migration purposes.
    const appType =
      params.appType || (role === "vendor" || role === "rider" || role === "admin" || role === "cpo" ? "business" : "user");

    const deviceToken = await prisma.deviceToken.upsert({
      where: { token: cleanToken },
      update: {
        userId,
        role,
        platform,
        appType,
        appVersion: appVersion || null,
        isActive: true,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        role,
        platform,
        appType,
        token: cleanToken,
        appVersion: appVersion || null,
        isActive: true,
        lastSeenAt: new Date(),
      },
    });

    return { success: true, deviceToken };
  } catch (error: any) {
    console.error("[Register Push Token Error]", error);
    return { success: false, error: error?.message };
  }
}

/**
 * Unregisters a push token on user logout.
 */
export async function unregisterPushToken(params: { userId: string; token: string }) {
  try {
    const { userId, token } = params;
    const cleanToken = String(token || "").trim();
    if (!cleanToken) return { success: true };

    await Promise.allSettled([
      prisma.deviceToken.deleteMany({
        where: { userId, token: cleanToken },
      }),
      (prisma as any).mobilePushToken.deleteMany({
        where: { userId, token: cleanToken },
      }),
      (prisma as any).user.updateMany({
        where: { id: userId, pushToken: cleanToken },
        data: { pushToken: null },
      }),
    ]);

    return { success: true };
  } catch (error: any) {
    console.warn("[Unregister Push Token Error]", error);
    return { success: false, error: error?.message };
  }
}

/**
 * Dispatches a push notification to all Super Admin devices using DeviceToken table.
 */
export async function notifyAdminPush(params: {
  title: string;
  body: string;
  data?: Record<string, any>;
}) {
  try {
    const records = await prisma.deviceToken.findMany({
      where: {
        role: { in: ["admin", "superadmin", "cpo"] },
        isActive: true,
        appType: { not: "user_qa" },
      },
      select: { token: true, userId: true },
    });

    const tokens = records.map((r) => r.token);
    if (tokens.length > 0) {
      await sendExpoPushNotification({
        to: tokens,
        title: params.title,
        body: params.body,
        sound: "default",
        priority: "high",
        channelId: "orders_high_importance",
        data: {
          ...params.data,
          type: params.data?.type || "ADMIN_ALERT",
        },
      });
    }
  } catch (e) {
    console.error("notifyAdminPush error:", e);
  }
}

/**
 * Dispatches a push notification to a specific Vendor's registered devices.
 * Supports loud ringing chime for manual approval and quick success chime for auto-accepted orders.
 */
export async function notifyVendorPush(params: {
  vendorId?: string;
  userId?: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  isNewOrder?: boolean;
  orderId?: string;
  totalAmount?: number;
  customerArea?: string;
  isAutoAccepted?: boolean;
  requiresManualApproval?: boolean;
}) {
  try {
    let targetUserId = params.userId;
    let targetVendorId = params.vendorId;

    if (!targetUserId && targetVendorId) {
      const vendor = await prisma.vendor.findUnique({
        where: { id: targetVendorId },
        select: { ownerId: true },
      });
      targetUserId = vendor?.ownerId || undefined;
    } else if (targetUserId && !targetVendorId) {
      const vendor = await prisma.vendor.findFirst({
        where: { ownerId: targetUserId },
        select: { id: true },
      });
      targetVendorId = vendor?.id || undefined;
    }

    if (!targetUserId) return;

    // 1. If it's a new order alert, dispatch VoIP push for iOS CallKit
    if ((params.isNewOrder || params.requiresManualApproval) && targetVendorId) {
      try {
        const { sendVoipPushToVendor } = await import("@/lib/voip-push-service");
        await sendVoipPushToVendor({
          vendorId: targetVendorId,
          orderId: params.orderId || params.data?.orderId || "new_order",
          splitId: params.data?.splitId,
          totalAmount: params.totalAmount || params.data?.amount || 0,
          customerArea: params.customerArea || params.data?.customerArea || "Customer Area",
        });
      } catch (voipErr) {
        console.error("[notifyVendorPush] VoIP dispatch error:", voipErr);
      }
    }

    // 2. Delegate to unified notification service (pure data-only *_ring_v2 / new_order_ring_v3 + item image + Inbox)
    const { notify } = await import("@/lib/notifications/service");
    const resolvedOrderId = params.orderId || params.data?.orderId;
    const notifType = params.isAutoAccepted ? "ORDER_AUTO_ACCEPTED" : "ORDER_NEW";

    await notify({
      type: notifType as any,
      userId: targetUserId,
      vendorId: targetVendorId,
      orderId: resolvedOrderId ? String(resolvedOrderId) : undefined,
      title: params.title,
      body: params.body,
      deepLink: `intrihub-biz://order/${resolvedOrderId || ""}`,
      ignoreQuietHours: true,
      ignoreFrequencyCap: true,
      targetAppType: "business",
      data: {
        ...(params.data || {}),
        type: params.isAutoAccepted
          ? "ORDER_AUTO_ACCEPTED"
          : params.requiresManualApproval
          ? "PENDING_VENDOR_APPROVAL"
          : params.data?.type || "ORDER_NEW",
        orderId: resolvedOrderId,
        isNewOrder: params.isNewOrder ?? true,
        isAutoAccepted: params.isAutoAccepted,
        requiresManualApproval: params.requiresManualApproval,
        totalAmount: params.totalAmount,
        amount: params.totalAmount ?? params.data?.amount,
        screen: "/(vendor)/orders",
      },
    });
  } catch (e) {
    console.error("notifyVendorPush error:", e);
  }
}

/**
 * Dispatches a push notification to a specific customer / user ID using User, DeviceToken, and MobilePushToken tables.
 */
export async function sendPushToUser(
  userId: string,
  payload: {
    title: string;
    body: string;
    data?: Record<string, any>;
    sound?: string;
    channelId?: string;
    priority?: "default" | "normal" | "high";
  }
) {
  try {
    if (!userId) return;

    // 1. Fetch customer tokens (Primary: DeviceToken with appType: 'user' & active)
    const deviceTokens = await prisma.deviceToken.findMany({
      where: { userId, isActive: true },
      select: { token: true, role: true, appType: true, appVersion: true, lastSeenAt: true },
    });

    // Filter strictly for customer user appType and non-stale (<60 days)
    const activeUserTokens = deviceTokens.filter((r: any) => {
      const isUser = resolveTokenAppType(r) === "user";
      const active = isTokenActive(r);
      return isUser && active;
    });

    let rawTokens: string[] = activeUserTokens.map((r: { token: string }) => r.token);

    // Fallback migration read: If no active user tokens found in DeviceToken, check legacy tables
    if (rawTokens.length === 0) {
      const [mobilePushTokens, userRecord] = await Promise.all([
        (prisma as any).mobilePushToken.findMany({
          where: { userId },
          select: { token: true },
        }),
        (prisma as any).user.findUnique({
          where: { id: userId },
          select: { pushToken: true },
        }),
      ]);
      rawTokens = [
        ...(userRecord?.pushToken ? [userRecord.pushToken] : []),
        ...mobilePushTokens.map((r: { token: string }) => r.token),
      ];
    }

    const tokens = Array.from(new Set(rawTokens)).filter(
      (t) => typeof t === "string" && (t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["))
    );

    if (tokens.length > 0) {
      await sendExpoPushNotification({
        to: tokens,
        userId,
        title: payload.title,
        body: payload.body,
        data: {
          ...payload.data,
          type: payload.data?.type || "CUSTOMER_ALERT",
          orderId: payload.data?.orderId,
        },
        sound: payload.sound || "default",
        channelId: payload.channelId || "orders_high_importance",
        priority: payload.priority || "high",
      });

      try {
        await prisma.notificationLog.create({
          data: {
            userId,
            recipient: tokens[0],
            type: payload.data?.type || "CUSTOMER_ALERT",
            platform: tokens.length > 1 ? "multiple" : "android",
            status: "sent",
            payload: {
              title: payload.title,
              body: payload.body,
              channelId: payload.channelId || "orders_high_importance",
              orderId: payload.data?.orderId,
            },
          },
        });
      } catch (logErr) {
        console.warn("[sendPushToUser] Failed to write NotificationLog:", logErr);
      }
    }
  } catch (e) {
    console.error("sendPushToUser error:", e);
  }
}

/**
 * Multilingual order lifecycle push templates.
 * Supports en (English), hi (Hindi), and kn (Kannada) with automatic English fallback.
 */
const ORDER_STATUS_I18N = {
  CONFIRMED: {
    en: {
      title: "Order Confirmed ✅",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `Order #${c.orderId}${c.totalFormatted} is confirmed and the store has started preparing it.`,
    },
    hi: {
      title: "ऑर्डर कन्फर्म हो गया ⚡",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ऑर्डर #${c.orderId}${c.totalFormatted} कन्फर्म हो गया है और तैयारी शुरू हो चुकी है!`,
    },
    kn: {
      title: "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ ⚡",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ಆರ್ಡರ್ #${c.orderId}${c.totalFormatted} ಯಶಸ್ವಿಯಾಗಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ ಮತ್ತು ಪ್ರಕ್ರಿಯೆ ಆರಂಭವಾಗಿದೆ!`,
    },
  },
  PACKED: {
    en: {
      title: "Order Packed 📦",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `Your order #${c.orderId} is packed and ready for courier pickup!`,
    },
    hi: {
      title: "ऑर्डर पैक हो गया 📦",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `आपका ऑर्डर #${c.orderId} पैक हो चुका है और कूरियर पिकअप के लिए तैयार है!`,
    },
    kn: {
      title: "ಆರ್ಡರ್ ಪ್ಯಾಕ್ ಮಾಡಲಾಗಿದೆ 📦",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ನಿಮ್ಮ ಆರ್ಡರ್ #${c.orderId} ಪ್ಯಾಕ್ ಮಾಡಲಾಗಿದ್ದು, ಕೊರಿಯರ್ ಪಿಕಪ್‌ಗೆ ಸಿದ್ಧವಾಗಿದೆ!`,
    },
  },
  DISPATCHED: {
    en: {
      title: "Out for Delivery 🚚",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `Order #${c.orderId} is on the way to your delivery address${c.courierInfo}${c.trackingInfo}.`,
    },
    hi: {
      title: "डिलीवरी के लिए निकल चुका है 🚚",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ऑर्डर #${c.orderId} आपके पते पर डिलीवरी के लिए रास्ते में है${c.courierInfo}${c.trackingInfo}।`,
    },
    kn: {
      title: "ಡೆಲಿವರಿಗೆ ಹೊರಟಿದೆ 🚚",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ಆರ್ಡರ್ #${c.orderId} ನಿಮ್ಮ ವಿಳಾಸಕ್ಕೆ ತಲುಪಿಸಲು ಹೊರಟಿದೆ${c.courierInfo}${c.trackingInfo}.`,
    },
  },
  DELIVERED: {
    en: {
      title: "Order Delivered 🎉",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `Order #${c.orderId} has been successfully delivered. Thank you for choosing IntriHub!`,
    },
    hi: {
      title: "ऑर्डर डिलीवर हो गया 🎉",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ऑर्डर #${c.orderId} सफलतापूर्वक डिलीवर हो चुका है। IntriHub चुनने के लिए धन्यवाद!`,
    },
    kn: {
      title: "ಆರ್ಡರ್ ಡೆಲಿವರಿ ಮಾಡಲಾಗಿದೆ 🎉",
      getBody: (c: { orderId: string; totalFormatted: string; courierInfo: string; trackingInfo: string }) =>
        `ಆರ್ಡರ್ #${c.orderId} ಯಶಸ್ವಿಯಾಗಿ ತಲುಪಿಸಲಾಗಿದೆ. IntriHub ಆಯ್ಕೆ ಮಾಡಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು!`,
    },
  },
};

/**
 * Flipkart/Zomato style Real-Time Status Push Notifications dispatched to Customer:
 * 1. "Order Auto-Confirmed"
 * 2. "Order Packed"
 * 3. "Out for Delivery"
 * 4. "Delivered"
 *
 * Localized dynamically using User.language (en / hi / kn) with English fallback.
 */
export type CustomerOrderStage = "CONFIRMED" | "PACKED" | "DISPATCHED" | "DELIVERED" | "CANCELLED";

/** Placeholder addresses saved when the customer gave no email: never send mail to these. */
function isRealCustomerEmail(email?: string | null): email is string {
  const e = (email || "").trim().toLowerCase();
  if (!e || !e.includes("@")) return false;
  if (e.endsWith(".local") || e.endsWith("@example.com")) return false;
  if (e === "customer@intrihub.com" || e === "guest@intrihub.com" || e === "noreply@intrihub.com") return false;
  return true;
}

const CANCELLED_I18N = {
  en: { title: "Order Cancelled ❌", body: (id: string, reason: string) => `Your order #${id} has been cancelled.${reason} If you paid online, the refund goes back to your original payment method.` },
  hi: { title: "ऑर्डर कैंसिल हो गया ❌", body: (id: string, reason: string) => `आपका ऑर्डर #${id} कैंसिल हो गया है।${reason} ऑनलाइन पेमेंट किया था तो रिफंड उसी पेमेंट मेथड में वापस आएगा।` },
  kn: { title: "ಆರ್ಡರ್ ರದ್ದಾಗಿದೆ ❌", body: (id: string, reason: string) => `ನಿಮ್ಮ ಆರ್ಡರ್ #${id} ರದ್ದುಗೊಂಡಿದೆ.${reason} ಆನ್‌ಲೈನ್ ಪಾವತಿ ಮಾಡಿದ್ದರೆ ಹಣ ಅದೇ ಪಾವತಿ ವಿಧಾನಕ್ಕೆ ವಾಪಸ್ ಬರುತ್ತದೆ.` },
};

/**
 * Tells the customer about an order stage on every channel they can be reached on:
 * app push + in-app inbox (registered users) and email + WhatsApp (everyone, guests included).
 * Callers decide WHEN (see lib/order-status-notify.ts, which only calls this when the stage
 * really advances), so this function never repeats a stage on its own.
 */
export async function sendCustomerOrderStatusPush(
  userId: string | null | undefined,
  orderId: string,
  status: CustomerOrderStage,
  extra?: {
    total?: number;
    courierName?: string;
    trackingNumber?: string;
    itemsCount?: number;
    reason?: string;
    /** The caller already wrote an in-app inbox row for this event. */
    skipInApp?: boolean;
  }
) {
  const order = await prisma.order
    .findUnique({
      where: { id: orderId },
      select: {
        userId: true,
        customerEmail: true,
        customerPhone: true,
        customerName: true,
        total: true,
        courierName: true,
        trackingNumber: true,
        estimatedDelivery: true,
        user: { select: { phone: true, email: true, language: true } },
        items: {
          select: { productName: true, boxQuantity: true, totalPrice: true },
          take: 5,
        },
      },
    })
    .catch((err) => {
      console.warn("[sendCustomerOrderStatusPush] Order lookup failed:", err);
      return null;
    });

  const resolvedUserId = userId || order?.userId || null;
  const isRegisteredUser = Boolean(resolvedUserId && !resolvedUserId.startsWith("usr-"));

  // 1. Language preference with English fallback
  let userLang: "en" | "hi" | "kn" = "en";
  const rawLang = (order?.user?.language || "en").toLowerCase();
  if (rawLang === "hi" || rawLang === "kn") userLang = rawLang;

  const total = extra?.total ?? order?.total ?? undefined;
  const totalFormatted = total ? ` (₹${total.toLocaleString("en-IN")})` : "";
  const courierName = extra?.courierName ?? order?.courierName ?? undefined;
  const trackingNumber = extra?.trackingNumber ?? order?.trackingNumber ?? undefined;
  const courierInfo = courierName ? ` via ${courierName}` : "";
  const trackingInfo = trackingNumber ? ` (LR: ${trackingNumber})` : "";

  let title: string;
  let body: string;
  if (status === "CANCELLED") {
    const t = CANCELLED_I18N[userLang] || CANCELLED_I18N.en;
    title = t.title;
    body = t.body(orderId, extra?.reason ? ` ${extra.reason}.` : "");
  } else {
    const templates = ORDER_STATUS_I18N[status];
    const template = templates ? templates[userLang] || templates.en : null;
    title = template?.title || `${status} - Order #${orderId}`;
    body = template
      ? template.getBody({ orderId, totalFormatted, courierInfo, trackingInfo })
      : `Status update on order #${orderId}`;
  }

  const catalogType =
    status === "CONFIRMED"
      ? "ORDER_ACCEPTED"
      : status === "PACKED"
      ? "ORDER_PACKED"
      : status === "DISPATCHED"
      ? "ORDER_DISPATCHED"
      : status === "CANCELLED"
      ? "ORDER_CANCELLED"
      : "ORDER_DELIVERED";

  if (isRegisteredUser && resolvedUserId) {
    // 2. In-app inbox row: shown on the web bell and in the customer app even if push is off.
    if (!extra?.skipInApp) {
      await prisma.notification
        .create({
          data: {
            userId: resolvedUserId,
            title,
            message: body,
            type: status === "CANCELLED" ? "order_cancelled" : "order_update",
            link: `/account/orders`,
          },
        })
        .catch((err) => console.warn("[sendCustomerOrderStatusPush] In-app notification failed:", err));
    }

    // 3. App push (one per order + stage, even if two code paths fire at once)
    try {
      const { notify } = await import("@/lib/notifications/service");
      await notify({
        type: catalogType as any,
        userId: resolvedUserId,
        orderId,
        title,
        body,
        deepLink: `intrihub://order/${orderId}`,
        ignoreQuietHours: true,
        ignoreFrequencyCap: true,
        targetAppType: "user",
        dedupeKey: `order_${orderId}_${status}`.slice(0, 120),
        data: {
          orderId,
          status,
          type: catalogType,
          screen: `/order/${orderId}`,
        },
      });
    } catch (pushErr) {
      console.warn("[sendCustomerOrderStatusPush] Push failed:", pushErr);
    }
  }

  // 4. Email (CONFIRMED, DISPATCHED, DELIVERED, CANCELLED) + WhatsApp (every stage), guests included
  try {
    let invoicePdfAttachment:
      | { filename: string; content: Buffer; contentType: string }
      | undefined;
    let invoicePdfUrl: string | null = null;

    if (status === "DELIVERED") {
      try {
        const { generateOrderInvoicePdfBuffer, getSignedInvoicePdfUrl } = await import(
          "@/lib/invoice-pdf"
        );
        const pdfRes = await generateOrderInvoicePdfBuffer(orderId);
        if (pdfRes?.buffer) {
          invoicePdfAttachment = {
            filename: pdfRes.filename,
            content: pdfRes.buffer,
            contentType: "application/pdf",
          };
        }
        invoicePdfUrl = getSignedInvoicePdfUrl(orderId);
      } catch (pdfErr) {
        console.warn("[sendCustomerOrderStatusPush] Invoice PDF generation failed:", pdfErr);
      }
    }

    if (status !== "PACKED") {
      const recipient = isRealCustomerEmail(order?.customerEmail)
        ? order!.customerEmail!.trim()
        : isRealCustomerEmail(order?.user?.email)
        ? order!.user!.email!.trim()
        : null;
      if (recipient) {
        const { renderOrderStatusEmailHtml } = await import("@/lib/email-templates");
        const { deliverEmail } = await import("@/lib/mail");
        const { subject, html } = renderOrderStatusEmailHtml({
          orderId,
          stage: status,
          customerName: order?.customerName,
          total,
          courierName,
          trackingNumber,
          estimatedDelivery: order?.estimatedDelivery,
          items: order?.items,
        });
        const mailRes = await deliverEmail({
          to: recipient,
          subject,
          html,
          attachments: invoicePdfAttachment ? [invoicePdfAttachment] : undefined,
        });
        if (!mailRes.success) {
          console.warn(`[sendCustomerOrderStatusPush] Email for #${orderId} ${status} failed: ${mailRes.error}`);
        }
      }
    }

    const customerPhone = (order?.customerPhone || order?.user?.phone || "").trim();
    if (customerPhone) {
      const { sendOrderStatusWhatsApp } = await import("@/lib/autobot/whatsapp");
      await sendOrderStatusWhatsApp({
        phone: customerPhone,
        customerName: order?.customerName,
        orderId,
        stage: status,
        total,
        courierName,
        trackingNumber,
        invoicePdfUrl,
        reason: extra?.reason,
      });
    }
  } catch (emailOrWaErr) {
    console.warn("[sendCustomerOrderStatusPush] Order email/WhatsApp send failed:", emailOrWaErr);
  }
}

/**
 * Maintenance sweep: deactivates registered device tokens that have not been seen
 * or active in the last `daysThreshold` days (default 60 days).
 */
export async function deactivateStaleDeviceTokens(daysThreshold = 60): Promise<number> {
  try {
    const cutoff = new Date(Date.now() - daysThreshold * 24 * 60 * 60 * 1000);
    // Execute safe update if isActive column exists in PostgreSQL
    const updatedCount = await prisma
      .$executeRawUnsafe(
        `UPDATE "DeviceToken" SET "isActive" = false WHERE "lastSeenAt" < $1`,
        cutoff
      )
      .catch(() => 0);

    if (updatedCount > 0) {
      console.log(`[DeviceToken Sweep] Deactivated ${updatedCount} stale tokens older than ${daysThreshold} days.`);
      return updatedCount;
    }

    // Return count of stale tokens in database
    const staleCount = await prisma.deviceToken.count({
      where: {
        lastSeenAt: { lt: cutoff },
      },
    });
    return staleCount;
  } catch (err) {
    console.warn("[DeviceToken Sweep] Error deactivating stale tokens:", err);
    return 0;
  }
}
