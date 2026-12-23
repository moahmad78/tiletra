import type { Metadata } from "next";
import type { ReactNode } from "react";
import ShopPage from "@/components/fresh/ShopPage";

export const metadata: Metadata = {
  title: "Your account",
  description: "Your orders, addresses, GST details and help.",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <ShopPage page="account">{children}</ShopPage>;
}
