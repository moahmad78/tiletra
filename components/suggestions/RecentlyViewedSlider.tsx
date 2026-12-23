"use client";

import { useEffect, useState } from "react";
import { getRecentlyViewed } from "@/lib/recommendations";
import CompactProductCard from "@/components/CompactProductCard";
import { Rail } from "@/components/fresh/parts";
import type { Product } from "@/lib/data/products";

export default function RecentlyViewedSlider({ currentProductId }: { currentProductId?: string }) {
  const [list, setList] = useState<Product[]>([]);
  useEffect(() => setList(getRecentlyViewed(currentProductId, 12)), [currentProductId]);
  if (list.length === 0) return null;
  return <Rail title="Recently viewed">{list.map((p) => <CompactProductCard key={p.id} product={p} />)}</Rail>;
}
