"use client";

import { create } from "zustand";

type CartToastState = {
  isOpen: boolean;
  productName: string;
  quantity: number;
  message?: string;
  image?: string;
  /** Whether the toast offers a way to the cart. */
  cartLink: boolean;
  toastKey: number;
  timerId: any;
  showToast: (params: { productName: string; quantity?: number; message?: string; image?: string; cartLink?: boolean }) => void;
  hideToast: () => void;
};

export const useCartToastStore = create<CartToastState>((set, get) => ({
  isOpen: false,
  productName: "",
  quantity: 1,
  message: undefined,
  image: undefined,
  cartLink: true,
  toastKey: 0,
  timerId: null,

  showToast: ({ productName, quantity = 1, message, image, cartLink = true }) => {
    const { timerId, toastKey } = get();
    if (timerId) {
      clearTimeout(timerId);
    }

    const newTimerId = setTimeout(() => {
      set({ isOpen: false, timerId: null });
    }, 3000);

    set({
      isOpen: true,
      productName,
      quantity,
      message,
      image,
      cartLink,
      toastKey: toastKey + 1,
      timerId: newTimerId,
    });
  },

  hideToast: () => {
    const { timerId } = get();
    if (timerId) {
      clearTimeout(timerId);
    }
    set({ isOpen: false, timerId: null });
  },
}));

export function showCartToast(productName: string, quantity = 1, message?: string, image?: string | null) {
  useCartToastStore.getState().showToast({ productName, quantity, message, image: image || undefined });
}
