import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
  Animated,
  Image as RNImage,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Search, Bell, MapPin, ChevronDown } from "lucide-react-native";
import { COLORS, SPACING, RADIUS } from "../constants/theme";
import { useAuthStore } from "../store/authStore";
import { useNotificationStore } from "../store/notificationStore";
import { useTranslation } from "../store/i18nStore";
import { AnimatedSearchPlaceholder } from "./AnimatedSearchPlaceholder";
import { AddressModal } from "./AddressModal";

interface HeaderProps {
  showSearch?: boolean;
  onSearchPress?: () => void;
  onAddressPress?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  showSearch = true,
  onSearchPress,
  onAddressPress,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useTranslation();
  const { selectedAddress, isAuthenticated } = useAuthStore();
  const { unreadCount, fetchUnreadCount } = useNotificationStore();
  const [localAddressModalVisible, setLocalAddressModalVisible] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isAuthenticated) {
      fetchUnreadCount();
    }
  }, [isAuthenticated]);

  // Periodic Shake / Ring animation when unreadCount > 0
  useEffect(() => {
    if (unreadCount <= 0) {
      shakeAnim.setValue(0);
      return;
    }

    const runShakeBurst = () => {
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: -16, duration: 75, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: 16, duration: 75, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: -12, duration: 65, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: 12, duration: 65, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: -6, duration: 55, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: 6, duration: 55, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true, isInteraction: false }),
      ]).start();
    };

    // Trigger initial burst
    runShakeBurst();

    // Repeat every 3.5 seconds
    const interval = setInterval(runShakeBurst, 3500);
    return () => {
      clearInterval(interval);
      shakeAnim.setValue(0);
    };
  }, [unreadCount]);

  const addressLabel = (() => {
    const fallbackTitle =
      t("address.selectDeliveryLocation") &&
      !t("address.selectDeliveryLocation").startsWith("address.")
        ? t("address.selectDeliveryLocation")
        : "Select Delivery Location";

    if (!selectedAddress) {
      return fallbackTitle;
    }

    const parts = [
      selectedAddress.houseNumber,
      selectedAddress.buildingName,
      selectedAddress.area || selectedAddress.street,
    ].filter(Boolean);

    if (parts.length > 0) {
      return parts.join(", ");
    }

    return selectedAddress.formattedAddress || fallbackTitle;
  })();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 4),
    Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 6 : 44
  );

  const bellColor = unreadCount > 0 ? COLORS.accentOrange : COLORS.primary;

  return (
    <View style={styles.outerContainer}>
      {/* Ensure dark status bar icons on top white canvas */}
      <ExpoStatusBar style="dark" />

      <LinearGradient
        // The owner's choice: exactly the gradient of the earlier app (1.3.x)
        colors={["#FFFFFF", "#FFFFFF", "#F0F5FA", "#0C3C6E", "#052A51"]}
        locations={[0, 0.46, 0.58, 0.86, 1.0]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.gradientContainer, { paddingTop: topPadding }]}
      >
        {/* Top Solid White Zone: Logo + Location + Notification Bell */}
        <View style={styles.topRow}>
          <TouchableOpacity
            style={styles.brandContainer}
            onPress={() => router.push("/(tabs)/home")}
            activeOpacity={0.85}
          >
            <RNImage
              source={require("../../assets/intri-web-logo.png")}
              style={styles.brandLogo}
              resizeMode="contain"
            />
          </TouchableOpacity>

          {/* Location Selector Pill */}
          <TouchableOpacity
            style={styles.locationPill}
            onPress={onAddressPress || (() => setLocalAddressModalVisible(true))}
            activeOpacity={0.8}
          >
            <MapPin size={13} color={COLORS.accentOrange} style={{ flexShrink: 0 }} />
            <Text style={styles.locationText} numberOfLines={1} ellipsizeMode="tail">
              {addressLabel}
            </Text>
            <ChevronDown size={13} color={COLORS.primary} style={{ flexShrink: 0 }} />
          </TouchableOpacity>

          {/* Notification Bell Icon with unread count badge + Shake Animation */}
          <TouchableOpacity
            style={styles.notifButton}
            onPress={() => router.push("/notifications" as any)}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.notifIconWrapper,
                unreadCount > 0 && styles.notifIconWrapperActive,
              ]}
            >
              <Animated.View
                style={{
                  transform: [
                    {
                      rotate: shakeAnim.interpolate({
                        inputRange: [-16, 16],
                        outputRange: ["-16deg", "16deg"],
                      }),
                    },
                  ],
                }}
              >
                <Bell size={21} color={bellColor} />
              </Animated.View>

              {unreadCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>

        {/* Search Trigger Bar (Sitting in Navy Zone) */}
        {showSearch && (
          <TouchableOpacity
            style={styles.searchBar}
            activeOpacity={0.9}
            onPress={
              onSearchPress ||
              (() =>
                router.push({
                  pathname: "/(tabs)/categories",
                  params: { autoFocus: Date.now().toString() },
                } as any))
            }
          >
            <Search size={18} color={COLORS.textMuted} style={{ marginRight: 8 }} />
            <AnimatedSearchPlaceholder />
          </TouchableOpacity>
        )}
      </LinearGradient>

      {!onAddressPress && (
        <AddressModal
          visible={localAddressModalVisible}
          onClose={() => setLocalAddressModalVisible(false)}
          onSelectAddress={(addr) => {
            useAuthStore.getState().setSelectedAddress(addr);
            setLocalAddressModalVisible(false);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    backgroundColor: COLORS.background,
  },
  gradientContainer: {
    paddingBottom: 14,
    paddingHorizontal: SPACING.lg,
    borderBottomLeftRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    backgroundColor: "transparent",
  },
  brandContainer: {
    width: 110,
    height: 32,
    justifyContent: "center",
    alignItems: "flex-start",
    flexShrink: 0,
    marginRight: 8,
  },
  brandLogo: {
    width: 110,
    height: 32,
  },
  locationPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.background,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: RADIUS.full,
    marginRight: 6,
  },
  locationText: {
    flex: 1,
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "500",
  },
  notifButton: {
    padding: 4,
  },
  notifIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notifIconWrapperActive: {
    backgroundColor: "rgba(242, 101, 34, 0.08)",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: COLORS.button,
    borderRadius: RADIUS.full,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    color: COLORS.textWhite,
    fontSize: 9.5,
    fontWeight: "700",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    paddingHorizontal: 15,
    height: 45,
    marginTop: 4,
  },
});
