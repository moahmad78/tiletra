"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Store } from "lucide-react";
import { toast } from "sonner";
import { useVendorAuth } from "@/lib/vendor-auth";
import { sendVendorWebOtp, verifyVendorWebOtp } from "@/lib/actions/web-portal-auth";
import LoginFlow from "@/components/auth/LoginFlow";
import { Brand } from "@/components/fresh/parts";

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

export default function VendorLogin() {
  const router = useRouter();
  const { setVendor, isAuthenticated } = useVendorAuth();
  const [portalMode, setPortalMode] = useState<"vendor" | "cpo">("vendor");

  useEffect(() => {
    if (isAuthenticated && new URLSearchParams(window.location.search).get("portal") !== "cpo") router.push("/vendor");
  }, [isAuthenticated, router]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("portal") === "cpo") {
      const frame = requestAnimationFrame(() => setPortalMode("cpo"));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  const portalSwitch = (
    <div className="f-vswitch" role="group" aria-label="Portal">
      {(["vendor", "cpo"] as const).map((m) => (
        <button key={m} type="button" aria-pressed={portalMode === m} onClick={() => setPortalMode(m)}>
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
        <p className="f-vnew">
          New vendor? <Link href="/vendor/apply">Apply</Link>
        </p>
      }
    />
  );

  return (
    <div className="f-vlog">
      <aside>
        <h1 className="f-t">Vendor login</h1>
        <p>Your orders, stock and payments in one place.</p>
        <div className="f-vpic">
          <Image src="/images/auth/portal-showcase-bg.webp" alt="" fill priority sizes="(max-width: 1000px) 100vw, 50vw" />
        </div>
        <div className="f-sellq">
          <a href="https://wa.me/917090120211?text=Hi%20IntriHub%2C%20I%20need%20help%20with%20my%20vendor%20account" target="_blank" rel="noopener noreferrer"><Brand name="whatsapp" />Ask us</a>
          <Link href="/vendor/apply"><Store className="f-i" />Become a vendor</Link>
        </div>
      </aside>
      <section className="f-card" aria-label="Log in">
        <div>{flow}</div>
      </section>
    </div>
  );
}
