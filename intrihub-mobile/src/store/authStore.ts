import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { User, Address } from "../types";
import { getProfile, logout as apiLogout } from "../api/auth";
import { getStoredAccessToken } from "../api/client";
import { syncLanguageToAccount } from "./i18nStore";

// Push the app's chosen language to the account once per signed-in user per app run.
let languageSyncedFor: string | null = null;
function syncLanguageOnce(user: { id?: string } | null) {
  const id = user?.id ? String(user.id) : null;
  if (!id || languageSyncedFor === id) return;
  languageSyncedFor = id;
  syncLanguageToAccount().catch(() => {});
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  selectedAddress: Address | null;
  
  // Actions
  initAuth: () => Promise<void>;
  setUser: (user: User | null) => void;
  setSelectedAddress: (address: Address | null) => void;
  logout: () => Promise<void>;
}

const SELECTED_ADDRESS_KEY = "intrihub_selected_address";
const CACHED_USER_KEY = "intrihub_user";

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  selectedAddress: null,

  initAuth: async () => {
    try {
      set({ isLoading: true });
      const token = await getStoredAccessToken();
      if (!token) {
        set({ user: null, isAuthenticated: false });
        return;
      }

      let cachedUser: User | null = null;
      try {
        const storedUserStr = await AsyncStorage.getItem(CACHED_USER_KEY);
        if (storedUserStr) cachedUser = JSON.parse(storedUserStr);
      } catch {}

      let savedAddress: Address | null = null;
      try {
        const storedAddrStr = await AsyncStorage.getItem(SELECTED_ADDRESS_KEY);
        if (storedAddrStr) savedAddress = JSON.parse(storedAddrStr);
      } catch {}

      if (cachedUser) {
        if (!savedAddress && cachedUser.addresses && cachedUser.addresses.length > 0) {
          savedAddress = cachedUser.addresses.find((a) => a.isDefault) || cachedUser.addresses[0];
        }
        set({
          user: cachedUser,
          isAuthenticated: true,
          selectedAddress: savedAddress,
        });
      }

      const res = await getProfile().catch(() => null);
      if (res?.success && res.user) {
        if (!savedAddress && res.user.addresses && res.user.addresses.length > 0) {
          savedAddress = res.user.addresses.find((a) => a.isDefault) || res.user.addresses[0];
        }
        await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(res.user)).catch(() => {});
        set({
          user: res.user,
          isAuthenticated: true,
          selectedAddress: savedAddress,
        });
      } else if (!cachedUser) {
        set({ user: null, isAuthenticated: false });
      }
    } catch (e) {
      console.warn("[initAuth] Failed to initialize auth:", e);
      set({ user: null, isAuthenticated: false });
    } finally {
      set({ isLoading: false });
    }
  },

  setUser: (user: User | null) => {
    let defaultAddress: Address | null = null;
    if (user?.addresses && user.addresses.length > 0) {
      defaultAddress = user.addresses.find((a) => a.isDefault) || user.addresses[0];
    }
    const { user: previous, selectedAddress: chosen } = get();
    // Same person: keep the address they picked. A profile refresh must not switch it back to the default.
    const keepChosen = Boolean(chosen && user && previous?.id === user.id);
    set({
      user,
      isAuthenticated: Boolean(user),
      selectedAddress: keepChosen ? chosen : defaultAddress || chosen,
    });
    if (user) {
      AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user)).catch(() => {});
      syncLanguageOnce(user);
    } else {
      AsyncStorage.removeItem(CACHED_USER_KEY).catch(() => {});
    }
  },

  setSelectedAddress: (address: Address | null) => {
    set({ selectedAddress: address });
    if (address) {
      AsyncStorage.setItem(SELECTED_ADDRESS_KEY, JSON.stringify(address)).catch(() => {});
    } else {
      AsyncStorage.removeItem(SELECTED_ADDRESS_KEY).catch(() => {});
    }
  },

  logout: async () => {
    await apiLogout();
    await AsyncStorage.removeItem(SELECTED_ADDRESS_KEY).catch(() => {});
    await AsyncStorage.removeItem(CACHED_USER_KEY).catch(() => {});
    set({ user: null, isAuthenticated: false, selectedAddress: null });
  },
}));
