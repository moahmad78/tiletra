"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { SafeImage } from "@/components/ui/SafeImage";
import { cn } from "@/lib/utils";

/** Official brand logo in its own colours. */
export function Brand({ name, alt = "", className = "f-br" }: { name: string; alt?: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={`/images/brand/${name}.svg`} alt={alt} width={24} height={24} loading="lazy" />;
}

/** Truck on a line: 0 = just started, 1 = arrived. */
export function Road({ at }: { at: number }) {
  const v = Math.max(0, Math.min(1, at));
  return (
    <div className="f-road" aria-hidden="true">
      <i style={{ width: `calc((100% - 38px) * ${v})` }} />
      <svg style={{ left: `calc((100% - 38px) * ${v})` }} width="38" height="26" viewBox="0 0 38 26">
        <rect x="1" y="2" width="24" height="16" rx="3" fill="#08264f" />
        <path d="M26 7h5.5c.8 0 1.5.4 1.9 1l2.8 4.3c.2.3.3.7.3 1.1V18H26z" fill="#f26522" />
        <rect x="28.5" y="9" width="3.6" height="3.4" rx=".6" fill="#fff" />
        <circle cx="7" cy="20.5" r="3.6" fill="#08264f" stroke="#fff" strokeWidth="1.6" />
        <circle cx="30" cy="20.5" r="3.6" fill="#08264f" stroke="#fff" strokeWidth="1.6" />
      </svg>
    </div>
  );
}

export function Heading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="f-ph">
      <h1 className="f-t">{title}</h1>
      {children}
    </div>
  );
}

export function EmptyNote({ icon, title, text, href, action }: { icon: ReactNode; title: string; text: string; href: string; action: string }) {
  return (
    <div className="f-empty f-card">
      <span className="f-big">{icon}</span>
      <h1 className="f-t">{title}</h1>
      <p>{text}</p>
      <Link className="f-cta" href={href}>{action}</Link>
    </div>
  );
}

const MAX_ROUNDS = 40;

/** Side-scrolling row. With five or more things in it, they come round again so the row never runs out. */
export function Rail({ title, href, cats = false, children }: { title: string; href?: string; cats?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [rounds, setRounds] = useState(1);
  const own = Children.toArray(children);
  const loops = own.length >= 5;

  const grow = useCallback(() => {
    const r = box.current;
    if (r && loops && r.scrollLeft > 0 && r.scrollWidth - r.scrollLeft < r.clientWidth * 3) setRounds((n) => Math.min(MAX_ROUNDS, n + 1));
  }, [loops]);

  const slide = (way: 1 | -1) => {
    const r = box.current;
    r?.scrollBy({ left: way * r.clientWidth * 0.8, behavior: "smooth" });
  };

  if (own.length === 0) return null;
  return (
    <section className="f-sec">
      <div className="f-head">
        <h2>{title}</h2>
        <div className={cn("f-acts", !loops && "f-few")}>
          <button type="button" className="f-arr" onClick={() => slide(-1)} aria-label={`${title}: back`}><ArrowLeft className="f-i" /></button>
          <button type="button" className="f-arr" onClick={() => slide(1)} aria-label={`${title}: more`}><ArrowRight className="f-i" /></button>
          {href && <Link className="f-all" href={href}>See all</Link>}
        </div>
      </div>
      <div ref={box} onScroll={grow} className={cn("f-rail", cats && "f-cr f-crow")}>
        {Array.from({ length: rounds }, (_, r) => own.map((x, i) => (
          <div key={`${r}-${i}`} className="f-cell">{x}</div>
        )))}
      </div>
    </section>
  );
}

/** Runs `fn` every `ms`, but not while the tab is hidden or the person asked for less motion. */
export function useCalmInterval(fn: () => void, ms: number) {
  const last = useRef(fn);
  useEffect(() => { last.current = fn; });
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t = setInterval(() => { if (!document.hidden && !calm.matches) last.current(); }, ms);
    return () => clearInterval(t);
  }, [ms]);
}

/** Native dialog: Escape, focus trap and the dimmed page come with the browser. */
export function Sheet({ open, onClose, label, className, plain = false, children }: {
  open: boolean; onClose: () => void; label: string; className?: string; plain?: boolean; children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={box}
      className={cn("fx f-dialog", className)}
      aria-label={label}
      onClose={(e) => { if (e.target === box.current) onClose(); }}
      onClick={(e) => { if (e.target === box.current) onClose(); }}
    >
      {!plain && <button type="button" className="f-cl" aria-label="Close" onClick={onClose}><X className="f-i" /></button>}
      {open && children}
    </dialog>
  );
}

/** One photo, or several that take turns every two seconds. */
export function TurningPhotos({ images }: { images: string[] }) {
  const [at, setAt] = useState(0);
  useCalmInterval(() => { if (images.length > 1) setAt((n) => (n + 1) % images.length); }, 2000);
  return (
    <span className="f-rot">
      {images.map((src, i) => <SafeImage key={src} src={src} variantSize={400} alt="" width={64} height={64} className={i === at % images.length ? "f-on" : ""} />)}
    </span>
  );
}
