import React from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { COLORS, SPACING } from "../constants/theme";
import { getImageUrl } from "../constants/config";
import { useTranslatedText } from "../hooks/useDynamicTranslation";
import { useTranslation } from "../store/i18nStore";
import { Product } from "../types";
import { discountOf, firstVariant, unitPrice } from "../utils/unitPrice";
import { CartControl } from "./CartControl";

const CARD = 148;

const TrendingItem: React.FC<{ product: Product }> = ({ product }) => {
  const router = useRouter();
  const { t } = useTranslation();
  const name = useTranslatedText(product.name);
  const image = getImageUrl(product.images?.[0]);
  const variant = firstVariant(product);
  const mrp = Number((variant as any)?.mrp ?? product.mrp ?? 0);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => router.push(`/product/${product.id}`)}>
      <View style={styles.picture}>
        <Image source={{ uri: image }} style={styles.photo} contentFit="cover" transition={200} />
        <View style={styles.tag}>
          <Text style={styles.tagText}>
            {discountOf(product)}% {t("common.off") || "off"}
          </Text>
        </View>
        <View style={styles.cart}>
          <CartControl product={product} name={name} image={image} />
        </View>
      </View>
      <View style={styles.prices}>
        <Text style={styles.price}>₹{unitPrice(product, variant).toLocaleString("en-IN")}</Text>
        <Text style={styles.mrp}>₹{mrp.toLocaleString("en-IN")}</Text>
      </View>
      <Text style={styles.name} numberOfLines={2}>
        {name}
      </Text>
    </TouchableOpacity>
  );
};

/** "Trending This Week" on Home: a white band with large pictures that scrolls sideways. */
export const TrendingRow: React.FC<{ title: string; products: Product[] }> = ({ title, products }) => (
  <View style={styles.band}>
    <Text style={styles.title}>{title}</Text>
    <FlatList
      data={products}
      keyExtractor={(item) => item.id}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD + 12}
      decelerationRate="fast"
      contentContainerStyle={styles.row}
      renderItem={({ item }) => <TrendingItem product={item} />}
    />
  </View>
);

const styles = StyleSheet.create({
  band: { backgroundColor: COLORS.surface, paddingVertical: 18, marginTop: 18 },
  title: { fontSize: 18, fontWeight: "600", color: COLORS.primary, paddingHorizontal: SPACING.lg, marginBottom: 12 },
  row: { paddingHorizontal: SPACING.lg, gap: 12 },
  card: { width: CARD },
  picture: { width: CARD, height: CARD, borderRadius: 20, overflow: "hidden", backgroundColor: COLORS.background },
  photo: { width: "100%", height: "100%" },
  tag: { position: "absolute", left: 8, top: 8, backgroundColor: COLORS.accentGreen, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  tagText: { color: COLORS.textWhite, fontSize: 12, fontWeight: "600" },
  cart: { position: "absolute", right: 8, bottom: 8 },
  prices: { flexDirection: "row", alignItems: "baseline", gap: 7, marginTop: 10 },
  price: { fontSize: 17, fontWeight: "700", color: COLORS.primary },
  mrp: { fontSize: 12.5, color: COLORS.textMuted, textDecorationLine: "line-through" },
  name: { fontSize: 13, lineHeight: 18, color: COLORS.text, marginTop: 3 },
});
