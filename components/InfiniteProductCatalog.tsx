"use client";

import { useEffect, useRef, useState } from "react";
import CompactProductCard from "@/components/CompactProductCard";
import type { Product } from "@/lib/data/products";
import type { Category } from "@/lib/data/categories";
import { cn } from "@/lib/utils";

const PER_PAGE = 12;
/** On "All", a small catalogue starts over until this many are on the page, so the row of items does not end early. */
const FULL = 104;

interface Props {
  initialProducts?: Product[];
  categories?: Category[];
  excludeIds?: string[];
  /** Called when nothing more will load, so the footer can follow. */
  onEnd?: (ended: boolean) => void;
}

const unique = (list: Product[]) => [...new Map(list.map((p) => [p.id, p])).values()];

export default function InfiniteProductCatalog({ initialProducts = [], categories = [], excludeIds = [], onEnd }: Props) {
  const [category, setCategory] = useState("all");
  const [items, setItems] = useState<Product[]>(() => unique(initialProducts));
  const [shown, setShown] = useState(() => Math.max(PER_PAGE, items.length));
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const eye = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const page = useRef(0);

  const repeats = category === "all" && !more && items.length > 0;
  const total = repeats ? Math.max(FULL, items.length) : items.length;
  const ended = !more && shown >= total;

  const load = async (cat: string, list: Product[]) => {
    const mine = ++request.current;
    setLoading(true);
    try {
      const q = new URLSearchParams({ page: String(++page.current), limit: String(PER_PAGE), category: cat });
      const res = await fetch(`/api/products?${q}`);
      if (!res.ok) throw new Error(`products ${res.status}`);
      const data: { products?: Product[]; hasMore?: boolean } = await res.json();
      if (mine !== request.current) return;
      const got = data.products || [];
      const next = unique([...list, ...got.filter((p) => !excludeIds.includes(p.id))]);
      setItems(next);
      setShown(next.length);
      setMore(Boolean(data.hasMore) && got.length > 0);
    } catch (e) {
      if (mine !== request.current) return;
      console.error("Error loading products:", e);
      setMore(false);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  };

  const pick = (cat: string) => {
    if (cat === category) return;
    page.current = 0;
    setCategory(cat);
    setItems([]);
    setShown(0);
    setMore(true);
    void load(cat, []);
  };

  useEffect(() => { onEnd?.(ended); }, [ended, onEnd]);

  useEffect(() => {
    const el = eye.current;
    if (!el || loading || ended) return;
    const watch = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      if (more) void load(category, items);
      else setShown((n) => Math.min(total, n + PER_PAGE));
    }, { rootMargin: "900px" });
    watch.observe(el);
    return () => watch.disconnect();
  });

  const list = repeats ? Array.from({ length: Math.min(shown, total) }, (_, i) => items[i % items.length]) : items;

  return (
    <section className="f-sec">
      <div className="f-head"><h2>All products</h2></div>
      {categories.length > 0 && (
        <div className="f-chips" role="radiogroup" aria-label="Category">
          {[{ slug: "all", name: "All" }, ...categories.filter((c) => !c.parentId)].map((c) => (
            <button key={c.slug} type="button" className="f-chip" role="radio" aria-checked={category === c.slug} onClick={() => pick(c.slug)}>{c.name}</button>
          ))}
        </div>
      )}
      <div className="f-prods f-gapt">
        {list.map((p, i) => <CompactProductCard key={`${p.id}-${Math.floor(i / Math.max(items.length, 1))}`} product={p} />)}
        {loading && Array.from({ length: 8 }, (_, i) => <div key={i} className="f-skel" aria-hidden="true" />)}
      </div>
      {!loading && !more && items.length === 0 && <p className="f-mut f-mid" role="status">Nothing here yet.</p>}
      <div ref={eye} className={cn("f-eye", ended && "hidden")} aria-hidden="true" />
    </section>
  );
}
