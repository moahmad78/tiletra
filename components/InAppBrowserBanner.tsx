"use client";

import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { detectInAppBrowser, openInSystemBrowser, type InAppBrowserInfo } from "@/lib/in-app-browser";
import { toast } from "sonner";

interface InAppBrowserBannerProps {
  context?: "checkout" | "general";
}

export default function InAppBrowserBanner({ context = "general" }: InAppBrowserBannerProps) {
  const [browserInfo, setBrowserInfo] = useState<InAppBrowserInfo | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const info = detectInAppBrowser();
    if (info.isInApp) {
      setBrowserInfo(info);
    }
  }, []);

  if (!browserInfo?.isInApp || isDismissed) {
    return null;
  }

  const handleOpenBrowser = () => {
    const launched = openInSystemBrowser();
    if (!launched && browserInfo.isIOS) {
      setShowIosGuide(true);
    }
  };

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);
      toast.success("Link copied! Paste it in Chrome or Safari to continue.");
      setTimeout(() => setIsCopied(false), 3000);
    } catch {
      toast.error("Could not copy link. Please manually copy the URL.");
    }
  };

  return (
    <div className="f-card f-inapp">
      <p><b>{context === "checkout" ? "Pay faster in your browser" : "Open in your browser"}</b><small>{showIosGuide && browserInfo.isIOS ? "Tap ⋯ or Share at the top, then Open in Safari." : `UPI apps may not open inside ${browserInfo.appName || "this app"}.`}</small></p>
      <button type="button" className="f-cta f-navy" onClick={handleOpenBrowser}>Open</button>
      <button type="button" className="f-lnk" onClick={handleCopyLink}>{isCopied ? "Copied" : "Copy link"}</button>
      <button type="button" className="f-inx" onClick={() => setIsDismissed(true)} aria-label="Close"><X className="f-i" /></button>
    </div>
  );
}
