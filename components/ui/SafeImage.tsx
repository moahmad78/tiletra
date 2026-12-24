"use client";

import React, { useState, useEffect, useRef } from "react";
import Image, { ImageProps } from "next/image";
import { imageUrl, PLACEHOLDER_IMAGE, ImageVariantSize } from "@/lib/image-url";

export interface SafeImageProps extends Omit<ImageProps, "src" | "onError"> {
  src: string | null | undefined;
  variantSize?: ImageVariantSize;
  fallbackSrc?: string;
  enableRetry?: boolean;
}

const reportedBeaconUrls = new Set<string>();
/** Waits between tries. A website update or a weak network can take a minute; the photo must come back by itself. */
const RETRY_MS = [1000, 4000, 12000, 30000, 60000];

function reportFailure(url: string) {
  if (reportedBeaconUrls.has(url) || typeof navigator === "undefined" || !navigator.sendBeacon) return;
  reportedBeaconUrls.add(url);
  try {
    navigator.sendBeacon(
      "/api/img-error",
      JSON.stringify({
        url,
        page: window.location.pathname,
        connectionType: (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType || "unknown",
        retryCount: 1,
      })
    );
  } catch {
    // Reporting is optional.
  }
}

export function SafeImage(props: SafeImageProps) {
  // A new photo starts afresh: no tries or placeholder left over from the one before.
  return <SafeImageInner key={imageUrl(props.src, props.variantSize)} {...props} />;
}

function SafeImageInner({
  src,
  alt,
  variantSize,
  fallbackSrc = PLACEHOLDER_IMAGE,
  enableRetry = true,
  className = "",
  sizes,
  priority = false,
  ...rest
}: SafeImageProps) {
  const wanted = imageUrl(src, variantSize);
  const original = imageUrl(src);
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Every second try asks for the full-size photo: older uploads have no small copy.
  const base = tries % 2 === 1 ? original : wanted;
  const currentSrc = failed ? fallbackSrc : tries === 0 || base.startsWith("data:") || base.startsWith("blob:") ? base : `${base}${base.includes("?") ? "&" : "?"}retry=${tries}`;

  const handleError = () => {
    if (failed) return setFallbackFailed(true);
    if (tries === 1) reportFailure(wanted);
    setFailed(true);
  };

  // While the placeholder shows, keep trying in the background of the page.
  useEffect(() => {
    // A real photo as fallback is good enough; only a placeholder, or nothing at all, is worth replacing.
    const settled = fallbackSrc !== PLACEHOLDER_IMAGE && !fallbackFailed;
    if (!failed || settled || !enableRetry || tries >= RETRY_MS.length) return;
    const again = () => {
      setTries((t) => t + 1);
      setFailed(false);
      setFallbackFailed(false);
    };
    const id = setTimeout(again, RETRY_MS[tries]);
    window.addEventListener("online", again, { once: true });
    return () => {
      clearTimeout(id);
      window.removeEventListener("online", again);
    };
  }, [failed, fallbackFailed, fallbackSrc, enableRetry, tries]);

  // A photo can fail before React is ready, and then no error event ever reaches us.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.currentSrc && img.naturalWidth === 0) setFailed(true);
  }, []);

  const isPriority = priority === true;

  return (
    <Image
      ref={imgRef}
      src={currentSrc}
      alt={alt || "IntriHub Building Supplies"}
      onError={handleError}
      onLoad={() => setIsLoaded(true)}
      priority={isPriority}
      fetchPriority={isPriority ? "high" : "auto"}
      loading={isPriority ? "eager" : "lazy"}
      decoding={isPriority ? "sync" : "async"}
      sizes={sizes || "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"}
      className={`${className} ${isPriority || isLoaded ? "opacity-100" : "bg-slate-100 dark:bg-slate-800/60 opacity-90 transition-opacity duration-200"}`}
      unoptimized
      {...rest}
    />
  );
}

export default SafeImage;
