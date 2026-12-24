import { goBack } from "../src/utils/goBack";
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Animated,
  PanResponder,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ArrowUpRight,
  Trash2,
  Package,
  CheckCircle2,
  Box,
  Truck,
  Navigation,
  Clock,
  CalendarCheck,
  AlarmClock,
  AlertOctagon,
  XCircle,
  Timer,
  RotateCcw,
  BadgeCheck,
  CornerDownLeft,
  Tag,
  ShoppingBag,
  TrendingDown,
  PackageCheck,
  Ticket,
  Layers,
  Star,
  MessageSquare,
  ShieldCheck,
} from "lucide-react-native";
import { useNotificationStore } from "../src/store/notificationStore";
import { AppNotification } from "../src/types";
import { COLORS, SPACING, SHADOWS } from "../src/constants/theme";
import { getImageUrl } from "../src/constants/config";
import {
  resolveNotificationTheme,
  NotificationIconName,
} from "../src/utils/notificationThemes";
import { useTranslation } from "../src/store/i18nStore";

type FilterKey = "all" | "orders" | "alerts" | "offers" | "account";

const LUCIDE_ICON_MAP: Record<NotificationIconName, React.ComponentType<any>> = {
  Package,
  CheckCircle2,
  Box,
  Truck,
  Navigation,
  Clock,
  CheckCheck,
  CalendarCheck,
  AlarmClock,
  AlertOctagon,
  XCircle,
  Timer,
  RotateCcw,
  BadgeCheck,
  CornerDownLeft,
  Tag,
  ShoppingBag,
  TrendingDown,
  PackageCheck,
  Ticket,
  Layers,
  Star,
  MessageSquare,
  ShieldCheck,
};

function formatRelativeTime(dateString: string): string {
  try {
    const now = new Date();
    const date = new Date(dateString);
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMinutes < 1) return "Just now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  } catch {
    return "Recently";
  }
}

