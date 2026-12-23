"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { SearchX, SlidersHorizontal } from "lucide-react";
import CompactProductCard from "@/components/CompactProductCard";
import { Sheet } from "@/components/fresh/parts";
import type { Category } from "@/lib/data/categories";
import { getLowestPrice, type Product } from "@/lib/data/products";

const SORTS = ["Popular", "New", "Low price", "High price"];
const PRICES = ["Any", "Under ₹500", "₹500 to ₹1,000", "Over ₹1,000"];
const inPrice = (n: number, band: number) => band === 0 || (band === 1 ? n < 500 : band === 2 ? n >= 500 && n <= 1000 : n > 1000);
const START = { sort: 0, price: 0, category: "", finish: "", material: "", size: "" };
const FIRST = 24;
const STEP = 12;

const names = (list: (string | null | undefined)[]) => [...new Set(list.map((x) => x?.trim()).filter((x): x is string => !!x && x !== "Standard"))].sort();

function matches(p: Product, words: string[]) {
  const text = [p.name, p.description, p.categoryName, p.categorySlug, p.material, ...(p.tags || []), ...(p.variants?.map((v) => `${v.finish} ${v.size} ${v.color}`) || []), ...(p.attributes?.map((a) => `${a.key} ${a.value}`) || [])].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

/** Product list with one Filter button that holds sorting and every filter. */
export default function Catalog({ products, categories = [], title, search = "", asH2 = false }: {
  products: Product[];
  /** Given on the shop page; a category page leaves it out. */
  categories?: Category[];
  title: ReactNode;
  search?: string;
  asH2?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(START);
  const [shown, setShown] = useState(FIRST);
  const eye = useRef<HTMLDivElement>(null);
  const words = useDeferredValue(search).trim().toLowerCase();
  const set = (x: Partial<typeof START>) => { setF((v) => ({ ...v, ...x })); setShown(FIRST); };

  const choices = useMemo(() => ({
    finish: names(products.flatMap((p) => p.variants?.map((v) => v.finish) || [])),
    material: names(products.map((p) => p.material)),
    size: names(products.flatMap((p) => p.variants?.map((v) => v.size) || [])).slice(0, 40),
  }), [products]);

  const list = useMemo(() => {
    const parts = words.split(/\s+/).filter(Boolean);
    const out = products.filter((p) =>
      (!parts.length || matches(p, parts)) &&
      (!f.category || p.categorySlug === f.category) &&
      (!f.material || p.material === f.material) &&
      (!f.finish || p.variants?.some((v) => v.finish === f.finish)) &&
      (!f.size || p.variants?.some((v) => v.size === f.size)) &&
      inPrice(getLowestPrice(p), f.price));
    if (f.sort === 1) return [...out.filter((p) => p.isNew), ...out.filter((p) => !p.isNew)];
    if (f.sort === 2) return out.sort((a, b) => getLowestPrice(a) - getLowestPrice(b));
    if (f.sort === 3) return out.sort((a, b) => getLowestPrice(b) - getLowestPrice(a));
    return out.sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0));
  }, [products, words, f]);

  const more = shown < list.length;
  useEffect(() => {
    const el = eye.current;
    if (!el || !more) return;
    const watch = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setShown((n) => n + STEP); }, { rootMargin: "900px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [more, shown]);

  const active = Object.values(f).filter(Boolean).length;
  const Title = asH2 ? "h2" : "h1";

  const two = (name: "sort" | "price", label: string, options: string[]) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="f-grid2">
        {options.map((x, i) => <label key={x}><input type="radio" name={name} checked={f[name] === i} onChange={() => set({ [name]: i })} /><span>{x}</span></label>)}
      </div>
    </fieldset>
  );
  const pick = (name: "category" | "finish" | "material" | "size", label: string, options: { value: string; text: string }[]) => options.length > 1 && (
    <label className="f-f">
      <span>{label}</span>
      <select value={f[name]} onChange={(e) => set({ [name]: e.target.value })}>
        <option value="">{name === "category" ? "All" : "Any"}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}
      </select>
    </label>
  );
  const plain = (a: string[]) => a.map((value) => ({ value, text: value }));

  return (
    <>
      <div className="f-ph">
        <Title className="f-t">{title}</Title>
        <button type="button" className="f-soft" onClick={() => setOpen(true)}>
          <SlidersHorizontal className="f-i" />Filter{active > 0 && <i className="f-n f-fc">{active}</i>}
        </button>
      </div>
      {list.length > 0 ? (
        <div className="f-prods">{list.slice(0, shown).map((p, i) => <CompactProductCard key={p.id} product={p} priority={i < 4} />)}</div>
      ) : (
        <div className="f-empty f-card">
          <span className="f-big"><SearchX className="f-i" /></span>
          <h2 className="f-t">Nothing found</h2>
          <p>{active ? "Try another filter." : words ? "Try another word." : "New items are on the way."}</p>
          {active ? <button type="button" className="f-cta" onClick={() => setF(START)}>Clear filter</button> : <Link className="f-cta" href="/categories">See categories</Link>}
        </div>
      )}
      <div ref={eye} aria-hidden="true" />
      <Sheet open={open} onClose={() => setOpen(false)} label="Filter" className="f-sheet f-filter">
        <form onSubmit={(e) => { e.preventDefault(); setOpen(false); }}>
          <h2 className="f-t">Filter</h2>
          <div className="f-fb">
            {two("sort", "Sort", SORTS)}
            {pick("category", "Category", categories.filter((c) => !c.parentId).map((c) => ({ value: c.slug, text: c.name })))}
            {two("price", "Price", PRICES)}
            {pick("finish", "Finish", plain(choices.finish))}
            {pick("material", "Material", plain(choices.material))}
            {pick("size", "Size", plain(choices.size))}
          </div>
          <div className="f-ff">
            <button type="button" className="f-cta f-ghost" onClick={() => { setF(START); setShown(FIRST); }}>Clear</button>
            <button className="f-cta">{list.length ? "Show items" : "No items"}</button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
