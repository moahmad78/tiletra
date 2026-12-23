"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { categories, type Category } from "@/lib/data/categories";
import { resolveCanonicalCategorySlug } from "@/lib/redirects/category-map";
import { SafeImage } from "@/components/ui/SafeImage";

const TOP = categories.filter((c) => !c.parentId);
export const categoryHref = (slug: string) => `/shop/${resolveCanonicalCategorySlug(slug)}`;

/** Desktop strip with every category. Pointing at one shows its picture. */
export default function CategoryNavBar() {
  const strip = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<{ cat: Category; left: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const keep = () => { if (timer.current) clearTimeout(timer.current); };
  const close = () => { keep(); timer.current = setTimeout(() => setOpen(null), 180); };
  const show = (cat: Category, el: HTMLElement) => { keep(); setOpen({ cat, left: Math.max(16, Math.min(el.getBoundingClientRect().left, window.innerWidth - 400)) }); };
  const slide = (way: number) => strip.current?.scrollBy({ left: way * strip.current.clientWidth * 0.8, behavior: "smooth" });

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); if (timer.current) clearTimeout(timer.current); };
  }, []);

  return (
    <>
      <div className="f-w f-cn">
        <button type="button" className="f-arr" onClick={() => slide(-1)} aria-label="Categories: back"><ArrowLeft className="f-i" /></button>
        <nav ref={strip} className="f-navs" aria-label="Categories">
          {TOP.map((c) => (
            <Link
              key={c.slug}
              href={categoryHref(c.slug)}
              data-open={open?.cat.slug === c.slug || undefined}
              onMouseEnter={(e) => show(c, e.currentTarget)}
              onMouseLeave={close}
              onClick={() => setOpen(null)}
            >
              {c.name}
            </Link>
          ))}
        </nav>
        <button type="button" className="f-arr" onClick={() => slide(1)} aria-label="More categories"><ArrowRight className="f-i" /></button>
        <Link className="f-ex" href="/shop">Explore all</Link>
      </div>
      {open && (
        <div className="f-drop f-card" style={{ left: open.left }} onMouseEnter={keep} onMouseLeave={close}>
          <span className="f-dpic"><SafeImage src={`/images/categories/cat-${open.cat.slug}.webp`} fallbackSrc={open.cat.image || undefined} alt="" fill sizes="120px" className="object-cover" /></span>
          <div>
            <h2>{open.cat.name}</h2>
            <Link className="f-cta" href={categoryHref(open.cat.slug)} onClick={() => setOpen(null)}>See all <ArrowRight className="f-i" /></Link>
          </div>
        </div>
      )}
    </>
  );
}
