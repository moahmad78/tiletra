import { unitPrice } from "../utils/unitPrice";
import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Product, ProductVariant, CartItem } from "../types";
import { syncCart } from "../api/cart";
import { useAuthStore } from "./authStore";

const CART_STORAGE_KEY = "intrihub_mobile_cart_v1";

interface CartState {
  items: CartItem[];
  isLoaded: boolean;

  // Actions
  loadCart: () => Promise<void>;
  addItem: (product: Product, variant?: ProductVariant | null, quantity?: number) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  
  // Computed helpers
  getItemCount: () => number;
  getSubtotal: () => number;
  getDeliveryFee: () => number;
  getTotal: () => number;
  syncWithServer: () => Promise<void>;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  isLoaded: false,

  loadCart: async () => {
    try {
      const stored = await AsyncStorage.getItem(CART_STORAGE_KEY);
      if (stored) {
        const saved: CartItem[] = JSON.parse(stored);
        // Carts saved by older versions can hold a wrong total: work it out again.
        set({ items: saved.map((i) => ({ ...i, calculatedPrice: i.quantity * unitPrice(i.product, i.variant) })), isLoaded: true });
      } else {
        set({ items: [], isLoaded: true });
      }
    } catch {
      set({ items: [], isLoaded: true });
    }
  },

  addItem: (product: Product, variant: ProductVariant | null = null, quantity = 1) => {
    const currentItems = [...get().items];
    const variantId = variant?.id || "default";
    const itemId = `${product.id}_${variantId}`;

    // Calculate item unit price
    const each = unitPrice(product, variant);

    const existingIndex = currentItems.findIndex((item) => item.id === itemId);

    if (existingIndex > -1) {
      const total = currentItems[existingIndex].quantity + quantity;
      currentItems[existingIndex] = { ...currentItems[existingIndex], quantity: total, calculatedPrice: total * each };
    } else {
      currentItems.push({
        id: itemId,
        product,
        variant,
        quantity,
        calculatedPrice: quantity * each,
      });
    }

    set({ items: currentItems });
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(currentItems)).catch(() => {});
    get().syncWithServer();
  },

  removeItem: (itemId: string) => {
    const filtered = get().items.filter((item) => item.id !== itemId);
    set({ items: filtered });
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(filtered)).catch(() => {});
    get().syncWithServer();
  },

  updateQuantity: (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      get().removeItem(itemId);
      return;
    }

    const updated = get().items.map((item) => {
      if (item.id === itemId) {
        const each = unitPrice(item.product, item.variant);

        return {
          ...item,
          quantity,
          calculatedPrice: quantity * each,
        };
      }
      return item;
    });

    set({ items: updated });
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
    get().syncWithServer();
  },

  clearCart: () => {
    set({ items: [] });
    AsyncStorage.removeItem(CART_STORAGE_KEY).catch(() => {});
    get().syncWithServer();
  },

  getItemCount: () => {
    return get().items.reduce((sum, item) => sum + item.quantity, 0);
  },

  getSubtotal: () => {
    return get().items.reduce((sum, item) => sum + item.calculatedPrice, 0);
  },

  getDeliveryFee: () => {
    // Delivery fee turned off - Free delivery on all orders
    return 0;
  },

  getTotal: () => {
    return get().getSubtotal() + get().getDeliveryFee();
  },

  syncWithServer: async () => {
    try {
      const authState = useAuthStore.getState();
      if (!authState.isAuthenticated || !authState.user?.id) return;

      const payload = get().items.map((i) => ({
        productId: i.product.id,
        variantId: i.variant?.id || "default",
        quantity: i.quantity,
      }));

      await syncCart(payload);
    } catch {
      // Offline or sync failure is non-blocking
    }
  },
}));
