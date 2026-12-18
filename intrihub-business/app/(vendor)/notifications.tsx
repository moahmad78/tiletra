import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Animated,
  PanResponder,
  RefreshControl,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  ChevronRight,
  CheckCircle2,
  Trash2,
  CheckCheck,
  ArrowUpRight,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { fetchVendorOrders } from "../../src/api/vendor";
import {
  useNotificationStore,
  NotificationItem,
} from "../../src/store/notificationStore";
import { getBusinessNotificationTheme } from "../../src/utils/notificationThemes";
import { useTranslation } from "../../src/store/i18nStore";

const SWIPE_DELETE_THRESHOLD = -88;

// Worked out on each render from createdAt, so "Just now" does not stay stuck on old items.
function relativeTime(createdAt?: number, fallback?: string) {
  if (!createdAt) return fallback || "";
  const mins = Math.max(0, Math.floor((Date.now() - createdAt) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  const days = Math.floor(mins / 1440);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

interface SwipeableCardProps {
  item: NotificationItem;
  resolvedImage?: string;
  onPress: () => void;
  onDelete: () => void;
  onAccept: () => void;
  onReject: () => void;
}

function SwipeableBusinessNotifCard({
  item,
  resolvedImage,
  onPress,
  onDelete,
  onAccept,
  onReject,
}: SwipeableCardProps) {
  const { tText } = useTranslation();
  const translateX = useRef(new Animated.Value(0)).current;
  const theme = getBusinessNotificationTheme(item.notifType, item.type);
  const IconComp = theme.Icon;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 12 &&
        Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.4,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx < 0) {
          translateX.setValue(Math.max(gestureState.dx, -140));
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx <= SWIPE_DELETE_THRESHOLD) {
          Animated.timing(translateX, {
            toValue: -420,
            duration: 180,
            useNativeDriver: true,
          }).start(() => onDelete());
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
    })
  ).current;

  return (
    <View style={styles.swipeContainer}>
      <View style={styles.swipeDeleteBackdrop}>
        <Trash2 size={18} color="#FFFFFF" />
        <Text style={styles.swipeDeleteText}>{tText("Remove")}</Text>
      </View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={onPress}
          style={[
            styles.notifCard,
            {
              backgroundColor: item.isRead ? "#FFFFFF" : theme.cardBg,
              borderColor: item.isRead ? "#E2E8F0" : theme.borderColor,
              borderLeftColor: theme.accentColor,
            },
          ]}
        >
          {/* Top Row: Category Pill (Lucide icon, no logo) + Timestamp + Unread Dot */}
          <View style={styles.cardTopRow}>
            <View
              style={[
                styles.categoryBadge,
                { backgroundColor: theme.badgeBg },
              ]}
            >
              <IconComp size={13} color={theme.accentColor} />
              <Text
                style={[styles.categoryBadgeText, { color: theme.badgeText }]}
              >
                {theme.label}
              </Text>
            </View>

            <View style={styles.topRightMeta}>
              <Text style={styles.timestampText}>{relativeTime(item.createdAt, item.timestamp)}</Text>
              {!item.isRead && (
                <View
                  style={[
                    styles.unreadDot,
                    { backgroundColor: theme.accentColor },
                  ]}
                />
              )}
            </View>
          </View>

          {/* Content Row: Title/Body + Optional Item Image */}
          <View style={styles.contentRow}>
            <View style={styles.textColumn}>
              <Text
                style={[
                  styles.cardTitle,
                  item.isRead && styles.cardTitleRead,
                ]}
                numberOfLines={2}
              >
                {item.title}
              </Text>
              <Text style={styles.cardBody} numberOfLines={3}>
                {item.body}
              </Text>

              {(item.orderId || item.amount) && (
                <View style={styles.metaChipsRow}>
                  {item.orderId ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>#{item.orderId}</Text>
                    </View>
                  ) : null}
                  {item.amount ? (
                    <View
                      style={[
                        styles.metaChip,
                        { backgroundColor: "#ECFDF5" },
                      ]}
                    >
                      <Text
                        style={[styles.metaChipText, { color: "#047857" }]}
                      >
                        {item.amount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>

            {resolvedImage ? (
              <Image
                source={{ uri: resolvedImage }}
                style={styles.itemThumbnail}
                resizeMode="cover"
              />
            ) : null}
          </View>

          {/* Footer / Quick Actions */}
          {item.actions?.type === "two_buttons" ? (
            <View style={styles.twoBtnRow}>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={onReject}
                activeOpacity={0.8}
              >
                <Text style={styles.rejectBtnText}>
                  {item.actions.secondaryText || "Reject"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.acceptBtn,
                  { backgroundColor: theme.accentColor },
                ]}
                onPress={onAccept}
                activeOpacity={0.85}
              >
                <Text style={styles.acceptBtnText}>
                  {item.actions.primaryText || "Accept Order"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cardFooter}>
              <Text style={styles.swipeHintText}>{tText("Swipe left to remove")}</Text>
              <View
                style={[
                  styles.ctaPill,
                  { backgroundColor: theme.accentColor },
                ]}
              >
                <Text style={styles.ctaPillText}>{theme.ctaLabel}</Text>
                <ArrowUpRight size={13} color="#FFFFFF" />
              </View>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

export default function NotificationsScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const { data: ordersData } = useQuery({
    queryKey: ["vendor-orders", "all"],
    queryFn: () => fetchVendorOrders("all"),
  });
  const orders = ordersData?.orders || [];

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearAll,
    initNotifications,
    syncFromServer,
  } = useNotificationStore();

  useEffect(() => {
    initNotifications().then(() => {
      syncFromServer();
    });
  }, [initNotifications, syncFromServer]);

  useFocusEffect(
    useCallback(() => {
      syncFromServer();
    }, [syncFromServer])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await syncFromServer();
    setRefreshing(false);
  }, [syncFromServer]);

  const resolveItemImage = (item: NotificationItem): string | undefined => {
    if (item.image) return item.image;
    if (item.images && item.images.length > 0) return item.images[0];
    if (item.orderId && Array.isArray(orders)) {
      const matched = orders.find(
        (o: any) =>
          String(o.id) === String(item.orderId) ||
          String(o.orderNumber) === String(item.orderId)
      );
      const firstImg =
        (matched as any)?.items?.[0]?.product?.images?.[0] ||
        (matched as any)?.items?.[0]?.image ||
        (matched as any)?.imageUrl;
      if (firstImg) return String(firstImg);
    }
    return undefined;
  };

  const handleAccept = (item: NotificationItem) => {
    markAsRead(item.id);
    Alert.alert(
      tText("Order Accepted"),
      `Order #${item.orderId || "item"} accepted successfully!`
    );
    removeNotification(item.id);
  };

  const handleReject = (item: NotificationItem) => {
    markAsRead(item.id);
    Alert.alert(
      tText("Order Rejected"),
      `Order #${item.orderId || "item"} marked as rejected.`
    );
    removeNotification(item.id);
  };

  const handleOpenNotification = (item: NotificationItem) => {
    markAsRead(item.id);
    const dl = (item.deepLink || "").toLowerCase();
    const nt = (item.notifType || "").toUpperCase();

    if (dl.includes("earning") || dl.includes("payout") || nt.startsWith("PAYOUT")) {
      router.push("/(vendor)/earnings" as any);
      return;
    }
    if (dl.includes("product") || nt.includes("STOCK") || nt.startsWith("PRODUCT")) {
      router.push("/(vendor)/products" as any);
      return;
    }
    if (dl.includes("support") || nt === "SUPPORT_MESSAGE") {
      router.push("/(vendor)/support" as any);
      return;
    }
    if (dl.includes("profile") || dl.includes("kyc") || dl.includes("slot") || nt === "KYC_STATUS" || nt === "SLOT_FULL") {
      router.push("/(vendor)/profile" as any);
      return;
    }
    if (item.orderId) {
      router.push({
        pathname: "/(vendor)/orders",
        params: { orderId: item.orderId },
      } as any);
      return;
    }
    router.push("/(vendor)/orders" as any);
  };

  const handleClearAll = () => {
    Alert.alert(
      tText("Clear All Notifications"),
      tText("Are you sure you want to remove all alerts?"),
      [
        { text: "Cancel", style: "cancel" },
        { text: "Clear All", style: "destructive", onPress: () => clearAll() },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      {/* Clean Header — No Logo */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <ArrowLeft size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{tText("Inbox")}</Text>
          <Text style={styles.headerSubtitle}>
            {unreadCount > 0
              ? `${unreadCount} unread · ${notifications.length} updates`
              : `${notifications.length} updates · all caught up`}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {unreadCount > 0 && (
            <TouchableOpacity
              style={styles.markAllReadBtn}
              onPress={markAllAsRead}
              activeOpacity={0.7}
            >
              <CheckCheck size={16} color="#0284C7" />
              <Text style={styles.markAllReadText}>{tText("Read All")}</Text>
            </TouchableOpacity>
          )}

          {notifications.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={handleClearAll}
              activeOpacity={0.7}
            >
              <Trash2 size={18} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Notifications List */}
      <ScrollView
        contentContainerStyle={styles.scrollList}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <CheckCircle2 size={40} color="#10B981" />
            </View>
            <Text style={styles.emptyTitle}>{tText("All Caught Up!")}</Text>
            <Text style={styles.emptySubtitle}>
              {tText("No pending notifications or alerts right now.")} </Text>
          </View>
        ) : (
          notifications.map((item) => (
            <SwipeableBusinessNotifCard
              key={item.id}
              item={item}
              resolvedImage={resolveItemImage(item)}
              onPress={() => handleOpenNotification(item)}
              onDelete={() => removeNotification(item.id)}
              onAccept={() => handleAccept(item)}
              onReject={() => handleReject(item)}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
    fontWeight: "500",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  markAllReadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  markAllReadText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0284C7",
  },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollList: {
    padding: 14,
    paddingBottom: 32,
  },
  swipeContainer: {
    marginBottom: 12,
    borderRadius: 16,
    overflow: "hidden",
    position: "relative",
  },
  swipeDeleteBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#DC2626",
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingRight: 22,
    gap: 6,
  },
  swipeDeleteText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
  notifCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: 14,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  categoryBadgeText: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  topRightMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timestampText: {
    fontSize: 11.5,
    color: "#64748B",
    fontWeight: "500",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  textColumn: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: "#0F172A",
    lineHeight: 20,
    marginBottom: 4,
  },
  cardTitleRead: {
    fontWeight: "700",
    color: "#334155",
  },
  cardBody: {
    fontSize: 13.5,
    color: "#475569",
    lineHeight: 19,
  },
  itemThumbnail: {
    width: 62,
    height: 62,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },
  metaChipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  metaChip: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(148, 163, 184, 0.18)",
  },
  swipeHintText: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
  },
  ctaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  ctaPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  twoBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  rejectBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  acceptBtn: {
    flex: 1.4,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
});
