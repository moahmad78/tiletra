"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore, useAuthHydrated, useAuthStatus } from "@/lib/auth-store";
import { useCartStore } from "@/lib/cart-store";
import LoginFlow from "@/components/auth/LoginFlow";
import { AUTH_COLORS, AuthLogo, OfficialSiteNote, TermsLine } from "@/components/auth/login-kit";

/** Customer login popup (opened from Buy Now, checkout, account, header). */
export default function LoginModal() {
  const { isLoginModalOpen, closeLoginModal, sendEmailOtp, verifyEmailOtp, completePhoneLogin, pendingIntent } = useAuthStore();
  const { setBuyNowItem } = useCartStore();
  // OAuth error coming back in the URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const authErr = new URLSearchParams(window.location.search).get("auth_error");
    if (!authErr) return;
    toast.error(
      authErr === "google_not_configured"
        ? "Google sign-in is temporarily disabled. Please log in with your mobile number or email."
        : `Sign in notice: ${authErr.replace(/_/g, " ")}. Please try again.`
    );
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  // Close with Escape
  useEffect(() => {
    if (!isLoginModalOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeLoginModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLoginModalOpen, closeLoginModal]);

  const isHydrated = useAuthHydrated();
  const authStatus = useAuthStatus();
  if (!isHydrated || !isLoginModalOpen || authStatus === "loading") return null;

  // A full page load: right after login the page still has calls running, and those pull a soft move back to the old page.
  const handlePostLogin = async () => {
    if (pendingIntent?.type === "checkout") {
      window.location.assign("/checkout");
    } else if (pendingIntent?.type === "buy_now") {
      const { productId, variantId, quantity } = pendingIntent.data;
      try {
        const { getProductById } = await import("@/lib/actions/products");
        const prod = await getProductById(productId);
        if (prod) {
          const variant = prod.variants.find((v) => v.id === variantId) || prod.variants[0];
          setBuyNowItem({ product: prod, variant, quantity });
        }
      } catch (e) {
        console.error("buy_now intent error:", e);
      }
      window.location.assign("/checkout?mode=direct");
    }
  };

  const handleGoogleOAuth = () => {
    closeLoginModal();
    const params = new URLSearchParams();
    if (pendingIntent?.type) params.set("intent", pendingIntent.type);
    if (window.location.pathname && window.location.pathname !== "/") {
      params.set("redirect_to", window.location.pathname + window.location.search);
    }
    const qs = params.toString() ? `?${params.toString()}` : "";
    window.location.href = `/api/auth/google${qs}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Log in to IntriHub">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onClick={closeLoginModal}
        className="fixed inset-0 bg-[#5d7290]/55 backdrop-blur-[3px]"
      />
      <motion.div
        initial={{ y: 24, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", damping: 26, stiffness: 300 }}
        className="relative z-10 w-full max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[32px] shadow-[0_30px_80px_-20px_rgba(8,38,79,0.45)] px-7 sm:px-11 pt-8 sm:pt-10 pb-8"
        style={{ background: AUTH_COLORS.bg }}
      >
        <div className="flex items-center justify-between mb-6">
          <AuthLogo className="h-9 sm:h-10" />
          <button
            type="button"
            onClick={closeLoginModal}
            aria-label="Close"
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-white/70"
            style={{ color: AUTH_COLORS.ink }}
          >
            <X size={26} strokeWidth={2.2} />
          </button>
        </div>

        <LoginFlow
          purpose="customer"
          email={{
            send: async (email) => {
              const r = await sendEmailOtp(email);
              return r.success ? { ok: true } : { ok: false, error: r.message || "Could not send the code." };
            },
            verify: async (email, code) => {
              const r = await verifyEmailOtp(email, code);
              return r.success ? { ok: true } : { ok: false, error: r.message || "Wrong code. Please try again." };
            },
          }}
          onPhoneVerified={async (data) => {
            completePhoneLogin((data as { user?: unknown }).user);
            await handlePostLogin();
          }}
          onEmailVerified={handlePostLogin}
          onGoogle={handleGoogleOAuth}
          footer={<TermsLine />}
        />

        {/* The flow unmounts when the popup closes, so every open starts clean. */}
        <div className="mt-6">
          <OfficialSiteNote />
        </div>
      </motion.div>
    </div>
  );
}
