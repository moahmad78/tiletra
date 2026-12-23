"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useVendorAuth } from "@/lib/vendor-auth";
import { sendVendorWebOtp, verifyVendorWebOtp } from "@/lib/actions/web-portal-auth";
import LoginFlow from "@/components/auth/LoginFlow";
import { AUTH_COLORS, AuthLogo } from "@/components/auth/login-kit";

function mmss(total: number) {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Why a vendor email cannot get a code, in one line. */
function vendorSendError(res: Awaited<ReturnType<typeof sendVendorWebOtp>>): string {
  if (res.locked) return `Too many attempts. Please try again in ${mmss(res.retryAfterSeconds || 900)}.`;
  if (res.reason === "NOT_FOUND") return "No vendor account uses this email. Check it, or apply as a new vendor.";
  if (res.reason === "PENDING_APPROVAL")
    return `${res.vendorName ? `${res.vendorName}: ` : ""}your application is under review. We will notify you once it is approved.`;
  if (res.reason === "REJECTED")
    return `Your application was not approved.${res.rejectionReason ? ` Reason: ${res.rejectionReason}` : ""} Call partner support on +91 70901 20211.`;
  return res.message || "Could not send the code. Please try again.";
}

export default function VendorLoginPage() {
  const router = useRouter();
  const { setVendor, isAuthenticated } = useVendorAuth();
  const [portalMode, setPortalMode] = useState<"vendor" | "cpo">("vendor");

  useEffect(() => {
    if (isAuthenticated) router.push("/vendor");
  }, [isAuthenticated, router]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("portal") === "cpo") {
      const frame = requestAnimationFrame(() => setPortalMode("cpo"));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  const portalSwitch = (
    <div className="inline-flex p-1.5 rounded-2xl bg-[#e6edf5] shrink-0" role="tablist" aria-label="Portal">
      {(["vendor", "cpo"] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="tab"
          aria-selected={portalMode === m}
          onClick={() => setPortalMode(m)}
          className={`px-5 h-11 rounded-xl text-[16px] font-bold transition-colors ${portalMode === m ? "bg-white shadow-sm" : "hover:bg-white/50"}`}
          style={{ color: AUTH_COLORS.ink }}
        >
          {m === "vendor" ? "Vendor" : "CPO"}
        </button>
      ))}
    </div>
  );

  const flow = (
    <LoginFlow
      key={portalMode}
      purpose="vendor"
      allowPhone={portalMode === "vendor"}
      defaultMethod={portalMode === "vendor" ? "phone" : "email"}
      titleAside={portalSwitch}
      email={{
        send: async (email) => {
          try {
            const res = await sendVendorWebOtp(email);
            return res.success ? { ok: true } : { ok: false, error: vendorSendError(res) };
          } catch {
            return { ok: false, error: "Could not reach the login service. Please try again." };
          }
        },
        verify: async (email, code) => {
          try {
            const res = await verifyVendorWebOtp(email, code);
            if (res.success) return { ok: true, data: res };
            return {
              ok: false,
              error: res.locked ? `Too many attempts. Please try again in ${mmss(res.retryAfterSeconds || 900)}.` : res.message || "Wrong code.",
            };
          } catch {
            return { ok: false, error: "Verification failed. Please check your connection." };
          }
        },
      }}
      onEmailVerified={(data) => {
        const res = data as { redirectTo?: string; role?: string; vendor?: Parameters<typeof setVendor>[0] };
        if (res.redirectTo === "/cpo" || res.role === "cpo") {
          toast.success("Welcome back!");
          router.push("/cpo");
          return;
        }
        if (res.vendor) setVendor(res.vendor);
        router.push("/vendor");
      }}
      onPhoneVerified={(data) => {
        const user = (data as { user?: Record<string, unknown> }).user;
        if (user) setVendor({ ...user, lastLogin: new Date().toISOString() } as unknown as Parameters<typeof setVendor>[0]);
        router.push("/vendor");
      }}
      footer={
        <p className="pt-2 text-center text-[16px]" style={{ color: AUTH_COLORS.muted }}>
          New vendor?{" "}
          <Link href="/vendor/apply" className="ml-1 font-bold hover:underline" style={{ color: "#b4400f" }}>
            Apply
          </Link>
        </p>
      }
    />
  );

  return (
    <main className="min-h-dvh lg:p-4 lg:flex lg:gap-4" style={{ background: AUTH_COLORS.bg }}>
      {/* Desktop: brand panel with the warehouse photo */}
      <aside className="hidden lg:flex relative w-[52%] rounded-[32px] overflow-hidden flex-col">
        <div className="absolute inset-0 bg-cover bg-[position:62%_100%]" style={{ backgroundImage: "url('/images/auth/portal-showcase-bg.webp')" }} />
        <div className="absolute inset-0 bg-gradient-to-b from-[#f3f7fc] via-[#f3f7fc]/70 to-transparent h-[55%]" />
        <div className="relative p-12 xl:p-14">
          <AuthLogo className="h-12" />
          <p className="mt-14 text-[56px] xl:text-[68px] leading-[1.02] font-extrabold tracking-[-0.045em]" style={{ color: AUTH_COLORS.ink }}>
            Every material.
            <br />
            Every space.
          </p>
        </div>
      </aside>

      {/* Login side */}
      <section className="relative flex-1 flex flex-col min-h-dvh lg:min-h-0 bg-[#f3f7fc] lg:bg-white lg:rounded-[32px]">
        <header className="flex items-center justify-between px-6 sm:px-10 pt-6 lg:pt-8">
          <Link href="/" className="text-[16px] font-bold hover:underline" style={{ color: AUTH_COLORS.ink }}>
            ← Store
          </Link>
          <span className="lg:hidden">
            <AuthLogo className="h-9" />
          </span>
          <Link href="/contact" className="text-[16px] font-bold hover:underline" style={{ color: AUTH_COLORS.ink }}>
            Help
          </Link>
        </header>

        <div className="flex-1 flex items-start lg:items-center justify-center px-6 sm:px-10 pt-8 lg:pt-0 pb-10">
          <div className="w-full max-w-[460px]">{flow}</div>
        </div>

        {/* Phones and tablets: warehouse photo at the bottom */}
        <div
          className="lg:hidden h-[260px] sm:h-[340px] bg-no-repeat bg-[length:auto_140%] bg-[position:58%_100%] [mask-image:linear-gradient(to_bottom,transparent,black_35%)]"
          style={{ backgroundImage: "url('/images/auth/portal-showcase-bg.webp')" }}
          aria-hidden="true"
        />
      </section>
    </main>
  );
}
