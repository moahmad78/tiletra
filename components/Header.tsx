"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { MapPin, Phone, Mail, ShoppingCart, Search, Heart, User as UserIcon, Store, Truck, ChevronDown } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useCartStore } from "@/lib/cart-store";
import { useWishlistStore } from "@/lib/wishlist-store";
import { useAuthStore, useAuthStatus } from "@/lib/auth-store";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";
import SearchModal from "@/components/SearchModal";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import CategoryNavBar from "@/components/CategoryNavBar";
import RotatingHeaderContact from "@/components/RotatingHeaderContact";
import UserAvatar from "@/components/ui/UserAvatar";
import LanguageSelector from "@/components/translate/LanguageSelector";
import SelectDeliveryAddressModal from "@/components/shared/SelectDeliveryAddressModal";
export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const authStatus = useAuthStatus();
  const { user, openLoginModal } = useAuthStore();
  const { toggleCart } = useCartStore();
  const totalBoxes = useCartStore((s) => s.getTotalBoxes());
  const wishlistCount = useWishlistStore((s) => s.items.length);

  const selectedAddress = useDeliveryAddressStore((s) => s.selectedAddress);
  const openAddressModal = useDeliveryAddressStore((s) => s.openAddressModal);

  // Compact display locality for Deliver To pill (Zepto/Blinkit/Flipkart style)
  const compactDeliveryText = (() => {
    if (!mounted || !selectedAddress) return "Bengaluru - 560114";
    let name = "";
    if (
      selectedAddress.line2 &&
      !selectedAddress.line2.toLowerCase().includes("karnataka") &&
      !selectedAddress.line2.toLowerCase().includes("india")
    ) {
      name = selectedAddress.line2;
    } else if (selectedAddress.line1) {
      const parts = selectedAddress.line1.split(",").map((s) => s.trim()).filter(Boolean);
      name = parts.length > 1 ? parts[parts.length - 1] : parts[0];
    } else {
      name = selectedAddress.city || "Bengaluru";
    }
    // Clean up coordinates / generic markers
    name = name.replace(/Current Location/gi, "Bengaluru").replace(/\([^)]+\)/g, "").trim();
    if (!name) name = selectedAddress.city || "Bengaluru";

    const pin = selectedAddress.pincode ? ` - ${selectedAddress.pincode}` : "";
    return `${name}${pin}`;
  })();

  // Auto-sync delivery address on mount if not yet selected
  useEffect(() => {
    if (!mounted) return;
    const current = useDeliveryAddressStore.getState().selectedAddress;
    if (!current) {
      const saved = useDeliveryAddressStore.getState().savedAddresses;
      const validSaved = (saved || []).filter((a) => a && !a.id?.includes("sample"));
      if (validSaved.length > 0) {
        const def = validSaved.find((a) => a.isDefault) || validSaved[0];
        if (def) useDeliveryAddressStore.getState().setSelectedAddress(def);
        return;
      }
      const authUser = useAuthStore.getState().user;
      if (authUser?.addresses && authUser.addresses.length > 0) {
        const validAuth = authUser.addresses.filter((a) => a && !a.id?.includes("sample"));
        const def = validAuth.find((a) => a.isDefault) || validAuth[0];
        if (def) useDeliveryAddressStore.getState().setSelectedAddress(def);
      }
    }
  }, [mounted, user]);

  useEffect(() => {
    setMounted(true);
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 20);
          ticking = false;
        });
        ticking = true;
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 w-full transition-all duration-500">
        {/* Top Announcement Bar */}
        <div
          className={cn(
            "bg-[#052a51] text-white py-2 hidden md:block transition-all duration-300 overflow-hidden",
            isScrolled ? "h-0 py-0 opacity-0" : "h-auto opacity-100"
          )}
        >
          <div className="w-full max-w-[1400px] mx-auto px-4 md:px-6 lg:px-8">
            <div className="flex justify-between items-center text-xs font-medium">
              <div className="flex items-center gap-6">
                <a
                  href="mailto:support@intrihub.com"
                  className="flex items-center gap-1.5 hover:text-[#F26522] transition-colors"
                >
                  <Mail size={13} className="text-[#F26522]" /> support@intrihub.com
                </a>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-[#F26522] font-bold inline-flex items-center gap-1.5">
                  <Truck size={13} className="text-[#F26522]" />
                  <span>Every Material. Every Space.</span>
                </span>
                <span className="text-white/30">|</span>
                <RotatingHeaderContact />
              </div>
            </div>
          </div>
        </div>

        {/* Main Nav */}
        <div
          className={cn(
            "bg-white shadow-xs transition-all duration-300 border-b border-gray-100",
            "h-[56px] md:h-[76px]"
          )}
        >
          <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 md:px-5 lg:px-6 h-full flex items-center justify-between gap-1.5 lg:gap-2.5">
            {/* Logo */}
            <div className="flex-shrink-0 notranslate" translate="no">
              <Link href="/" className="flex items-center group notranslate" translate="no">
                <Image
                  src="/logo/intri-web-logo.png"
                  alt="IntriHub"
                  width={140}
                  height={38}
                  priority
                  className="h-[28px] sm:h-[32px] md:h-[38px] w-auto object-contain transition-all duration-300 group-hover:scale-105"
                />
              </Link>
            </div>

            {/* Delivery Location Selector Pill (Compact Zepto / Blinkit style) */}
            <button
              type="button"
              onClick={openAddressModal}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-all text-left cursor-pointer shrink-0 max-w-[130px] xl:max-w-[165px] group shadow-2xs"
              title={selectedAddress ? `${selectedAddress.line1 || ""} ${selectedAddress.city || ""}` : "Change Delivery Address"}
            >
              <div className="w-5 h-5 rounded-full bg-blue-100 text-[#0066FF] flex items-center justify-center shrink-0">
                <MapPin size={11} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] uppercase tracking-wider text-slate-600 font-bold block leading-none">
                  Deliver To
                </span>
                <span className="text-[11px] font-bold text-slate-800 truncate block leading-tight mt-0.5">
                  {compactDeliveryText}
                </span>
              </div>
              <ChevronDown size={11} className="text-slate-400 group-hover:text-slate-700 shrink-0 ml-0.5" />
            </button>

            {/* Mobile Prominent Search Bar (Center) */}
            <div className="flex md:hidden flex-1 min-w-0">
              <div className="w-full h-9 bg-gray-100/90 hover:bg-gray-100 border border-gray-200/80 rounded-full px-3 flex items-center gap-2 text-left transition-all shadow-2xs group">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search wires, paint, plywood, tiles"
                  className="flex-1 flex items-center gap-2 min-w-0 text-left"
                >
                  <Search size={14} className="text-[#F26522] shrink-0" />
                  <span className="text-xs text-gray-600 group-hover:text-gray-800 font-medium truncate">
                    Search wires, paint, plywood...
                  </span>
                </button>
              </div>
            </div>

            {/* Desktop Large Prominent Search Bar (Responsive Width) */}
            <div className="hidden md:flex flex-1 min-w-[160px] max-w-[280px] lg:max-w-[360px] xl:max-w-[480px] 2xl:max-w-[560px] mx-1.5 lg:mx-2.5 xl:mx-4">
              <div className="w-full h-10 lg:h-11 bg-gray-50 hover:bg-gray-100/80 border border-gray-200 hover:border-[#F26522] rounded-2xl px-3 lg:px-4 flex items-center justify-between text-left transition-all shadow-2xs group">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search electricals, paint, plywood, tiles"
                  className="flex-1 flex items-center gap-2 text-gray-600 group-hover:text-gray-800 text-xs font-semibold mr-2 overflow-hidden"
                >
                  <Search size={15} className="text-gray-500 group-hover:text-[#F26522] transition-colors shrink-0" />
                  <span className="truncate">Search electricals, paint, plywood, tiles...</span>
                </button>
                <div className="hidden xl:flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-bold text-gray-600 bg-white border border-gray-300 px-2 py-0.5 rounded-md shadow-2xs">
                    ⌘K
                  </span>
                </div>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1 md:gap-1.5 lg:gap-2 shrink-0">
              {/* Notification Center (Site-wide on mobile & desktop) */}
              <NotificationCenter />

              {/* Wishlist Button (Desktop only - mobile uses BottomTabBar) */}
              <Link
                href="/wishlist"
                aria-label="View Wishlist"
                className="hidden md:flex relative w-10 h-10 rounded-full items-center justify-center text-[#052a51] hover:bg-gray-100 active:scale-95 transition-all"
              >
                <Heart size={20} />
                {mounted && wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">
                    {wishlistCount > 9 ? "9+" : wishlistCount}
                  </span>
                )}
              </Link>

              {/* Cart Drawer Trigger (Desktop only - mobile uses BottomTabBar) */}
              <button
                id="cart-button"
                onClick={toggleCart}
                aria-label="Open cart"
                className="hidden md:flex relative w-10 h-10 rounded-full items-center justify-center text-[#052a51] hover:bg-gray-100 active:scale-95 transition-all"
              >
                <ShoppingCart size={20} />
                {mounted && totalBoxes > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#F26522] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                    {totalBoxes > 9 ? "9+" : totalBoxes}
                  </span>
                )}
              </button>

              {/* Account Link / Sign In (Desktop & Tablet) */}
              {!mounted || authStatus === "loading" ? (
                <div className="hidden md:block w-[76px] h-[40px] rounded-xl bg-gray-100/60 animate-pulse" />
              ) : authStatus === "authenticated" && user ? (
                <Link
                  href="/account"
                  aria-label="Account"
                  className="hidden md:flex items-center gap-2 px-2.5 h-[40px] rounded-xl text-xs font-bold text-[#052a51] hover:bg-gray-100 transition-colors"
                >
                  <UserAvatar
                    src={user.avatar}
                    name={user.name}
                    email={user.email}
                    size={28}
                    priority
                    className="border border-[#052a51]/20 shadow-2xs"
                  />
                  <span className="truncate max-w-[100px] notranslate" translate="no">{user.name?.split(" ")[0] || "Account"}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginModal()}
                  aria-label="Login"
                  className="hidden md:flex items-center gap-1.5 px-3.5 h-[40px] rounded-xl text-xs font-bold text-[#052a51] hover:bg-gray-100 transition-colors"
                >
                  <UserIcon size={16} />
                  <span>Login</span>
                </button>
              )}

              {/* Mobile Header Account Avatar / Sign In Button */}
              {!mounted || authStatus === "loading" ? (
                <div className="md:hidden w-8 h-8 rounded-full bg-gray-100/60 animate-pulse" />
              ) : authStatus === "authenticated" && user ? (
                <Link
                  href="/account"
                  aria-label="Account"
                  className="md:hidden flex items-center justify-center w-8 h-8 rounded-full shrink-0 active:scale-95 transition-transform"
                >
                  <UserAvatar
                    src={user.avatar}
                    name={user.name}
                    email={user.email}
                    size={28}
                    priority
                    className="border border-[#052a51]/20 shadow-xs"
                  />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginModal()}
                  aria-label="Sign in"
                  className="md:hidden flex items-center justify-center w-8 h-8 rounded-full text-[#052a51] hover:bg-gray-100 active:scale-95 transition-all"
                >
                  <UserIcon size={18} />
                </button>
              )}

              {/* Language Selector (PRD FR-8 Desktop Navbar) */}
              <div className="hidden sm:flex items-center">
                <LanguageSelector variant="navbar" />
              </div>

              <Link href="/vendor/apply" className="hidden sm:block">
                <Button className="rounded-xl px-3.5 lg:px-4 h-[40px] font-bold text-white bg-[#C84607] hover:bg-[#a83a06] active:scale-95 shadow-xs hover:shadow transition-all whitespace-nowrap text-xs md:text-sm flex items-center gap-1.5">
                  <Store size={15} />
                  <span>Become a Vendor</span>
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Desktop Category Nav Bar (Mega-Menu) */}
        <CategoryNavBar />
      </header>

      {/* Global Search Modal */}
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Global Delivery Address Modal */}
      <SelectDeliveryAddressModal />
    </>
  );
}
