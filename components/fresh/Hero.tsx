"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Truck } from "lucide-react";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCalmInterval } from "@/components/fresh/parts";
import { cn } from "@/lib/utils";

export interface HeroSlide { id: string; badge?: string; title: string; subtitle?: string; cta?: string; href?: string; image?: string }

const HOLD_MS = 6000;
/** Phones get a few words and a photo framed on its subject. Banners added later fall back to their own first words. */
const PHONE: [RegExp, string, string][] = [
  [/electric|light|paint/i, "Wires and lights", "25% 62%"],
  [/plywood|hardware|laminate/i, "Ply and hardware", "74% 40%"],
  [/tile|bath|sanitary/i, "Tiles and bath", "52% 78%"],
];
function phoneWords(s: HeroSlide): [string, string] {
  if (!s.href || s.href === "/shop") return [/home/i.test(s.title) ? "All for your home" : shorten(s.title), "78% 60%"];
  const hit = PHONE.find(([re]) => re.test(s.href!));
  return hit ? [hit[1], hit[2]] : [shorten(s.title), "50% 50%"];
}
const shorten = (t: string) => t.split(/[,.:]/)[0].split(" ").slice(0, 4).join(" ");

export default function Hero({ slides }: { slides: HeroSlide[] }) {
  const [at, setAt] = useState(0);
  // Later photos load after the first change, so the first one is on screen sooner.
  const [moved, setMoved] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef(0);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = (n: number, byHand = true) => {
    if (byHand) hold.current = Date.now() + HOLD_MS;
    setMoved(true);
    setAt((n + slides.length) % slides.length);
  };

  useCalmInterval(() => {
    const el = box.current;
    if (!el || slides.length < 2 || Date.now() < hold.current) return;
    if (window.matchMedia("(hover:hover)").matches && el.matches(":hover")) return;
    if (el.querySelector(":focus-visible")) return;
    go(at + 1, false);
  }, 4000);

  if (!slides.length) return null;
  return (
    <div
      ref={box}
      className="f-slides"
      role="region"
      aria-roledescription="carousel"
      aria-label="Offers"
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => {
        const from = touch.current;
        touch.current = null;
        if (!from) return;
        const dx = e.changedTouches[0].clientX - from.x;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - from.y)) go(at + (dx < 0 ? 1 : -1));
      }}
    >
      {slides.map((s, i) => {
        const [short, frame] = phoneWords(s);
        return (
          <div key={s.id} className={cn("f-sl", i === at && "f-on")} inert={i !== at}>
            <div className="f-si" style={{ "--at": frame } as React.CSSProperties}>
              {(i === 0 || moved) && <SafeImage src={s.image || "/placeholders/banner.svg"} variantSize={750} alt="" fill priority={i === 0} sizes="(max-width: 767px) 65vw, 1240px" className="object-cover" />}
            </div>
            <div className="f-say">
              {s.badge && <span className="f-tg">{s.badge}</span>}
              <h2><span className="f-lg">{s.title}</span><span className="f-shrt">{short}</span></h2>
              {s.subtitle && <p>{s.subtitle}</p>}
              <div className="f-bt">
                <Link className="f-cta" href={s.href || "/shop"}><span className="f-lg">{s.cta || "Shop now"}</span><span className="f-shrt">Shop</span> <ArrowRight className="f-i" /></Link>
                <span className="f-fast"><Truck className="f-i" />Fast site delivery</span>
              </div>
            </div>
          </div>
        );
      })}
      {slides.length > 1 && (
        <>
          <button type="button" className="f-ar f-l" onClick={() => go(at - 1)} aria-label="Previous slide"><ArrowLeft className="f-i" /></button>
          <button type="button" className="f-ar f-r" onClick={() => go(at + 1)} aria-label="Next slide"><ArrowRight className="f-i" /></button>
          <div className="f-dots">
            {slides.map((s, i) => <button key={s.id} type="button" onClick={() => go(i)} aria-label={`Slide ${i + 1}`} aria-current={i === at ? "true" : undefined} />)}
          </div>
        </>
      )}
    </div>
  );
}
