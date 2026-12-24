"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuthStatus, useAuthStore } from "@/lib/auth-store";
import { syncSavedNow } from "@/lib/saved-sync";

/** Brings back the cart and wishlist after login, on opening the site, and on the pages that show them. */
export default function SavedSync() {
  const signedIn = useAuthStatus() === "authenticated";
  const userId = useAuthStore((s) => s.user?.id);
  const path = usePathname();
  const showsSaved = path === "/cart" || path === "/wishlist";
  useEffect(() => {
    if (signedIn && userId) void syncSavedNow();
  }, [signedIn, userId, showsSaved]);
  return null;
}
