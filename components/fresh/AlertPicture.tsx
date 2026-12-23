"use client";

import { Package, Star, Tag, TrendingDown } from "lucide-react";
import { TurningPhotos } from "@/components/fresh/parts";
import type { InAppNotification } from "@/lib/notifications-store";

/** The server sends many kinds (order_update, order_cancelled, offer…): these four pictures cover them. */
function kindIcon(type: string) {
  const t = String(type || "").toLowerCase();
  if (/promo|offer|coupon|campaign/.test(t)) return <Tag className="f-i f-c-tag" />;
  if (/price|stock/.test(t)) return <TrendingDown className="f-i f-c-down" />;
  if (t.includes("review")) return <Star className="f-i f-c-star" />;
  return <Package className="f-i f-c-box" />;
}

export function AlertPicture({ alert }: { alert: InAppNotification }) {
  return alert.images?.length ? <TurningPhotos images={alert.images} /> : <span className="f-rot f-rot-i">{kindIcon(alert.type)}</span>;
}
