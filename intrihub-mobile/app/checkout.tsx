import { isCod } from "../src/utils/payment";
import { unitPrice } from "../src/utils/unitPrice";
import { apiClient } from "../src/api/client";
import { goBack } from "../src/utils/goBack";
import { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  StatusBar,
  Alert,
} from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  MapPin,
  CreditCard,
  Banknote,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  Package,
  Clock,
  Calendar,
  Zap,
} from "lucide-react-native";
import { useCartStore } from "../src/store/cartStore";
import { useAuthStore } from "../src/store/authStore";
import { createCheckoutOrder, verifyCheckoutPayment } from "../src/api/orders";
import { openRazorpay } from "../src/utils/razorpay";
import { AddressModal } from "../src/components/AddressModal";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../src/constants/theme";
import { getImageUrl, API_BASE_URL } from "../src/constants/config";
import { getAvailableDeliverySchedule, type DeliveryDayOption } from "../lib/delivery-slots";
import { useTranslation } from "../src/store/i18nStore";

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t , tText} = useTranslation();
  const { user, selectedAddress, setSelectedAddress } = useAuthStore();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 8 : 48
  );
  const { items, getSubtotal, getDeliveryFee, getTotal, clearCart } = useCartStore();

  const [paymentMethod, setPaymentMethod] = useState<"online" | "cod">("online");
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  // Delivery Time Scheduling State
  const [scheduleDays, setScheduleDays] = useState<DeliveryDayOption[]>(() => getAvailableDeliverySchedule());
  const [deliveryMode, setDeliveryMode] = useState<"asap" | "schedule">("asap");
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetch(`${API_BASE_URL}/api/delivery-slots`)
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.success && Array.isArray(data.slots) && data.slots.length > 0) {
          setScheduleDays(getAvailableDeliverySchedule(undefined, data.slots));
        }
      })
      .catch((err) => console.log("Delivery slots fetch error:", err));
    return () => {
      isMounted = false;
    };
  }, []);

  // No address picked yet (fresh login, new phone): take the saved one instead of asking again.
  useEffect(() => {
    if (!user || selectedAddress) return;
    let isMounted = true;
    apiClient
      .get("/api/addresses")
      .then((res) => {
        const list = Array.isArray(res.data?.addresses) ? res.data.addresses : [];
        if (isMounted && list.length > 0 && !useAuthStore.getState().selectedAddress) {
          setSelectedAddress(list.find((a: any) => a.isDefault) || list[0]);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const subtotal = getSubtotal();
  const deliveryFee = getDeliveryFee();
  const total = getTotal();

  const handlePlaceOrder = async () => {
    setErrorMessage("");

    if (!selectedAddress) {
      setErrorMessage("Please select a delivery address to proceed.");
      setAddressModalVisible(true);
      return;
    }

    if (items.length === 0) {
      router.push("/(tabs)/cart");
      return;
    }

    setIsProcessing(true);

    const sanitizePhone = (p?: string | null) => {
      if (!p) return "";
      const str = String(p).trim();
      if (
        str.startsWith("email_") ||
        str.startsWith("google_") ||
        str.includes("email") ||
        str.includes("@") ||
        /[a-zA-Z_]/.test(str)
      ) {
        return "";
      }
      const digits = str.replace(/\D/g, "");
      return digits.length >= 7 ? digits : "";
    };
    const checkoutPhone = sanitizePhone(selectedAddress?.phone) || sanitizePhone(user?.phone) || "";

    if (deliveryMode === "schedule" && !selectedSlotId) {
      setErrorMessage(t("checkout.selectSlotError"));
      setIsProcessing(false);
      return;
    }

    const activeDay = scheduleDays[selectedDayIdx];
    const activeSlot = activeDay?.slots.find((s) => s.slot.id === selectedSlotId);
    const isScheduled = deliveryMode === "schedule" && Boolean(activeSlot);
    const scheduledFor = isScheduled ? activeSlot?.scheduledForUtcIso : undefined;
    const deliverySlot = isScheduled ? activeSlot?.formattedFullSlot : undefined;
    const slotId = isScheduled ? activeSlot?.slot.id : undefined;

    try {
      const orderPayloadItems = items.map((i) => ({
        productId: i.product.id,
        productName: i.product.name,
        variantId: i.variant?.id || "default",
        variantDetails: i.variant?.name || `${i.product.size} • ${i.product.finish}`,
        boxQuantity: i.quantity,
        pricePerBox: unitPrice(i.product, i.variant),
        totalPrice: i.calculatedPrice,
        image: i.product.images?.[0] || "",
      }));

      if (paymentMethod === "cod") {
        // Place COD Order directly
        const res = await createCheckoutOrder({
          amount: total,
          paymentMethod: "cod",
          items: orderPayloadItems,
          shippingAddress: selectedAddress,
          customerName: user?.name || "Customer",
          customerPhone: checkoutPhone,
          customerEmail: user?.email || undefined,
          subtotal,
          deliveryFee,
          discount: 0,
          isScheduled,
          scheduledFor,
          deliverySlot,
          slotId,
        });

        if (res.success && res.order) {
          clearCart();
          setCompletedOrder(res.order);
        } else {
          setErrorMessage(res.error || "Failed to place COD order. Please try again.");
        }
      } else {
        // Online Payment Flow (Razorpay Native SDK)
        const res = await createCheckoutOrder({
          amount: total,
          paymentMethod: "online",
          items: orderPayloadItems,
          shippingAddress: selectedAddress,
          customerName: user?.name || "Customer",
          customerPhone: checkoutPhone,
          customerEmail: user?.email || undefined,
          subtotal,
          deliveryFee,
          discount: 0,
          isScheduled,
          scheduledFor,
          deliverySlot,
          slotId,
        });

        if (res.success && res.razorpayOrder) {
          const razorpayKey =
            res.razorpayOrder.key_id ||
            process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID;

          if (!razorpayKey) {
            Alert.alert(tText("Error"), tText("Payment configuration missing. Please try again."));
            setIsProcessing(false);
            return;
          }

          const options = {
            description: `Order Payment for ${orderPayloadItems.length} item(s)`,
            image: "https://www.intrihub.com/favicon.png",
            currency: res.razorpayOrder.currency || "INR",
            key: razorpayKey,
            amount: res.razorpayOrder.amount || Math.round(total * 100),
            name: "Intrihub",
            order_id: res.razorpayOrder.order_id,
            prefill: {
              email: user?.email || undefined,
              contact: checkoutPhone || undefined,
              name: user?.name || "Customer",
            },
            theme: { color: "#08264f" },
          };

          let paidId = "";
          try {
            // Open Native Razorpay Checkout Modal (or graceful fallback in Expo Go)
            const paymentData: any = await openRazorpay(options);
            paidId = paymentData.razorpay_payment_id;

            // Verify real cryptographic signature on backend
            const verifyRes = await verifyCheckoutPayment({
              razorpay_order_id: paymentData.razorpay_order_id,
              razorpay_payment_id: paymentData.razorpay_payment_id,
              razorpay_signature: paymentData.razorpay_signature,
              items: orderPayloadItems,
              shippingAddress: selectedAddress,
              customerName: user?.name || "Customer",
              customerPhone: checkoutPhone,
              customerEmail: user?.email || undefined,
              subtotal,
              deliveryFee,
              discount: 0,
              total,
              isScheduled,
              scheduledFor,
              deliverySlot,
              slotId,
            });

            if (verifyRes.success && verifyRes.order) {
              clearCart();
              setCompletedOrder(verifyRes.order);
            } else {
              setErrorMessage(
                verifyRes.error || "Payment received, but order verification failed. Please contact support."
              );
            }
          } catch (razorpayErr: any) {
            console.log("Razorpay Checkout Error:", razorpayErr);
            const userFriendlyError =
              (paidId
                ? `${tText("We received your payment but could not confirm the order. Please don't pay again. Contact us with this payment ID:")} ${paidId}`
                : "") ||
              razorpayErr?.description ||
              razorpayErr?.message ||
              (razorpayErr?.code === 0
                ? "Payment was cancelled. You can retry anytime."
                : "Payment authorization failed. Please try again.");
            setErrorMessage(userFriendlyError);
          }
        } else {
          setErrorMessage(res.error || "Could not initiate payment gateway.");
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || err.message || "Failed to complete checkout.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Success Celebration View
  if (completedOrder) {
    return (
      <View style={styles.successContainer}>
        <View style={styles.successIconCircle}>
          <CheckCircle2 size={56} color={COLORS.accentGreen} />
        </View>

        <Text style={styles.successHeading}>{tText("Order Placed Successfully!")}</Text>
        <Text style={styles.orderIdHighlight}>{tText("Order ID: #")}{completedOrder.id}</Text>

        <Text style={styles.successMessage}>
          {tText("Thank you for ordering with Intrihub. We have received your order and our supply partners are preparing your shipment.")} </Text>

        <View style={styles.successDetailsBox}>
          <View style={styles.successRow}>
            <Text style={styles.successKey}>{tText("Total Paid / Due")}</Text>
            <Text style={styles.successValue}>₹{completedOrder.total?.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.successRow}>
            <Text style={styles.successKey}>{tText("Payment Mode")}</Text>
            <Text style={styles.successValue}>
              {isCod(completedOrder.paymentMethod) ? tText("Cash on Delivery") : tText("Online Payment")}
            </Text>
          </View>
          <View style={styles.successRow}>
            <Text style={styles.successKey}>{tText("Estimated Delivery")}</Text>
            {completedOrder.isScheduled ? (
              <Text style={[styles.successValue, { flex: 1, marginLeft: 16, textAlign: "right" }]}>
                {completedOrder.deliverySlot || completedOrder.estimatedDelivery}
              </Text>
            ) : (
              <Text style={styles.successValue}>{completedOrder.estimatedDelivery || "Within 60 Minutes"}</Text>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.trackOrderBtn}
          onPress={() =>
            router.push({
              pathname: "/order/[id]",
              params: { id: completedOrder.id },
            })
          }
          activeOpacity={0.85}
        >
          <Text style={styles.trackOrderText}>{tText("Track My Order")}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.continueShopBtn}
          onPress={() => router.replace("/(tabs)/home")}
          activeOpacity={0.8}
        >
          <Text style={styles.continueShopText}>{tText("Continue Shopping")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Navbar */}
      <View style={[styles.navbar, { paddingTop: topPadding }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => goBack("/(tabs)/cart")}>
          <ArrowLeft size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>{t("checkout.title") || "Checkout"}</Text>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Delivery Address Section */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <MapPin size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>{t("checkout.deliveryAddress") || "Delivery Address"}</Text>
            </View>
            <TouchableOpacity onPress={() => setAddressModalVisible(true)}>
              <Text style={styles.changeText}>
                {selectedAddress ? (t("common.edit") || "Change") : (t("checkout.addNewAddress") || "Add Address")}
              </Text>
            </TouchableOpacity>
          </View>

          {selectedAddress ? (
            <View style={styles.addressPreview}>
              <Text style={styles.addressLabel}>{selectedAddress.label || "Home"}</Text>
              <Text style={styles.addressStreet}>
                {selectedAddress.houseNumber && !selectedAddress.street?.startsWith(selectedAddress.houseNumber)
                  ? `${selectedAddress.houseNumber}, `
                  : ""}
                {selectedAddress.street}
              </Text>
              {selectedAddress.landmark ? (
                <Text style={styles.addressSub}>{tText("Near")} {selectedAddress.landmark}</Text>
              ) : null}
              <Text style={styles.addressCity}>
                {selectedAddress.city}, {selectedAddress.state} - {selectedAddress.pincode}
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.emptyAddressPrompt}
              onPress={() => setAddressModalVisible(true)}
            >
              <Text style={styles.emptyAddressText}>+ {t("checkout.deliveryAddress") || "Tap to select delivery address"}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Delivery Time Scheduling Section directly below location selector ── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Clock size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>{t("checkout.selectDeliverySlot") || "Delivery Time"}</Text>
            </View>
            <View style={styles.optionalBadge}>
              <Text style={styles.optionalBadgeText}>{tText("Optional")}</Text>
            </View>
          </View>

          {/* Mode Switcher */}
          <View style={styles.modeSwitcherContainer}>
            <TouchableOpacity
              style={[styles.modeTab, deliveryMode === "asap" && styles.modeTabActive]}
              onPress={() => {
                setDeliveryMode("asap");
                setSelectedSlotId(null);
              }}
              activeOpacity={0.8}
            >
              <Zap size={14} color={deliveryMode === "asap" ? "#F59E0B" : COLORS.textMuted} />
              <Text style={[styles.modeTabText, deliveryMode === "asap" && styles.modeTabTextActive]}>
                {t("checkout.deliverAsap") || "Instant"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, deliveryMode === "schedule" && styles.modeTabActive]}
              onPress={() => setDeliveryMode("schedule")}
              activeOpacity={0.8}
            >
              <Calendar size={14} color={deliveryMode === "schedule" ? COLORS.textWhite : COLORS.textMuted} />
              <Text style={[styles.modeTabText, deliveryMode === "schedule" && styles.modeTabTextActive]}>
                {t("checkout.scheduleLater") || "Schedule for later"}
              </Text>
            </TouchableOpacity>
          </View>

          {deliveryMode === "asap" ? (
            <View style={styles.asapInfoBox}>
              <CheckCircle2 size={16} color={COLORS.accentGreen} />
              <Text style={styles.asapInfoText}>
                {tText("We send your order as soon as the shop has packed it.")} </Text>
            </View>
          ) : (
            <View style={{ marginTop: 12 }}>
              {/* Day Chips */}
              <Text style={styles.slotSectionLabel}>{tText("Select delivery day (next 7 days)")}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daysScroll}>
                {scheduleDays.map((day, idx) => {
                  const isSelected = selectedDayIdx === idx;
                  return (
                    <TouchableOpacity
                      key={day.dateString}
                      style={[styles.dayChip, isSelected && styles.dayChipActive]}
                      onPress={() => {
                        setSelectedDayIdx(idx);
                        const slotObj = day.slots.find((s) => s.slot.id === selectedSlotId);
                        if (!slotObj || !slotObj.available) {
                          setSelectedSlotId(null);
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.dayChipTitle, isSelected && styles.dayChipTitleActive]}>
                        {day.dayLabel}
                      </Text>
                      <Text style={[styles.dayChipDate, isSelected && styles.dayChipDateActive]}>
                        {day.dateLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* 2-Hour Slot Chips */}
              <View style={styles.slotHeaderRow}>
                <Text style={styles.slotSectionLabel}>{tText("Select 2-hour window (IST)")}</Text>
                <Text style={styles.leadTimeNotice}>{tText("Min 2h advance lead")}</Text>
              </View>

              <View style={styles.slotsGrid}>
                {scheduleDays[selectedDayIdx]?.slots.map((s) => {
                  const isSelected = selectedSlotId === s.slot.id;
                  const isAvailable = s.available;

                  return (
                    <TouchableOpacity
                      key={s.slot.id}
                      disabled={!isAvailable}
                      style={[
                        styles.slotBtn,
                        !isAvailable && styles.slotBtnDisabled,
                        isSelected && styles.slotBtnActive,
                      ]}
                      onPress={() => {
                        if (!isAvailable) return;
                        setSelectedSlotId(s.slot.id);
                      }}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.slotBtnText,
                          !isAvailable && styles.slotBtnTextDisabled,
                          isSelected && styles.slotBtnTextActive,
                        ]}
                      >
                        {s.slot.label}
                      </Text>
                      <Text
                        style={[
                          styles.slotBtnSub,
                          !isAvailable && styles.slotBtnSubDisabled,
                          isSelected && styles.slotBtnSubActive,
                        ]}
                      >
                        {!isAvailable ? tText("Unavailable") : isSelected ? "Selected" : "2h Slot"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Selected Slot Notice */}
              {selectedSlotId ? (
                <View style={styles.selectedSlotNotice}>
                  <View style={styles.scheduledMiniBadge}>
                    <Text style={styles.scheduledMiniBadgeText}>{tText("Scheduled")}</Text>
                  </View>
                  <Text style={styles.selectedSlotNoticeText}>
                    {scheduleDays[selectedDayIdx]?.slots.find((s) => s.slot.id === selectedSlotId)?.formattedFullSlot}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* Order Items Review */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Package size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>{tText("Order Summary (")}{items.length} {tText("items)")}</Text>
            </View>
          </View>

          {items.map((item) => (
            <View key={item.id} style={styles.itemMiniRow}>
              <Image
                source={{
                  uri: getImageUrl(item.product.images?.[0]),
                }}
                style={styles.itemMiniImg}
                contentFit="cover"
              />
              <View style={styles.itemMiniInfo}>
                <Text style={styles.itemMiniTitle} numberOfLines={1}>
                  {item.product.name}
                </Text>
                <Text style={styles.itemMiniQty}>
                  {tText("Qty:")} {item.quantity} {tText("Box(es) • ₹")}{item.calculatedPrice.toLocaleString("en-IN")}
                </Text>
              </View>
            </View>
          ))}

          {deliveryMode === "schedule" && selectedSlotId ? (
            <View style={[styles.selectedSlotNotice, { marginTop: 12 }]}>
              <View style={styles.scheduledMiniBadge}>
                <Text style={styles.scheduledMiniBadgeText}>{tText("Scheduled")}</Text>
              </View>
              <Text style={styles.selectedSlotNoticeText}>
                {tText("Delivery:")} {scheduleDays[selectedDayIdx]?.slots.find((s) => s.slot.id === selectedSlotId)?.formattedFullSlot}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Payment Method Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("checkout.paymentMethod") || "Payment Method"}</Text>

          {/* Razorpay Online */}
          <TouchableOpacity
            style={[styles.paymentOption, paymentMethod === "online" && styles.activePaymentOption]}
            onPress={() => setPaymentMethod("online")}
            activeOpacity={0.8}
          >
            <View style={styles.paymentLeft}>
              <View style={styles.radioOuter}>
                {paymentMethod === "online" && <View style={styles.radioInner} />}
              </View>
              <CreditCard size={20} color={COLORS.primary} style={{ marginLeft: 10 }} />
              <View style={{ marginLeft: 10 }}>
                <Text style={styles.paymentName}>{t("checkout.onlinePayment") || "Online Payment"}</Text>
                <Text style={styles.paymentSub}>{tText("UPI (GPay / PhonePe), Cards, NetBanking")}</Text>
              </View>
            </View>
          </TouchableOpacity>

          {/* Cash on Delivery */}
          <TouchableOpacity
            style={[styles.paymentOption, paymentMethod === "cod" && styles.activePaymentOption]}
            onPress={() => setPaymentMethod("cod")}
            activeOpacity={0.8}
          >
            <View style={styles.paymentLeft}>
              <View style={styles.radioOuter}>
                {paymentMethod === "cod" && <View style={styles.radioInner} />}
              </View>
              <Banknote size={20} color={COLORS.accentGreen} style={{ marginLeft: 10 }} />
              <View style={{ marginLeft: 10 }}>
                <Text style={styles.paymentName}>{t("checkout.cashOnDelivery") || "Cash on Delivery (COD)"}</Text>
                <Text style={styles.paymentSub}>{tText("Pay with cash/UPI upon site delivery")}</Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* Price Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("shop.price") || "Price Breakdown"}</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>{t("cart.subtotal") || "Subtotal"}</Text>
            <Text style={styles.summaryVal}>₹{subtotal.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>{t("cart.deliveryFee") || "Delivery Charges"}</Text>
            <Text style={[styles.summaryVal, deliveryFee === 0 && { color: COLORS.accentGreen }]}>
              {deliveryFee === 0 ? (t("cart.free") || "FREE") : `₹${deliveryFee}`}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.totalKey}>{t("cart.total") || "Grand Total"}</Text>
            <Text style={styles.totalVal}>₹{total.toLocaleString("en-IN")}</Text>
          </View>
        </View>

        <View style={styles.trustBadge}>
          <ShieldCheck size={16} color={COLORS.primary} />
          <Text style={styles.trustBadgeText}>
            {t("auth.secureLogin") || "Guaranteed secure transactions"}
          </Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Sticky Checkout Bottom CTA */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.barTotalLabel}>{t("cart.total") || "Total to Pay"}</Text>
          <Text style={styles.barTotalValue}>₹{total.toLocaleString("en-IN")}</Text>
        </View>

        <TouchableOpacity
          style={[styles.placeOrderBtn, isProcessing && { opacity: 0.7 }]}
          onPress={handlePlaceOrder}
          disabled={isProcessing}
          activeOpacity={0.85}
        >
          {isProcessing ? (
            <ActivityIndicator color={COLORS.textWhite} />
          ) : (
            <Text style={styles.placeOrderText}>
              {t("checkout.placeOrder") || (paymentMethod === "cod" ? "Place COD Order" : "Pay")}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Address Selection Modal */}
      <AddressModal
        visible={addressModalVisible}
        onClose={() => setAddressModalVisible(false)}
        onSelectAddress={(addr) => setSelectedAddress(addr)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  navbar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 8 : 12,
    paddingBottom: 14,
    paddingHorizontal: SPACING.lg,
  },
  backBtn: {
    marginRight: 14,
  },
  navTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.primary,
  },
  scroll: {
    flex: 1,
  },
  errorBanner: {
    backgroundColor: "#fee2e2",
    padding: 12,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    borderRadius: RADIUS.md,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginLeft: 6,
  },
  changeText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  addressPreview: {
    backgroundColor: COLORS.surfaceSecondary,
    padding: 10,
    borderRadius: RADIUS.sm,
  },
  addressLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.primary,
    marginBottom: 2,
  },
  addressStreet: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  addressSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  addressCity: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textMuted,
    marginTop: 2,
  },
  emptyAddressPrompt: {
    paddingVertical: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  emptyAddressText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.primary,
  },
  itemMiniRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },
  itemMiniImg: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSecondary,
  },
  itemMiniInfo: {
    marginLeft: 10,
    flex: 1,
  },
  itemMiniTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.text,
  },
  itemMiniQty: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  paymentOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surfaceSecondary,
    padding: 12,
    borderRadius: RADIUS.md,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  activePaymentOption: {
    borderColor: COLORS.primary,
    backgroundColor: "rgba(8, 38, 79, 0.04)",
  },
  paymentLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
  },
  paymentName: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  paymentSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  summaryKey: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  summaryVal: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
  },
  totalKey: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary,
  },
  totalVal: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.primary,
  },
  trustBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
  },
  trustBadgeText: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginLeft: 6,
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
  placeOrderBtn: {
    backgroundColor: COLORS.button,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    paddingHorizontal: 24,
  },
  placeOrderText: {
    color: COLORS.textWhite,
    fontSize: 14,
    fontWeight: "700",
  },
  successContainer: {
    flex: 1,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  successIconCircle: {
    width: 84,
    height: 84,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  successHeading: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.primary,
  },
  orderIdHighlight: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.accentOrange,
    marginTop: 4,
  },
  successMessage: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 18,
  },
  successDetailsBox: {
    width: "100%",
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    marginVertical: 24,
  },
  successRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 4,
  },
  successKey: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  successValue: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  trackOrderBtn: {
    width: "100%",
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: "center",
  },
  trackOrderText: {
    color: COLORS.textWhite,
    fontSize: 15,
    fontWeight: "700",
  },
  continueShopBtn: {
    width: "100%",
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  continueShopText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  optionalBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceSecondary,
  },
  optionalBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    color: COLORS.textMuted,
  },
  modeSwitcherContainer: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    backgroundColor: COLORS.surfaceSecondary,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  modeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  modeTabTextActive: {
    color: COLORS.textWhite,
    fontWeight: "700",
  },
  asapInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    padding: 10,
    borderRadius: RADIUS.sm,
    marginTop: 10,
  },
  asapInfoText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.accentGreen,
    fontWeight: "600",
  },
  slotSectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.textMuted,
    marginTop: 8,
    marginBottom: 6,
  },
  daysScroll: {
    flexDirection: "row",
    marginBottom: 10,
  },
  dayChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSecondary,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  dayChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayChipTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.text,
  },
  dayChipTitleActive: {
    color: "#F59E0B",
  },
  dayChipDate: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.textMuted,
    marginTop: 2,
  },
  dayChipDateActive: {
    color: "rgba(255,255,255,0.8)",
  },
  slotHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    marginBottom: 6,
  },
  leadTimeNotice: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: "500",
  },
  slotsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  slotBtn: {
    width: "48%",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
  },
  slotBtnDisabled: {
    opacity: 0.4,
    backgroundColor: COLORS.surfaceSecondary,
  },
  slotBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  slotBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.text,
  },
  slotBtnTextDisabled: {
    textDecorationLine: "line-through",
    color: COLORS.textMuted,
  },
  slotBtnTextActive: {
    color: COLORS.textWhite,
  },
  slotBtnSub: {
    fontSize: 9,
    fontWeight: "600",
    color: COLORS.textMuted,
    marginTop: 2,
  },
  slotBtnSubDisabled: {
    color: COLORS.textMuted,
  },
  slotBtnSubActive: {
    color: "#e3e9f2",
  },
  selectedSlotNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(124, 58, 237, 0.08)",
    padding: 10,
    borderRadius: RADIUS.sm,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "rgba(124, 58, 237, 0.2)",
  },
  scheduledMiniBadge: {
    backgroundColor: "#7C3AED",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  scheduledMiniBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
  selectedSlotNoticeText: {
    flex: 1,
    fontSize: 11,
    color: "#6D28D9",
    fontWeight: "600",
  },
});
