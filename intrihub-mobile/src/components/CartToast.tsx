import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../constants/theme";
import { hideCartToast, useCartToastStore } from "../store/cartToastStore";
import { useTranslation } from "../store/i18nStore";

const WORDS = {
  cart: { note: "Added to cart", button: "View cart", path: "/(tabs)/cart" },
  cartLess: { note: "Cart updated", button: "View cart", path: "/(tabs)/cart" },
  cartRemoved: { note: "Removed from cart", button: null, path: null },
  wishlist: { note: "Added to wishlist", button: "View wishlist", path: "/wishlist" },
  wishlistRemoved: { note: "Removed from wishlist", button: null, path: null },
} as const;

/** Cart and wishlist strip above the bottom tabs. Mounted once, in the root layout. */
export const CartToast: React.FC = () => {
  const { kind, visible, name, image, quantity } = useCartToastStore();
  const words = WORDS[kind];
  // On the cart page the strip sits above the checkout bar and needs no way to the cart.
  const onCart = usePathname() === "/cart";
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (visible) setMounted(true);
    const move = Animated.timing(slide, { toValue: visible ? 1 : 0, duration: 280, useNativeDriver: true });
    move.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => move.stop();
  }, [visible, slide]);

  if (!mounted) return null;

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={[
        styles.wrap,
        {
          bottom: Math.max(insets.bottom, 10) + (onCart ? 142 : 74),
          opacity: slide,
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }],
        },
      ]}
    >
      <View style={styles.strip} accessibilityLiveRegion="polite">
        {image ? <Image source={{ uri: image }} style={styles.picture} contentFit="cover" /> : null}
        <View style={styles.words}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.note}>
            {tText(words.note)}
            {quantity > 0 ? ` · ${tText("Qty")} ${quantity}` : ""}
          </Text>
        </View>
        {words.button && !(onCart && words.path === "/(tabs)/cart") ? (
        <TouchableOpacity
          style={styles.button}
          activeOpacity={0.85}
          onPress={() => {
            hideCartToast();
            router.push(words.path as any);
          }}
        >
          <Text style={styles.buttonText}>{tText(words.button)}</Text>
        </TouchableOpacity>
        ) : null}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, alignItems: "center", zIndex: 50 },
  strip: {
    width: "100%",
    maxWidth: 460,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
  },
  picture: { width: 44, height: 44, borderRadius: 12, backgroundColor: COLORS.surface },
  words: { flex: 1, minWidth: 0 },
  name: { color: COLORS.textWhite, fontSize: 14, fontWeight: "600" },
  note: { color: COLORS.textWhite, fontSize: 12, marginTop: 2, opacity: 0.85 },
  button: { backgroundColor: COLORS.surface, borderRadius: 13, minHeight: 40, paddingHorizontal: 14, justifyContent: "center" },
  buttonText: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
});