function ModernNotificationCard({
  item,
  onPress,
}: {
  item: AppNotification;
  onPress: () => void;
}) {
  const theme = resolveNotificationTheme(item);
  const imageUri = item.image ? getImageUrl(item.image) : null;
  const IconComponent = LUCIDE_ICON_MAP[theme.iconName] || ShieldCheck;

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      style={[
        styles.cardShell,
        {
          backgroundColor: theme.cardBg,
          borderColor: item.isRead ? theme.borderColor : theme.accentColor,
          borderWidth: item.isRead ? 1 : 1.75,
        },
        theme.variant === "receipt_mono" && { borderStyle: "dashed" },
      ]}
    >
      {/* Full-Width Hero Visual Banner */}
      <View style={styles.heroWrap}>
        <LinearGradient
          colors={theme.gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {imageUri ? (
          <>
            <Image
              source={{ uri: imageUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
            <LinearGradient
              colors={["rgba(10,15,28,0.28)", "rgba(10,15,28,0.84)"]}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : (
          <>
            <View style={styles.heroCircleOuter} />
            <View style={styles.heroCircleInner} />
            <View style={styles.heroRightVisual}>
              <IconComponent size={34} color="rgba(255,255,255,0.24)" strokeWidth={1.75} />
              <Text style={styles.heroWatermark} numberOfLines={1}>
                {theme.watermark}
              </Text>
            </View>
          </>
        )}

        {/* Top Bar: Lucide Eyebrow + Unread Indicator */}
        <View style={styles.heroTopRow}>
          <View style={styles.eyebrowPill}>
            <IconComponent size={13} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.eyebrowText} numberOfLines={1}>
              {theme.eyebrow}
            </Text>
          </View>

          {!item.isRead && (
            <View style={styles.unreadPulse}>
              <View
                style={[styles.unreadPulseInner, { backgroundColor: theme.accentColor }]}
              />
            </View>
          )}
        </View>

        {/* Bottom Hero Title Overlay */}
        <View style={styles.heroBottomRow}>
          <Text
            style={[
              styles.heroTitle,
              {
                color: theme.heroTitleColor,
                fontFamily: theme.titleFont,
                letterSpacing: theme.titleFont === "monospace" ? -0.4 : -0.5,
              },
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
        </View>
      </View>

      {/* Variant-Specific Content Body */}
      <View style={styles.cardBody}>
        {theme.variant === "timeline_track" && (
          <View style={styles.timelineRow}>
            {[1, 2, 3, 4].map((step) => {
              const active = (theme.progressStep || 2) >= step;
              return (
                <React.Fragment key={step}>
                  <View
                    style={[
                      styles.timelineDot,
                      {
                        backgroundColor: active ? theme.accentColor : "#cfd8e5",
                        transform: [{ scale: active ? 1.15 : 1 }],
                      },
                    ]}
                  />
                  {step < 4 && (
                    <View
                      style={[
                        styles.timelineLine,
                        {
                          backgroundColor:
                            (theme.progressStep || 2) > step ? theme.accentColor : "#e3e9f2",
                        },
                      ]}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        )}

        <Text
          style={[
            styles.bodyMessage,
            {
              color: theme.bodyColor,
              fontFamily: theme.bodyFont,
            },
          ]}
          numberOfLines={3}
        >
          {item.message}
        </Text>

        {/* Footer: Tabular Timestamp + Distinct CTA Pill */}
        <View style={styles.cardFooter}>
          <View style={[styles.timeChip, { backgroundColor: theme.badgeBg }]}>
            <Text style={[styles.timeChipText, { color: theme.badgeText }]}>
              {formatRelativeTime(item.createdAt)}
            </Text>
          </View>

          <View style={[styles.ctaButton, { backgroundColor: theme.accentColor }]}>
            <Text style={styles.ctaButtonText}>{theme.ctaLabel}</Text>
            <ArrowUpRight size={14} color="#FFFFFF" strokeWidth={2.3} />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function SwipeToRemoveRow({
  onRemove,
  children,
}: {
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const { tText } = useTranslation();
  const translateX = React.useRef(new Animated.Value(0)).current;
  const isOpen = React.useRef(false);

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => {
          const base = isOpen.current ? -104 : 0;
          const next = Math.min(0, Math.max(-220, base + g.dx));
          translateX.setValue(next);
        },
        onPanResponderRelease: (_, g) => {
          const base = isOpen.current ? -104 : 0;
          const finalX = base + g.dx;
          if (finalX < -150 || g.vx < -0.9) {
            Animated.timing(translateX, {
              toValue: -420,
              duration: 180,
              useNativeDriver: true,
            }).start(() => onRemove());
          } else if (finalX < -48) {
            isOpen.current = true;
            Animated.spring(translateX, {
              toValue: -104,
              useNativeDriver: true,
              bounciness: 4,
            }).start();
          } else {
            isOpen.current = false;
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 4,
            }).start();
          }
        },
      }),
    [onRemove, translateX]
  );

  return (
    <View style={styles.swipeRowWrap}>
      <TouchableOpacity
        style={styles.swipeDeleteAction}
        onPress={onRemove}
        activeOpacity={0.85}
      >
        <Trash2 size={22} color="#FFFFFF" strokeWidth={2.2} />
        <Text style={styles.swipeDeleteText}>{tText("Remove")}</Text>
      </TouchableOpacity>
      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

export default function NotificationsScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const { notifications, unreadCount, isLoading, fetchNotifications, markAsRead, markAllAsRead, removeNotification } =
    useNotificationStore();
  const [filter, setFilter] = useState<FilterKey>("all");

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const filteredNotifications = useMemo(() => {
    if (filter === "all") return notifications;
    return notifications.filter((n) => resolveNotificationTheme(n).categoryGroup === filter);
  }, [notifications, filter]);

  const handleNotificationPress = (item: AppNotification) => {
    if (!item.isRead) {
      markAsRead(item.id);
    }

    const link = String(item.link || "");
    const textToScan = `${item.title || ""} ${item.message || ""}`;

    if (item.orderId && item.orderId !== "null" && item.orderId !== "undefined") {
      router.push({ pathname: "/order/[id]", params: { id: item.orderId } });
      return;
    }

    const orderLinkMatch =
      link.match(/\/orders?\/([a-zA-Z0-9_-]+)/i) ||
      link.match(/order[:/]([a-zA-Z0-9_-]+)/i) ||
      link.match(/[?&]orderId=([a-zA-Z0-9_-]+)/i);
    if (orderLinkMatch?.[1]) {
      router.push({ pathname: "/order/[id]", params: { id: orderLinkMatch[1].trim() } });
      return;
    }

    const textOrderMatch = textToScan.match(/(?:Order\s*#?|#)([A-Za-z0-9_-]+)/i);
    if (textOrderMatch?.[1]) {
      const cleanId = textOrderMatch[1].replace(/^[#\s]+/, "").trim();
      const nonIds = ["updated", "confirmed", "placed", "delivered", "cancelled", "order", "status"];
      if (cleanId && !nonIds.includes(cleanId.toLowerCase()) && cleanId.length >= 3) {
        router.push({ pathname: "/order/[id]", params: { id: cleanId } });
        return;
      }
    }

    if (item.productId && item.productId !== "null" && item.productId !== "undefined") {
      router.push({ pathname: "/product/[id]", params: { id: item.productId } });
      return;
    }

    if (link.includes("cart") || link.includes("checkout")) {
      router.push("/(tabs)/cart" as any);
      return;
    }
    if ((link.includes("profile") || link.includes("account")) && !link.includes("orders")) {
      router.push("/(tabs)/profile" as any);
      return;
    }
    if (link.includes("wishlist")) {
      router.push("/wishlist" as any);
      return;
    }
    if (link.includes("orders")) {
      router.push("/(tabs)/orders" as any);
      return;
    }
    if (link.includes("categories") || link.includes("offers") || link.includes("shop")) {
      router.push("/(tabs)/categories" as any);
      return;
    }
    if (link.includes("notifications")) {
      return;
    }

    router.push("/(tabs)/home" as any);
  };

  const filters: { key: FilterKey; label: string }[] = [
    { key: "all", label: "All Updates" },
    { key: "orders", label: "Orders & Live" },
    { key: "alerts", label: "Alerts & Refunds" },
    { key: "offers", label: "Offers & Drops" },
    { key: "account", label: "Account" },
  ];

  return (
    <View style={styles.container}>
      {/* Modern Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={20} color="#0b2447" />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>{tText("Inbox")}</Text>
          {unreadCount > 0 && (
            <Text style={styles.headerSubtitle}>{unreadCount} {tText("unread updates")}</Text>
          )}
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={markAllAsRead}
            activeOpacity={0.75}
          >
            <CheckCheck size={15} color="#FFFFFF" style={{ marginRight: 5 }} />
            <Text style={styles.markAllText}>{tText("Read all")}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Pills */}
      <View style={styles.filterBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterBarContent}
        >
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Notifications List */}
      {isLoading && notifications.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item: AppNotification) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onRefresh={fetchNotifications}
          refreshing={isLoading}
          renderItem={({ item }: { item: AppNotification }) => (
            <SwipeToRemoveRow onRemove={() => removeNotification(item.id)}>
              <ModernNotificationCard
                item={item}
                onPress={() => handleNotificationPress(item)}
              />
            </SwipeToRemoveRow>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Bell size={36} color="#5b6b82" />
              </View>
              <Text style={styles.emptyTitle}>{tText("All caught up")}</Text>
              <Text style={styles.emptySubtitle}>
                {tText("Order tracking, alerts, and exclusive offers will appear here.")} </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#eef3f9",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingTop: 52,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#e3e9f2",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#eef3f9",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },
  headerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerLogo: {
    width: 88,
    height: 24,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "PlusJakartaSans_700Bold",
    color: "#0b2447",
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#F26522",
    marginTop: 2,
  },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: "#003478",
  },
  markAllText: {
    fontSize: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#FFFFFF",
  },
  filterBarWrap: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#e3e9f2",
  },
  filterBarContent: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#eef3f9",
    borderWidth: 1,
    borderColor: "#e3e9f2",
  },
  filterPillActive: {
    backgroundColor: "#0b2447",
    borderColor: "#0b2447",
  },
  filterPillText: {
    fontSize: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#5b6b82",
  },
  filterPillTextActive: {
    color: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: 44,
    gap: 16,
  },
  cardShell: {
    borderRadius: 22,
    overflow: "hidden",
    ...SHADOWS.sm,
  },
  heroWrap: {
    height: 128,
    padding: 15,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  heroCircleOuter: {
    position: "absolute",
    right: -30,
    top: -34,
    width: 144,
    height: 144,
    borderRadius: 72,
    borderWidth: 18,
    borderColor: "rgba(255,255,255,0.08)",
  },
  heroCircleInner: {
    position: "absolute",
    right: 26,
    bottom: -44,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  heroRightVisual: {
    position: "absolute",
    right: 14,
    bottom: 8,
    alignItems: "flex-end",
    gap: 2,
  },
  heroWatermark: {
    fontSize: 34,
    lineHeight: 36,
    fontFamily: "PlusJakartaSans_700Bold",
    color: "rgba(255,255,255,0.16)",
    letterSpacing: -1.5,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoPill: {
    height: 28,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  logoImage: {
    width: 78,
    height: 20,
  },
  eyebrowPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.38)",
    flexShrink: 1,
  },
  eyebrowText: {
    fontSize: 10,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#FFFFFF",
  },
  unreadPulse: {
    marginLeft: "auto",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  unreadPulseInner: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  heroBottomRow: {
    paddingRight: 78,
  },
  heroTitle: {
    fontSize: 19,
    lineHeight: 24,
  },
  cardBody: {
    padding: 15,
    gap: 10,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 2,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  timelineLine: {
    flex: 1,
    height: 3,
    marginHorizontal: 4,
    borderRadius: 2,
  },
  bodyMessage: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  timeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timeChipText: {
    fontSize: 11,
    fontFamily: "PlusJakartaSans_600SemiBold",
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  ctaButtonText: {
    fontSize: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#FFFFFF",
  },
  swipeRowWrap: {
    position: "relative",
    justifyContent: "center",
  },
  swipeDeleteAction: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 96,
    borderRadius: 22,
    backgroundColor: "#DC2626",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  swipeDeleteText: {
    fontSize: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: "#FFFFFF",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#e3e9f2",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "PlusJakartaSans_700Bold",
    color: "#0b2447",
  },
  emptySubtitle: {
    fontSize: 13,
    fontFamily: "PlusJakartaSans_400Regular",
    color: "#5b6b82",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
});
