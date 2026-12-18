"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CustomerAddress {
  id: string;
  name: string;
  phone: string;
  pincode: string;
  line1: string;
  line2?: string;
  houseNumber?: string;
  buildingName?: string;
  floor?: string;
  street?: string;
  area?: string;
  city: string;
  district?: string;
  state: string;
  country?: string;
  landmark?: string;
  label: "Home" | "Work" | "Site" | "Other" | string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  source?: "GPS" | "MAP_PIN" | "SEARCH" | "MANUAL" | string;
  deliveryInstructions?: string;
  formattedAddress?: string;
  isDefault?: boolean;
}

export interface CustomerUser {
  id: string;
  phone: string;
  name?: string;
  email?: string;
  avatar?: string;
  birthday?: string | null;
  addresses: CustomerAddress[];
  defaultAddressId?: string;
  phoneVerified: boolean;
  createdAt: string;
}

export type AuthIntent =
  | { type: "checkout" }
  | { type: "buy_now"; data: { productId: string; variantId: string; quantity: number } }
  | null;

interface AuthState {
  user: CustomerUser | null;
  isAuthenticated: boolean;
  isLoginModalOpen: boolean;
  pendingIntent: AuthIntent;
  activeOtpCode: string | null;
  otpSentAt: number | null;
  emailOtpSentAt: number | null;
  _hasHydrated: boolean; // true once localStorage rehydration is complete

  // Actions
  openLoginModal: (intent?: AuthIntent) => void;
  closeLoginModal: () => void;
  sendOtp: (phone: string) => Promise<{ success: boolean; message: string; simulatedOtp?: string }>;
  verifyOtp: (phone: string, otp: string) => Promise<{ success: boolean; message: string }>;
  sendEmailOtp: (email: string) => Promise<{ success: boolean; message: string }>;
  verifyEmailOtp: (email: string, otp: string) => Promise<{ success: boolean; message: string }>;
  /** Signs in with the user the server returned after WhatsApp mobile-number verification. */
  completePhoneLogin: (rawUser: any) => void;
  googleSignIn: (userData: {
    userId?: string;
    name: string;
    email: string;
    avatar?: string;
    phone?: string;
    phoneVerified?: boolean;
    createdAt?: string;
  }) => Promise<void>;
  updateProfile: (data: { name?: string | null; email?: string | null; avatar?: string | null; birthday?: string | null }) => Promise<{ success: boolean; message?: string }>;
  updateUserPhone: (phone: string) => Promise<{ success: boolean; message?: string }>;
  syncUserWithDb: () => Promise<void>;
  logout: () => void;
  setHasHydrated: (v: boolean) => void;

  // Address Actions
  addAddress: (address: Omit<CustomerAddress, "id">) => CustomerAddress;
  updateAddress: (id: string, address: Partial<CustomerAddress>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoginModalOpen: false,
      pendingIntent: null,
      activeOtpCode: null,
      otpSentAt: null,
      emailOtpSentAt: null,
      _hasHydrated: false,

      setHasHydrated: (v) => set({ _hasHydrated: v }),

      openLoginModal: (intent = null) => {
        set({ isLoginModalOpen: true, pendingIntent: intent });
      },

      closeLoginModal: () => {
        set({ isLoginModalOpen: false, pendingIntent: null, activeOtpCode: null });
      },

      sendOtp: async (phone: string) => {
        const cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone.length !== 10) {
          return { success: false, message: "Please enter a valid 10-digit mobile number." };
        }

        // Generate 6-digit simulated OTP for testing
        const generatedOtp = "123456";
        set({ activeOtpCode: generatedOtp, otpSentAt: Date.now() });

        return {
          success: true,
          message: `OTP sent to +91 ${cleanPhone}. (Demo code: 123456)`,
          simulatedOtp: generatedOtp,
        };
      },

