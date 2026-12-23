"use client";

import { Heart } from "lucide-react";
import { useWishlistStore } from "@/lib/wishlist-store";
import ShopPage from "@/components/fresh/ShopPage";
import { EmptyNote } from "@/components/fresh/parts";
import CompactProductCard from "@/components/CompactProductCard";
import { useMounted } from "@/components/fresh/CartControl";

export default function WishlistPage() {
  const mounted = useMounted();
  const { items, clearWishlist } = useWishlistStore();
  return (
    <ShopPage page="wishlist">
      {mounted && items.length > 0 ? (
        <>
          <div className="f-ph"><h1 className="f-t">Wishlist</h1><button type="button" className="f-lnk" onClick={clearWishlist}>Clear all</button></div>
          <div className="f-prods">{items.map((p) => <CompactProductCard key={p.id} product={p} />)}</div>
        </>
      ) : mounted && (
        <EmptyNote icon={<Heart className="f-i" />} title="Nothing saved yet" text="Tap the heart on an item to keep it here." href="/shop" action="Shop now" />
      )}
    </ShopPage>
  );
}
