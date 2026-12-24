import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { COLORS, RADIUS } from "../constants/theme";
import { useCartStore } from "../store/cartStore";
import { showCartToast, showQuantityToast } from "../store/cartToastStore";
import { Product } from "../types";
import { firstVariant } from "../utils/unitPrice";

const HIT = { top: 6, bottom: 6, left: 4, right: 4 };

/** Plus button on an item card; turns into − 1 + once the item is in the cart. */
export const CartControl: React.FC<{ product: Product; name: string; image: string }> = ({ product, name, image }) => {
  const { items, addItem, updateQuantity } = useCartStore();
  const variant = firstVariant(product);

  // The cart line of the option the card shows, or else of any other option of the item
  const line =
    items.find((i) => i.id === `${product.id}_${variant?.id || "default"}`) ||
    items.find((i) => i.product.id === product.id);

  const change = (e: any, by: number) => {
    e.stopPropagation?.();
    if (!line) return;
    updateQuantity(line.id, line.quantity + by);
    showQuantityToast(name, image, line.quantity, line.quantity + by);
  };

  if (!line) {
    return (
      <TouchableOpacity
        style={styles.add}
        activeOpacity={0.8}
        hitSlop={HIT}
        accessibilityLabel="Add to cart"
        onPress={(e: any) => {
          e.stopPropagation?.();
          addItem(product, variant, 1);
          showCartToast(name, image, "cart", 1);
        }}
      >
        <Plus size={17} color={COLORS.textWhite} />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.stepper}>
      <TouchableOpacity style={styles.step} onPress={(e) => change(e, -1)} hitSlop={HIT} accessibilityLabel="Remove one">
        <Minus size={15} color={COLORS.textWhite} />
      </TouchableOpacity>
      <Text style={styles.count}>{line.quantity}</Text>
      <TouchableOpacity style={styles.step} onPress={(e) => change(e, 1)} hitSlop={HIT} accessibilityLabel="Add one more">
        <Plus size={15} color={COLORS.textWhite} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  add: { width: 34, height: 34, borderRadius: RADIUS.full, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", height: 34, borderRadius: RADIUS.full, backgroundColor: COLORS.primary },
  step: { width: 32, height: 34, alignItems: "center", justifyContent: "center" },
  count: { minWidth: 20, textAlign: "center", color: COLORS.textWhite, fontSize: 14, fontWeight: "600" },
});
