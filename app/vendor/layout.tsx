"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import VendorHeader from "@/components/vendor/VendorHeader";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import VendorWorkspaceBanner from "@/components/admin/VendorWorkspaceBanner";
import Link from "next/link";
import "./vendor.css";

const STATES: Record<string, { title: string; text: string }> = {
  pending: { title: "We are checking your shop", text: "You will get a message as soon as it is approved." },
  rejected: { title: "Your shop was not approved", text: "Correct the details and apply again." },
  suspended: { title: "Your shop is on hold", text: "Your items are hidden for now. Call us to sort it out." },
};

export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, vendor, loading } = useEffectiveVendor();
  const [mounted, setMounted] = useState(false);

  const isAuthPage = pathname === "/vendor/login" || pathname === "/vendor/signup" || pathname === "/vendor/apply";

  useEffect(() => {
    setMounted(true);
    if (!loading && !isAuthenticated && !isAuthPage) {
      router.push("/vendor/login");
    }
  }, [isAuthenticated, isAuthPage, router, loading]);

  // Public pages (apply, login, signup) need no session, so render them straight
  // away. Waiting for the client auth check left crawlers with an empty
  // "Loading..." shell instead of the page content.
  if (isAuthPage) {
    return <div className="min-h-screen bg-[#F3F4F5]">{children}</div>;
  }

  if (!mounted || loading || !isAuthenticated) {
    return (
      <div className="vp grid place-items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/intri-web-logo.png" alt="Loading" className="h-10 w-auto" />
      </div>
    );
  }

  // Not approved (yet): only the status is shown.
  if (vendor && vendor.status !== "approved") {
    const state = STATES[vendor.status || "pending"] || STATES.pending;
    return (
      <div className="vp">
        <VendorHeader nav={false} />
        <main className="vp-main">
          <div className="v-card v-pad max-w-[520px] mx-auto mt-8 text-center">
            <h1 className="text-[24px] font-semibold">{state.title}</h1>
            <p className="mt-2 text-[#5b6b82]">{state.text}</p>
            {vendor.status === "rejected" && vendor.rejectionReason && <p className="v-note mt-4 text-left">{vendor.rejectionReason}</p>}
            <div className="v-row justify-center mt-5">
              {vendor.status === "rejected" ? (
                <Link href="/vendor/apply" className="v-btn main">Apply again</Link>
              ) : (
                <button type="button" className="v-btn main" onClick={() => window.location.reload()}>Check again</button>
              )}
              <a href="tel:+917090120211" className="v-btn">Call us</a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="vp">
      <VendorWorkspaceBanner />
      <VendorHeader />
      <main className="vp-main">{children}</main>
    </div>
  );
}