      verifyOtp: async (phone: string, otp: string) => {
        const cleanPhone = phone.replace(/\D/g, "");
        const currentOtp = get().activeOtpCode;

        // The old demo flow accepted "123456" for any number, checked only in the browser.
        // Phone sign-in must be verified by the server: until that exists, use Email OTP or Google.
        if (!currentOtp || otp !== currentOtp || currentOtp === "123456") {
          return { success: false, message: "Phone OTP sign-in is not available. Please continue with Email or Google." };
        }

        // Explicit defense-in-depth: Clear any existing session before logging in new user
        set({ user: null, isAuthenticated: false });

        try {
          const { upsertCustomerUser } = await import("@/lib/actions/auth");
          const res = await upsertCustomerUser({
            phone: cleanPhone,
            name: `User ${cleanPhone.slice(-4)}`,
          });

          if (res.success && res.user) {
            const loggedUser: CustomerUser = {
              id: res.user.id,
              phone: res.user.phone,
              name: res.user.name,
              email: res.user.email,
              avatar: res.user.avatar,
              addresses: res.user.addresses || [],
              defaultAddressId: res.user.defaultAddressId || res.user.addresses?.[0]?.id,
              phoneVerified: true,
              createdAt: res.user.createdAt,
            };

            set({
              user: loggedUser,
              isAuthenticated: true,
              isLoginModalOpen: false,
              activeOtpCode: null,
            });

            return { success: true, message: "Logged in successfully!" };
          }
        } catch (e) {
          console.error("Failed to authenticate user via phone:", e);
        }

        // Fallback user if DB is unreachable
        const loggedUser: CustomerUser = {
          id: `usr-${Date.now()}`,
          phone: cleanPhone,
          name: `User ${cleanPhone.slice(-4)}`,
          addresses: [],
          phoneVerified: true,
          createdAt: new Date().toISOString(),
        };

        set({
          user: loggedUser,
          isAuthenticated: true,
          isLoginModalOpen: false,
          activeOtpCode: null,
        });

        return { success: true, message: "Logged in successfully!" };
      },

