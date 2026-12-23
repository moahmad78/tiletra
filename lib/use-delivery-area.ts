"use client";

import { useEffect, useState } from "react";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";

/** Short name of the place we deliver to, for the header, footer and account page. */
export function useDeliveryArea(): string {
  const chosen = useDeliveryAddressStore((s) => s.selectedAddress);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !chosen) return "Bengaluru 560114";

  let name = "";
  if (chosen.line2 && !/karnataka|india/i.test(chosen.line2)) name = chosen.line2;
  else if (chosen.line1) {
    const parts = chosen.line1.split(",").map((s) => s.trim()).filter(Boolean);
    name = parts.length > 1 ? parts[parts.length - 1] : parts[0] || "";
  }
  // Leave out coordinates and "current location" markers.
  name = name.replace(/Current Location/gi, "").replace(/\([^)]+\)/g, "").trim() || chosen.city || "Bengaluru";
  return chosen.pincode && !name.includes(chosen.pincode) ? `${name} ${chosen.pincode}` : name;
}
