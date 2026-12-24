"use client";

import { useEffect, useRef, useState } from "react";
import CompactProductCard from "@/components/CompactProductCard";
import type { Product } from "@/lib/data/products";
import { cn } from "@/lib/utils";

const PER_PAGE = 12;
/** A small catalogue starts over until this many are on the page, so the row of items does not end early. */
const FULL = 104;

interface Props {
  initialProducts?: Product[];
  excludeIds?: string[];
  /** Called when nothing more will load, so the footer can follow. */
  onEnd?: (ended: boolean) => void;
}

const unique = (list: Product[]) => [...new Map(list.map((p) => [p.id, p])).values()];

export default function InfiniteProductCatalog({ initialProducts = [], excludeIds = [], onEnd }: Props) {
  const [items, setItems] = useState<Product[]>(() => unique(initialProducts));
  const [shown, setShown] = useState(() => Math.max(PER_PAGE, items.length));
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const eye = useRef<HTMLDivElement>(null);
  const page = useRef(0);

  const repeats = !more && items.length > 0;
  const total = repeats ? Math.max(FULL, items.length) : items.length;
  const ended = !more && shown >= total;

  const load = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ page: String(++page.current), limit: String(PER_PAGE), category: "all" });
      const res = await fetch(`/api/products?${q}`);
      if (!res.ok) throw new Error(`products ${res.status}`);
      const data: { products?: Product[]; hasMore?: boolean } = await res.json();
      const got = data.products || [];
      const next = unique([...items, ...got.filter((p) => !excludeIds.includes(p.id))]);
      setItems(next);
      setShown(next.length);
      setMore(Boolean(data.hasMore) && got.length > 0);
    } catch (e) {
      console.error("Error loading products:", e);
      setMore(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { onEnd?.(ended); }, [ended, onEnd]);

  useEffect(() => {
    const el = eye.current;
    if (!el || loading || ended) return;
    const watch = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      if (more) void load();
      else setShown((n) => Math.min(total, n + PER_PAGE));
    }, { rootMargin: "900px" });
    watch.observe(el);
    return () => watch.disconnect();
  });

  const list = repeats ? Array.from({ length: Math.min(shown, total) }, (_, i) => items[i % items.length]) : items;

  return (
    <section className="f-sec">
      <div className="f-head"><h2>All products</h2></div>
      <div className="f-prods">
        {list.map((p, i) => <CompactProductCard key={`${p.id}-${Math.floor(i / Math.max(items.length, 1))}`} product={p} />)}
        {loading && Array.from({ length: 8 }, (_, i) => <div key={i} className="f-skel" aria-hidden="true" />)}
      </div>
      {!loading && !more && items.length === 0 && <p className="f-mut f-mid" role="status">Nothing here yet.</p>}
      <div ref={eye} className={cn("f-eye", ended && "hidden")} aria-hidden="true" />
    </section>
  );
}