      googleSignIn: async (userData) => {
        const userId = userData.userId || "";
        const realPhone = userData.phone && !userData.phone.startsWith("google_") && !userData.phone.startsWith("email_") ? userData.phone.replace(/\D/g, "").slice(-10) : "";
        const cleanEmail = userData.email?.trim().toLowerCase();
        const autoEmailAvatar = cleanEmail ? `https://unavatar.io/${encodeURIComponent(cleanEmail)}?fallback=false` : undefined;
        const resolvedImmediateAvatar = userData.avatar || autoEmailAvatar || undefined;

        // 1. Explicit clean session start: populate user state immediately
        const immediateUser: CustomerUser = {
          id: userId || `usr-google-${Date.now()}`,
          phone: realPhone,
          name: userData.name,
          email: userData.email,
          avatar: resolvedImmediateAvatar,
          addresses: [],
          defaultAddressId: undefined,
          phoneVerified: Boolean(userData.phoneVerified),
          createdAt: userData.createdAt || new Date().toISOString(),
        };

        set({
          user: immediateUser,
          isAuthenticated: true,
          isLoginModalOpen: false,
        });

        // Set browser session cookie for instant cross-tab / SSR persistence
        if (typeof document !== "undefined" && immediateUser.avatar) {
          try {
            const sessionPayload = {
              userId: immediateUser.id,
              name: immediateUser.name,
              email: immediateUser.email,
              avatar: immediateUser.avatar,
              phone: immediateUser.phone,
              phoneVerified: immediateUser.phoneVerified,
              createdAt: immediateUser.createdAt,
            };
            const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(sessionPayload))));
            document.cookie = `intrihub_session=${b64}; max-age=${60 * 60 * 24 * 7}; path=/; SameSite=Lax`;
          } catch {}
        }

        // 2. Fetch real DB data (phone + addresses + avatar) for THIS specific user
        try {
          const { getDbUser, getDbUserByEmail } = await import("@/lib/actions/auth");
          let dbUser = null;
          if (userId && !userId.startsWith("usr-")) {
            dbUser = await getDbUser(userId);
          }
          if (!dbUser && userData.email) {
            dbUser = await getDbUserByEmail(userData.email);
          }

          if (dbUser) {
            // Resolve real phone if verified in DB
            const dbPhone = dbUser.phone && !dbUser.phone.startsWith("google_") && !dbUser.phone.startsWith("email_") ? dbUser.phone.replace(/\D/g, "").slice(-10) : "";
            const resolvedPhone = dbPhone || realPhone;

            const addresses: CustomerAddress[] = (dbUser.addresses || []).map((a: any) => ({
              id: a.id,
              name: dbUser.name || userData.name || "Customer",
              phone: resolvedPhone,
              pincode: a.pincode || "",
              line1: a.street || "",
              line2: "",
              city: a.city || "Bangalore",
              state: a.state || "Karnataka",
              landmark: a.landmark || "",
              label: (a.label as any) || "Home",
              isDefault: Boolean(a.isDefault),
            }));

            const resolvedAvatar =
              userData.avatar ||
              dbUser.avatar ||
              autoEmailAvatar ||
              undefined;

            set((state) => {
              // Safety: only update if state is still this same email/user
              if (!state.user || (state.user.email && state.user.email !== userData.email)) return state;
              const finalAvatar = resolvedAvatar || state.user.avatar || undefined;
              return {
                user: {
                  ...state.user,
                  id: dbUser.id,
                  avatar: finalAvatar,
                  phone: resolvedPhone,
                  phoneVerified: dbUser.phoneVerified,
                  addresses,
                  defaultAddressId: addresses.find((a) => a.isDefault)?.id || addresses[0]?.id,
                },
              };
            });
          }
        } catch (e) {
          console.error("Failed to load user data in background:", e);
        }
      },

      sendEmailOtp: async (email: string) => {
        try {
          const { sendEmailOtp } = await import("@/lib/actions/email-otp");
          const res = await sendEmailOtp(email);
          if (res.success) {
            set({ emailOtpSentAt: Date.now() });
          }
          return res;
        } catch (e) {
          console.error("sendEmailOtp error:", e);
          return { success: false, message: "Failed to send email OTP. Please try again." };
        }
      },

      completePhoneLogin: (rawUser: any) => {
        if (!rawUser?.id) return;
        const realPhone = String(rawUser.phone || "").replace(/\D/g, "").slice(-10);
        const addresses: CustomerAddress[] = (rawUser.addresses || []).map((a: any) => ({
          id: a.id,
          name: rawUser.name || "Customer",
          phone: realPhone,
          pincode: a.pincode || "",
          line1: a.street || "",
          line2: "",
          city: a.city || "Bangalore",
          state: a.state || "Karnataka",
          landmark: a.landmark || "",
          label: (a.label as any) || "Home",
          isDefault: Boolean(a.isDefault),
        }));
        const loggedUser: CustomerUser = {
          id: rawUser.id,
          phone: realPhone,
          name: rawUser.name || `Customer ${realPhone.slice(-4)}`,
          email: rawUser.email || "",
          avatar: rawUser.avatar || undefined,
          addresses,
          defaultAddressId: addresses.find((a) => a.isDefault)?.id || addresses[0]?.id,
          phoneVerified: true,
          createdAt: rawUser.createdAt ? new Date(rawUser.createdAt).toISOString() : new Date().toISOString(),
        } as CustomerUser;
        set({ user: loggedUser, isAuthenticated: true, isLoginModalOpen: false });
      },

      verifyEmailOtp: async (email: string, otp: string) => {
        try {
          const { verifyEmailOtp } = await import("@/lib/actions/email-otp");
          const res = await verifyEmailOtp(email, otp);
          if (res.success && res.userId && res.user) {
            const rawUser = res.user;
            const cleanEmail = email.trim().toLowerCase();
            const userPhone = rawUser.phone || "";
            const realPhone = (userPhone && !userPhone.startsWith("email_") && !userPhone.startsWith("google_"))
              ? userPhone.replace(/\D/g, "").slice(-10)
              : "";
            const addresses: CustomerAddress[] = (rawUser.addresses || []).map((a: any) => ({
              id: a.id,
              name: rawUser.name || "Customer",
              phone: realPhone,
              pincode: a.pincode || "",
              line1: a.street || "",
              line2: "",
              city: a.city || "Bangalore",
              state: a.state || "Karnataka",
              landmark: a.landmark || "",
              label: (a.label as any) || "Home",
              isDefault: Boolean(a.isDefault),
            }));

            const autoAvatar = `https://unavatar.io/${encodeURIComponent(cleanEmail)}?fallback=false`;
            const resolvedAvatar = rawUser.avatar || autoAvatar;

            const loggedUser: CustomerUser = {
              id: rawUser.id,
              phone: realPhone,
              name: rawUser.name || email.split("@")[0],
              email: rawUser.email || cleanEmail,
              avatar: resolvedAvatar,
              addresses,
              defaultAddressId: addresses.find((a) => a.isDefault)?.id || addresses[0]?.id,
              phoneVerified: Boolean(rawUser.phoneVerified),
              createdAt: rawUser.createdAt ? new Date(rawUser.createdAt).toISOString() : new Date().toISOString(),
            };

            // Set state instantly
            set({
              user: loggedUser,
              isAuthenticated: true,
              isLoginModalOpen: false,
              emailOtpSentAt: null,
            });

            // Set browser session cookie for instant cross-tab / SSR persistence
            if (typeof document !== "undefined") {
              try {
                const sessionPayload = {
                  userId: loggedUser.id,
                  name: loggedUser.name,
                  email: loggedUser.email,
                  avatar: loggedUser.avatar,
                  phone: loggedUser.phone,
                  phoneVerified: loggedUser.phoneVerified,
                  createdAt: loggedUser.createdAt,
                };
                const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(sessionPayload))));
                document.cookie = `intrihub_session=${b64}; max-age=${60 * 60 * 24 * 7}; path=/; SameSite=Lax`;
              } catch {}
            }

            // Background DB sync to fetch full addresses without blocking UI
            const targetUserId = res.userId;
            if (targetUserId) {
              import("@/lib/actions/auth").then(({ getDbUser }) => {
                getDbUser(targetUserId).then((dbUser) => {
                  if (dbUser) {
                    set((state) => {
                      if (!state.user || state.user.id !== dbUser.id) return state;
                      const finalAvatar = dbUser.avatar || state.user.avatar || autoAvatar;
                      return {
                        user: {
                          ...state.user,
                          name: dbUser.name || state.user.name,
                          avatar: finalAvatar,
                        },
                      };
                    });
                  }
                }).catch(() => {});
              }).catch(() => {});
            }

            return { success: true, message: "Logged in successfully!" };
          }
          return { success: res.success, message: res.message };
        } catch (e) {
          console.error("verifyEmailOtp error:", e);
          return { success: false, message: "Verification failed. Please try again." };
        }
      },

      updateProfile: async (data) => {
        const currentUser = get().user;
        if (!currentUser) return { success: false, message: "Not logged in" };

        const targetName = data.name !== undefined ? (data.name?.trim() || "") : currentUser.name;
        const targetEmail = data.email !== undefined ? (data.email?.trim().toLowerCase() || "") : currentUser.email;
        const targetAvatar = data.avatar !== undefined ? (data.avatar || undefined) : currentUser.avatar;
        const targetBirthday = data.birthday !== undefined ? (data.birthday || null) : currentUser.birthday;

        try {
          const { updateUserProfile } = await import("@/lib/actions/auth");
          const res = await updateUserProfile(currentUser.id, {
            name: targetName,
            email: targetEmail,
            avatar: targetAvatar,
            birthday: targetBirthday,
          });

          if (res.success && res.user) {
            set((state) => ({
              user: state.user
                ? {
                    ...state.user,
                    id: res.user.id || state.user.id,
                    name: res.user.name || targetName,
                    email: res.user.email || targetEmail,
                    avatar: res.user.avatar !== undefined ? (res.user.avatar || undefined) : targetAvatar,
                    birthday: res.user.birthday !== undefined ? res.user.birthday : targetBirthday,
                    phone: res.user.phone || state.user.phone,
                  }
                : null,
            }));
            return { success: true, message: "Profile updated successfully!" };
          }
        } catch (e: any) {
          console.error("Failed to update profile on backend:", e);
        }

        // Local state update fallback
        set((state) => ({
          user: state.user
            ? {
                ...state.user,
                name: targetName,
                email: targetEmail,
                avatar: targetAvatar,
                birthday: targetBirthday,
              }
            : null,
        }));

        return { success: true, message: "Profile updated!" };
      },

      updateUserPhone: async (phone: string) => {
        const cleanPhone = phone.replace(/\D/g, "").slice(-10);
        if (cleanPhone.length !== 10) return { success: false, message: "Enter a valid 10-digit mobile number" };
        const currentUser = get().user;
        if (!currentUser) return { success: false, message: "Not logged in" };
        try {
          const { updateUserPhoneInDb } = await import("@/lib/actions/auth");
          const res = await updateUserPhoneInDb(currentUser.id, cleanPhone, currentUser.email);
          if (res.success) {
            set((state) => ({
              user: state.user
                ? {
                    ...state.user,
                    id: res.userId || state.user.id,
                    phone: cleanPhone,
                    phoneVerified: true,
                  }
                : null,
            }));
            return { success: true, message: "Mobile number linked successfully!" };
          }
          return { success: false, message: res.error || "Failed to update phone" };
        } catch (e: any) {
          return { success: false, message: e?.message || "Failed to update phone" };
        }
      },

      syncUserWithDb: async () => {
        const currentUser = get().user;
        if (!currentUser) return;
        try {
          const { getDbUser, getDbUserByEmail } = await import("@/lib/actions/auth");
          let dbUser = null;
          if (currentUser.id && !currentUser.id.startsWith("usr-")) {
            dbUser = await getDbUser(currentUser.id);
          }
          if (!dbUser && currentUser.email) {
            dbUser = await getDbUserByEmail(currentUser.email);
          }
          if (dbUser) {
            set((state) => {
              if (!state.user) return state;
              const dbPhone =
                dbUser.phone && !dbUser.phone.startsWith("google_") && !dbUser.phone.startsWith("email_")
                  ? dbUser.phone.replace(/\D/g, "").slice(-10)
                  : state.user.phone;
              const cleanEmail = (dbUser.email || state.user.email)?.trim().toLowerCase();
              const autoAvatar = cleanEmail ? `https://unavatar.io/${encodeURIComponent(cleanEmail)}?fallback=false` : undefined;
              const resolvedAvatar = dbUser.avatar || state.user.avatar || autoAvatar;
              return {
                user: {
                  ...state.user,
                  id: dbUser.id,
                  name: dbUser.name || state.user.name,
                  avatar: resolvedAvatar,
                  phone: dbPhone,
                  phoneVerified: dbUser.phoneVerified,
                  birthday: dbUser.birthday ? new Date(dbUser.birthday).toISOString().slice(0, 10) : (state.user.birthday || null),
                },
              };
            });
          }
        } catch (e) {
          console.error("Failed to sync user with DB:", e);
        }
      },

      logout: () => {
        set({ user: null, isAuthenticated: false, pendingIntent: null, activeOtpCode: null });
        if (typeof window !== "undefined") {
          try {
            const { useNotificationsStore } = require("@/lib/notifications-store");
            useNotificationsStore.getState().reset();
          } catch {}
          try {
            const { useDeliveryAddressStore } = require("@/lib/delivery-address-store");
            useDeliveryAddressStore.setState({ selectedAddress: null, savedAddresses: [] });
          } catch {}
          try {
            localStorage.removeItem("intrihub-customer-auth");
            localStorage.removeItem("tiletra-customer-auth");
            localStorage.removeItem("intrihub-notifications");
            localStorage.removeItem("intrihub-notifications-v2");
            localStorage.removeItem("intrihub_delivery_address_store");
            sessionStorage.clear();
            document.cookie = "intrihub_session=; max-age=0; path=/;";
            document.cookie = "tiletra_session=; max-age=0; path=/;";
            document.cookie = "oauth_state=; max-age=0; path=/;";
          } catch {}
        }
      },

      addAddress: (addressData) => {
        const newAddress: CustomerAddress = {
          ...addressData,
          id: `addr-${Date.now()}`,
        };

        set((state) => {
          if (!state.user) return state;
          const addresses = [...state.user.addresses, newAddress];
          const isFirst = addresses.length === 1;
          return {
            user: {
              ...state.user,
              addresses,
              defaultAddressId: isFirst || newAddress.isDefault ? newAddress.id : state.user.defaultAddressId,
            },
          };
        });

        // Persist to DB in background if user is authenticated
        const currentUser = get().user;
        if (currentUser?.id) {
          import("@/lib/actions/auth").then(({ saveUserAddress }) => {
            saveUserAddress(currentUser.id, newAddress).catch((e) =>
              console.error("Failed to save address to DB:", e)
            );
          });
        }

        return newAddress;
      },

      updateAddress: (id, updates) => {
        set((state) => {
          if (!state.user) return state;
          const addresses = state.user.addresses.map((a) => (a.id === id ? { ...a, ...updates } : a));
          return {
            user: {
              ...state.user,
              addresses,
            },
          };
        });
      },

      deleteAddress: (id) => {
        set((state) => {
          if (!state.user) return state;
          const addresses = state.user.addresses.filter((a) => a.id !== id);
          return {
            user: {
              ...state.user,
              addresses,
              defaultAddressId: state.user.defaultAddressId === id ? addresses[0]?.id : state.user.defaultAddressId,
            },
          };
        });
      },

      setDefaultAddress: (id) => {
        set((state) => {
          if (!state.user) return state;
          const addresses = state.user.addresses.map((a) => ({
            ...a,
            isDefault: a.id === id,
          }));
          return {
            user: {
              ...state.user,
              addresses,
              defaultAddressId: id,
            },
          };
        });
      },
    }),
    {
      name: "intrihub-customer-auth",
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

export const useAuthHydrated = () => useAuthStore((s) => s._hasHydrated);

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export const useAuthStatus = (): AuthStatus => {
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  if (!hasHydrated) return "loading";
  if (isAuthenticated && user) return "authenticated";
  return "unauthenticated";
};
