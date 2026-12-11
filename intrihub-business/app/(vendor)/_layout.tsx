import React, { useEffect } from "react";
import { Tabs } from "expo-router";
import { LayoutDashboard, Package, ShoppingCart, IndianRupee, User } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { COLORS } from "../../src/constants/theme";
import { useTranslation } from "../../src/store/i18nStore";
import { fetchVendorOrders } from "../../src/api/vendor";
import { isAcceptPendingOrder, isNewOrderForVendor } from "../../src/utils/orderStatus";
import { triggerOrderAlertSafely } from "../../src/hooks/usePushNotifications";
import { useOrderAlertStore } from "../../src/store/orderAlertStore";

export default function VendorTabsLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const bottomInset = Math.max(insets.bottom, 12);

  const { data: ordersData } = useQuery({
    queryKey: ["vendor-orders", "all"],
    queryFn: () => fetchVendorOrders("all"),
    refetchInterval: 15000,
  });
  const ordersList = ordersData?.orders || [];
  const newOrdersCount = ordersList.filter((o) =>
    isNewOrderForVendor(o.fulfillmentStatus)
  ).length;

  useEffect(() => {
    const pendingOrder = ordersList.find((o) => isAcceptPendingOrder(o.fulfillmentStatus));
    if (!pendingOrder) return;

    const { isOpen } = useOrderAlertStore.getState();
    if (isOpen) return;

    const items = Array.isArray(pendingOrder.items) ? pendingOrder.items : [];
    const totalItemsCount =
      Number(pendingOrder.itemsCount) ||
      items.reduce((sum: number, item: any) => sum + (Number(item?.quantity) || 1), 0) ||
      items.length ||
      1;
    const itemImages = [
      ...(Array.isArray(pendingOrder.images) ? pendingOrder.images : []),
      ...(Array.isArray(pendingOrder.itemImages) ? pendingOrder.itemImages : []),
      ...items.map((item: any) => item?.product?.images?.[0] || item?.productImage || item?.image),
    ].filter((img: any): img is string => typeof img === "string" && img.trim().length > 0);
    const firstItemName =
      items[0]?.productName || items[0]?.product?.name || items[0]?.name || undefined;

    triggerOrderAlertSafely({
      orderId: String(pendingOrder.orderId || pendingOrder.splitId),
      splitId: String(pendingOrder.splitId),
      customerName: pendingOrder.customerName || "Customer",
      customerPhone: pendingOrder.customerPhone || undefined,
      totalAmount: Number(pendingOrder.subtotal ?? 0),
      itemsCount: totalItemsCount,
      itemName: firstItemName,
      image: itemImages[0],
      images: itemImages,
      createdAt: pendingOrder.createdAt,
      isAutoAccepted: false,
      requiresManualApproval: true,
      warning:
        pendingOrder.deliveryAddress ||
        pendingOrder.shippingAddress?.address ||
        pendingOrder.shippingAddress?.city ||
        "Tap Accept Order before SLA expires",
    });
  }, [ordersList]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.accentOrange,
        tabBarInactiveTintColor: COLORS.textTertiary,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          height: 56 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "800",
          marginTop: -2,
        },
        tabBarItemStyle: {
          paddingBottom: 4,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t("tabs.dashboard") || "Dashboard",
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: t("tabs.products") || "Products",
          tabBarIcon: ({ color, size }) => <Package size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t("tabs.orders") || "Orders",
          tabBarBadge: newOrdersCount > 0 ? newOrdersCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: "#EA580C",
            color: "#FFFFFF",
            fontSize: 10,
            fontWeight: "800",
          },
          tabBarIcon: ({ color, size }) => <ShoppingCart size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: t("tabs.earnings") || "Earnings",
          tabBarIcon: ({ color, size }) => <IndianRupee size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("tabs.profile") || "Profile",
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="add-product"
        options={{
          href: null, // Hidden from tab bar
        }}
      />
      <Tabs.Screen
        name="product/[id]"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="order/[id]"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="support"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
