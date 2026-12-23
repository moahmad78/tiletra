import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import ShopPage from "@/components/fresh/ShopPage";
import { EmptyNote } from "@/components/fresh/parts";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <ShopPage page="missing">
      <EmptyNote icon={<SearchX className="f-i" />} title="Page not found" text="It may have moved. Try the shop." href="/shop" action="Shop now" />
    </ShopPage>
  );
}
