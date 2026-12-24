import { unitPrice } from "../../src/utils/unitPrice";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
} from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Trash2, Plus, Minus, ShieldCheck, ArrowRight, ShoppingBag, Truck } from "lucide-react-native";
import { showQuantityToast } from "../../src/store/cartToastStore";
import { useCartStore } from "../../src/store/cartStore";
import { useAuthStore } from "../../src/store/authStore";
import { useTranslation } from "../../src/store/i18nStore";
import { usePostLoginStore } from "../../src/store/postLoginStore";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { getImageUrl } from "../../src/constants/config";

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useTranslation();
  const { isAuthenticated } = useAuthStore();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 10 : 48
  );
  const {
    items,
    updateQuantity,
    getSubtotal,
    getDeliveryFee,
    getTotal,
    getItemCount,
  } = useCartStore();

  const subtotal = getSubtotal();
  const deliveryFee = getDeliveryFee();
  const total = getTotal();
  const itemCount = getItemCount();

  const handleCheckout = () => {
    if (!isAuthenticated) {
      // Come straight back to checkout after logging in.
      usePostLoginStore.getState().setRedirect("/checkout");
      router.push("/(auth)/login");
    } else {
      router.push("/checkout");
    }
  };

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <ShoppingBag size={48} color={COLORS.primary} />
        </View>
        <Text style={styles.emptyTitle}>{t("cart.empty") || "Your Cart is Empty"}</Text>
        <Text style={styles.emptySubtitle}>
          {t("cart.emptySubtitle") || "Explore electricals, hardware, plywood, paint, tiles and more"}
        </Text>
        <TouchableOpacity
          style={styles.shopNowBtn}
          onPress={() => router.push("/(tabs)/home")}
          activeOpacity={0.8}
        >
          <Text style={styles.shopNowText}>{t("cart.startShopping") || "Start Shopping"}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <Text style={styles.headerTitle}>
          {t("cart.title") || "Shopping Cart"} ({itemCount})
        </Text>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Cart Items List */}
        <View style={styles.itemsList}>
          {items.map((item) => {
            const mainImage = getImageUrl(item.product.images?.[0]);
            const targetProductId = item.product.slug || item.product.id;
            const handleNavigate = () => {
              if (targetProductId) {
                router.push({
                  pathname: "/product/[id]",
                  params: { id: targetProductId },
                });
              }
            };

            const setTo = (quantity: number) => {
              updateQuantity(item.id, quantity);
              showQuantityToast(item.product.name, mainImage, item.quantity, quantity);
            };

            return (
              <View key={item.id} style={[styles.itemCard]}>
                <TouchableOpacity
                  onPress={handleNavigate}
                  activeOpacity={0.8}
                >
                  <Image
                    source={{ uri: mainImage }}
                    style={styles.itemImage}
                    contentFit="cover"
                  />
                </TouchableOpacity>

                <View style={styles.itemInfo}>
                  <View style={styles.itemTopRow}>
                    <TouchableOpacity
                      onPress={handleNavigate}
                      activeOpacity={0.7}
                      style={{ flex: 1, marginRight: 6 }}
                    >
                      <Text style={styles.itemTitle} numberOfLines={2}>
                        {item.product.name}
                      </Text>
                      <Text style={styles.itemVariant}>
                        {item.variant?.name || `${item.product.size} • ${item.product.finish}`}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setTo(0)}
                      style={styles.deleteBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Trash2 size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.itemBottomRow}>
                    <TouchableOpacity
                      onPress={handleNavigate}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.itemPrice}>₹{item.calculatedPrice.toLocaleString("en-IN")}</Text>
                      <Text style={styles.unitPrice}>
                        ₹{unitPrice(item.product, item.variant).toLocaleString("en-IN")}/{item.product.unitOfSale}
                      </Text>
                    </TouchableOpacity>

                    {/* Quantity Stepper */}
                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setTo(item.quantity - 1)}
                      >
                        <Minus size={14} color={COLORS.primary} />
                      </TouchableOpacity>
                      <Text style={styles.stepQty}>{item.quantity}</Text>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setTo(item.quantity + 1)}
                      >
                        <Plus size={14} color={COLORS.primary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        {/* Bill Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>{t("shop.price") || "Price Details"}</Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t("cart.subtotal") || "Item Subtotal"}</Text>
            <Text style={styles.summaryValue}>₹{subtotal.toLocaleString("en-IN")}</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t("cart.deliveryFee") || "Delivery Fee"}</Text>
            <Text style={[styles.summaryValue, deliveryFee === 0 && styles.greenText]}>
              {deliveryFee === 0 ? (t("cart.free") || "FREE") : `₹${deliveryFee}`}
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>{t("cart.total") || "Total Payable"}</Text>
            <Text style={styles.totalValue}>₹{total.toLocaleString("en-IN")}</Text>
          </View>
        </View>

        {/* Trust Note */}
        <View style={styles.trustRow}>
          <ShieldCheck size={16} color={COLORS.primary} />
          <Text style={styles.trustText}>
            {(t("auth.secureLogin") || "100% Safe and Secure Payments")} • {(t("home.damageFree") || "Authentic Products")}
          </Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.barTotalLabel}>{t("cart.total") || "Total Amount"}</Text>
          <Text style={styles.barTotalValue}>₹{total.toLocaleString("en-IN")}</Text>
        </View>

        <TouchableOpacity
          style={styles.checkoutBtn}
          onPress={handleCheckout}
          activeOpacity={0.85}
        >
          <Text style={styles.checkoutText}>
            {isAuthenticated
              ? (t("cart.proceedCheckout") || "Proceed to Checkout")
              : (t("auth.login") && !t("auth.login").startsWith("auth.") ? t("auth.login") : "Login")}
          </Text>
          <ArrowRight size={16} color={COLORS.textWhite} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.background,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 10 : 16,
    paddingBottom: 14,
    paddingHorizontal: SPACING.lg,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "600",
    color: COLORS.primary,
  },
  scroll: {
    flex: 1,
  },
  itemsList: {
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.md,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 12,
    marginBottom: 10,
  },
  itemImage: {
    width: 76,
    height: 76,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSecondary,
  },
  itemInfo: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "space-between",
  },
  itemTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
    flex: 1,
    marginRight: 6,
  },
  deleteBtn: {
    padding: 2,
  },
  itemVariant: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  itemBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 6,
  },
  itemPrice: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary,
  },
  unitPrice: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
  },
  stepBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  stepQty: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
    paddingHorizontal: 6,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  greenText: {
    color: COLORS.accentGreen,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.primary,
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.lg,
  },
  trustText: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginLeft: 6,
    flexShrink: 1,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    ...SHADOWS.lg,
  },
  barTotalLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  barTotalValue: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.primary,
  },
  checkoutBtn: {
    backgroundColor: COLORS.button,
    borderRadius: RADIUS.full,
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  checkoutText: {
    color: COLORS.textWhite,
    fontSize: 14,
    fontWeight: "700",
    marginRight: 6,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    backgroundColor: COLORS.background,
  },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(8, 38, 79, 0.08)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 24,
  },
  shopNowBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    paddingHorizontal: 28,
  },
  shopNowText: {
    color: COLORS.textWhite,
    fontSize: 14,
    fontWeight: "700",
  },
});
