"use client";

import { useRef, useState } from "react";
import { Heart, Share2 } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@/lib/data/products";
import { useWishlistStore } from "@/lib/wishlist-store";
import { SafeImage } from "@/components/ui/SafeImage";
import { Sheet } from "@/components/fresh/parts";
import { useMounted } from "@/components/fresh/CartControl";

export default function ItemGallery({ product, photos, at, onPick }: { product: Product; photos: string[]; at: number; onPick: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const mounted = useMounted();
  const saved = useWishlistStore((s) => s.items.some((p) => p.id === product.id));
  const toggle = useWishlistStore((s) => s.toggleWishlist);
  const from = useRef<number | null>(null);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: product.name, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch (e) {
      // Closing the share menu also lands here: nothing to tell then.
      if ((e as Error)?.name !== "AbortError") toast.error("Could not share this page");
    }
  };

  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { from.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      const dx = from.current === null ? 0 : e.changedTouches[0].clientX - from.current;
      from.current = null;
      if (Math.abs(dx) > 40 && photos.length > 1) onPick((at + (dx < 0 ? 1 : -1) + photos.length) % photos.length);
    },
  };

  return (
    <div className="f-gal">
      <div className="f-card f-shot" {...swipe}>
        <button type="button" className="f-zoom" aria-label="Open photo" onClick={() => setOpen(true)}>
          <SafeImage src={photos[at]} variantSize={800} alt={product.name} fill priority sizes="(max-width: 767px) 100vw, 600px" className="object-cover" />
        </button>
        <button type="button" className="f-heart f-two" aria-label="Share" onClick={share}><Share2 className="f-i" /></button>
        <button type="button" className="f-heart" aria-label="Save" aria-pressed={mounted && saved} onClick={() => toggle(product)}><Heart className="f-i" /></button>
      </div>
      {photos.length > 1 && (
        <div className="f-thumbs">
          {photos.map((src, i) => (
            <button key={src} type="button" aria-label={`Photo ${i + 1}`} aria-current={i === at ? "true" : undefined} onClick={() => onPick(i)}>
              <SafeImage src={src} variantSize={400} alt="" width={80} height={80} sizes="80px" />
            </button>
          ))}
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} label="Photo" className="f-photo">
        <div {...swipe}><SafeImage src={photos[at]} variantSize={1200} alt={product.name} width={1200} height={1200} sizes="100vw" /></div>
      </Sheet>
    </div>
  );
}
