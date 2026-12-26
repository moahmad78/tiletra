"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Heart, Mail, MapPin, Phone, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCartStore } from "@/lib/cart-store";
import { useWishlistStore } from "@/lib/wishlist-store";
import { useAuthStore, useAuthStatus } from "@/lib/auth-store";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";
import { useDeliveryArea } from "@/lib/use-delivery-area";
import { EMAIL, PHONE_DISPLAY, PHONE_TEL, PHONE2_DISPLAY, PHONE2_TEL } from "@/lib/siteConfig";
import HeaderSearch from "@/components/fresh/HeaderSearch";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import CategoryNavBar from "@/components/CategoryNavBar";
import UserAvatar from "@/components/ui/UserAvatar";
import LanguageSelector from "@/components/translate/LanguageSelector";
import DeliverTo from "@/components/fresh/DeliverTo";

/** Shows the saved main address in the header until the shopper picks another one. */
function useDefaultAddress(ready: boolean, userId?: string) {
  useEffect(() => {
    if (!ready) return;
    const store = useDeliveryAddressStore.getState();
    if (store.selectedAddress) return;
    const real = <T extends { id?: string }>(list?: T[]) => (list || []).filter((a) => a && !a.id?.includes("sample"));
    const mine = real(store.savedAddresses);
    const list = mine.length ? mine : real(useAuthStore.getState().user?.addresses);
    const main = list.find((a) => a.isDefault) || list[0];
    if (main) store.setSelectedAddress(main);
  }, [ready, userId]);
}

export default function Header() {
  const [low, setLow] = useState(false);
  const [wide, setWide] = useState(false);
  const [mounted, setMounted] = useState(false);
  const status = useAuthStatus();
  // The customer login looks like the vendor one but takes any number: never offer it next to the vendor login.
  const vendorLogin = usePathname() === "/vendor/login";
  const { user, openLoginModal } = useAuthStore();
  const inCart = useCartStore((s) => s.getTotalBoxes());
  const saved = useWishlistStore((s) => s.items.length);
  const openAddress = useDeliveryAddressStore((s) => s.openAddressModal);
  const area = useDeliveryArea();
  const onWide = useCallback((v: boolean) => setWide(v), []);

  useDefaultAddress(mounted, user?.id);

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setLow(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const cartCount = mounted ? inCart : 0;
  const savedCount = mounted ? saved : 0;

  return (
    <>
      <div className={cn("fx f-top", low && "f-low")}>
        <div className="f-topbar">
          <div className="f-w">
            <a href={`mailto:${EMAIL}`}><Mail className="f-i" />{EMAIL}</a>
            <span className="f-tag">Every Material. Every Space.</span>
            <span className="f-nums notranslate" translate="no">
              <a href={PHONE_TEL}><Phone className="f-i" />{PHONE_DISPLAY}</a>
              <i>/</i>
              <a href={PHONE2_TEL}>{PHONE2_DISPLAY.replace("+91 ", "")}</a>
            </span>
          </div>
        </div>
        <header className="f-header">
          <div className={cn("f-w f-bar", wide && "f-wide")}>
            <Link className="f-logo notranslate" translate="no" href="/">
              <Image src="/logo/intri-web-logo.png" alt="IntriHub" width={142} height={42} priority />
            </Link>
            <button type="button" className="f-loc" onClick={openAddress}>
              <MapPin className="f-i" /><span><small>Deliver to</small><b>{area}</b></span>
            </button>
            <HeaderSearch onWide={onWide} />
            <div className="f-icons">
              <NotificationCenter />
              <Link className="f-d f-wish" href="/wishlist" aria-label={savedCount ? `Wishlist, ${savedCount} saved` : "Wishlist"}>
                <Heart className="f-i" />{savedCount > 0 && <i className="f-n">{savedCount > 99 ? "99+" : savedCount}</i>}
              </Link>
              <Link id="cart-button" className="f-d" href="/cart" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}>
                <ShoppingCart className="f-i" />{cartCount > 0 && <i className="f-n">{cartCount > 99 ? "99+" : cartCount}</i>}
              </Link>
              <LanguageSelector variant="shop" />
              {vendorLogin ? null : !mounted || status === "loading" ? (
                <span className="f-login f-wait" aria-hidden="true" />
              ) : status === "authenticated" && user ? (
                <Link className="f-login f-av" href="/account" aria-label={`Your account${user.name ? `, ${user.name}` : ""}`}>
                  <UserAvatar src={user.avatar} name={user.name} email={user.email} size={48} priority />
                </Link>
              ) : (
                <button type="button" className="f-login" onClick={() => openLoginModal()}>Login</button>
              )}
              <Link className="f-sell" href="/vendor/apply">Become a Vendor</Link>
            </div>
          </div>
          <CategoryNavBar />
        </header>
      </div>
      <DeliverTo />
    </>
  );
}
