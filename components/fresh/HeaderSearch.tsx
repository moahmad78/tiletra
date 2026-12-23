"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Search, X } from "lucide-react";
import { searchProducts } from "@/lib/actions/products";
import { categories } from "@/lib/data/categories";
import type { Product } from "@/lib/data/products";
import { getProductPriceInfo } from "@/lib/formatters";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCalmInterval } from "@/components/fresh/parts";

const NAMES = categories.filter((c) => !c.parentId && c.name.length < 18).map((c) => c.name);
// A short name first, so it fits on every phone.
const FIRST = Math.max(0, NAMES.findIndex((n) => n.length <= 11));
const POPULAR = ["Wires & Cables", "Switches", "Plywood", "Hardware & Fittings", "Paint", "Floor Tiles", "LED Lights", "Waterproofing"];

/** Search box. It grows while in use (`onWide`) and shows category names one after the other until someone types. */
export default function HeaderSearch({ onWide }: { onWide: (wide: boolean) => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState({ now: FIRST, before: -1 });
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const slot = useRef<HTMLElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const words = text.trim();

  const show = useCallback((v: boolean) => { setOpen(v); onWide(v); }, [onWide]);
  const done = () => { show(false); input.current?.blur(); };

  // Only names that fit in the box are shown, so none is cut in the middle.
  useCalmInterval(() => {
    const el = slot.current;
    if (!el || text || document.activeElement === input.current) return;
    const pen = document.createElement("canvas").getContext("2d");
    if (pen) pen.font = `700 ${getComputedStyle(el).fontSize} ${getComputedStyle(el).fontFamily}`;
    setName(({ now }) => {
      let next = now;
      for (let i = 1; i <= NAMES.length; i++) {
        next = (now + i) % NAMES.length;
        if (!pen || pen.measureText(NAMES[next]).width <= el.offsetWidth) break;
      }
      return { now: next, before: now };
    });
  }, 2500);

  useEffect(() => {
    if (!words) { setFound([]); setBusy(false); return; }
    let old = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try { const r = await searchProducts(words); if (!old) setFound(r); }
      catch (e) { console.error("Search error:", e); }
      finally { if (!old) setBusy(false); }
    }, 200);
    return () => { old = true; clearTimeout(t); };
  }, [words]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); }
    };
    const away = (e: PointerEvent) => { if (!form.current?.contains(e.target as Node)) show(false); };
    window.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("pointerdown", away); };
  }, [show]);

  const all = words ? `/shop?search=${encodeURIComponent(words)}` : "/shop";

  return (
    <form
      ref={form}
      role="search"
      className="f-sf"
      onSubmit={(e) => { e.preventDefault(); if (words) { done(); router.push(all); } }}
      onKeyDown={(e) => { if (e.key === "Escape") done(); }}
      onBlur={(e) => { if (e.relatedTarget && !form.current?.contains(e.relatedTarget as Node)) show(false); }}
      onPointerEnter={() => { if (leave.current) clearTimeout(leave.current); }}
      onPointerLeave={(e) => {
        // The box goes back to its size as soon as the mouse leaves, unless something is typed in it.
        if (e.pointerType === "mouse" && !text) leave.current = setTimeout(done, 160);
      }}
    >
      <label className="f-search">
        {busy ? <LoaderCircle className="f-i animate-spin" /> : <Search className="f-i" />}
        <span className="f-fld">
          <input
            ref={input}
            type="text"
            value={text}
            placeholder=" "
            aria-label="Search products"
            enterKeyHint="search"
            autoComplete="off"
            onFocus={() => show(true)}
            onClick={() => show(true)}
            onChange={(e) => { setText(e.target.value); show(true); }}
          />
          <span className="f-hint" aria-hidden="true">
            <em>Search</em>{" "}
            <b ref={slot}>
              {NAMES.map((n, i) => (i === name.now || i === name.before) && <i key={n} className={i === name.now ? "f-on" : "f-gone"}>{n}</i>)}
            </b>
          </span>
        </span>
        {text && (
          <button type="button" className="f-clr" aria-label="Clear" onClick={() => { setText(""); input.current?.focus(); }}><X size={16} /></button>
        )}
      </label>
      {open && <SearchAnswers words={words} busy={busy} found={found} all={all} onPick={done} onWord={(w) => { setText(w); input.current?.focus(); }} />}
    </form>
  );
}

function SearchAnswers({ words, busy, found, all, onPick, onWord }: {
  words: string; busy: boolean; found: Product[]; all: string; onPick: () => void; onWord: (w: string) => void;
}) {
  const rows = useMemo(() => found.slice(0, 8).map((p) => ({ p, price: getProductPriceInfo(p) })), [found]);
  return (
    <div className="f-sres f-card">
      {!words && POPULAR.map((w) => (
        <button key={w} type="button" onClick={() => onWord(w)}><Search size={16} /><span className="f-g">{w}</span></button>
      ))}
      {words && rows.map(({ p, price }) => (
        <Link key={p.id} href={`/product/${p.slug}`} onClick={onPick}>
          <span className="f-th"><SafeImage src={p.images?.[0]} variantSize={400} alt="" fill sizes="46px" className="object-cover" /></span>
          <span className="f-g">{p.name}</span>
          <b className="f-num notranslate" translate="no">{price.formattedPrice}</b>
        </Link>
      ))}
      {words && !busy && rows.length === 0 && <p className="f-mut" role="status">Nothing found. Try another word.</p>}
      {words && rows.length > 0 && <Link href={all} onClick={onPick}><span className="f-g f-lnk">See all</span><ArrowRight size={16} /></Link>}
    </div>
  );
}
