"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart } from "lucide-react";
import ShopPage from "@/components/fresh/ShopPage";
import { EmptyNote, Heading } from "@/components/fresh/parts";
import { CartLine, unitOf } from "@/components/fresh/CartLines";
import Bill from "@/components/fresh/checkout/Bill";
import { useMounted } from "@/components/fresh/CartControl";
import { TierCartNudge } from "@/components/products/TierPricing";
import { useAuthStore } from "@/lib/auth-store";
import { lineBaseUnitPrice, useCartStore } from "@/lib/cart-store";

export default function CartPage() {
  const router = useRouter();
  const mounted = useMounted();
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore((s) => s.getSubtotal());
  const { isAuthenticated, openLoginModal } = useAuthStore();
  const refreshLines = useCartStore((s) => s.refreshLines);
  useEffect(() => { if (mounted) void refreshLines(); }, [mounted, refreshLines]);

  return (
    <ShopPage page="cart">
      {!mounted ? <div className="f-wait" role="status">Loading</div> : !items.length ? (
        <EmptyNote icon={<ShoppingCart className="f-i" />} title="Your cart is empty" text="Find something you like." href="/shop" action="Shop now" />
      ) : (
        <>
          <Heading title="Cart" />
          <div className="f-split">
            <div className="f-card f-list">
              {items.map((i) => (
                <div key={i.variant.id} className="f-lnbox">
                  <CartLine item={i} edit />
                  <TierCartNudge basePrice={lineBaseUnitPrice(i)} tierPrices={i.variant.tierPrices} quantity={i.quantity} unitLabel={unitOf(i) || "piece"} />
                </div>
              ))}
            </div>
            <Bill
              items={items} subtotal={subtotal}
              action={<button type="button" className="f-cta f-w100" onClick={() => (isAuthenticated ? router.push("/checkout") : openLoginModal({ type: "checkout" }))}>Checkout</button>}
            />
          </div>
        </>
      )}
    </ShopPage>
  );
}
