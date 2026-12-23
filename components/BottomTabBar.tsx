"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, LayoutGrid, ShoppingCart, User } from "lucide-react";
import { useCartStore } from "@/lib/cart-store";
import { useAuthStore } from "@/lib/auth-store";
import UserAvatar from "@/components/ui/UserAvatar";

export default function BottomTabBar() {
  const pathname = usePathname() || "/";
  const count = useCartStore((s) => s.items.reduce((n, i) => n + (i.quantity || 0), 0));
  const user = useAuthStore((s) => s.user);
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The admin, vendor and help desk screens have their own menus.
  if (["/admin", "/vendor", "/help"].some((x) => pathname === x || pathname.startsWith(`${x}/`))) return null;

  const at = (...to: string[]) => (to.some((x) => pathname === x || pathname.startsWith(`${x}/`)) ? "f-on" : undefined);
  const shown = mounted ? count : 0;

  return (
    <nav className="fx f-tab" aria-label="Main">
      <Link href="/" className={pathname === "/" ? "f-on" : undefined}><House className="f-i" />Home</Link>
      <Link href="/categories" className={at("/categories", "/shop", "/product")}><LayoutGrid className="f-i" />Shop</Link>
      <Link href="/cart" className={at("/cart", "/checkout")} aria-label={`Cart, ${shown} ${shown === 1 ? "item" : "items"}`}>
        <ShoppingCart className="f-i" />{shown > 0 && <i className="f-n">{shown > 99 ? "99+" : shown}</i>}Cart
      </Link>
      <Link href="/account" className={at("/account", "/wishlist")}>
        {mounted && signedIn ? <UserAvatar src={user?.avatar} name={user?.name || user?.email} email={user?.email} size={22} priority /> : <User className="f-i" />}
        Account
      </Link>
    </nav>
  );
}
