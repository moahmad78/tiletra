"use client";

import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/data/products";
import type { Category } from "@/lib/data/categories";
import ShopPage from "@/components/fresh/ShopPage";
import Catalog from "@/components/fresh/Catalog";

export default function ShopCatalogClient({ initialProducts, categories }: { initialProducts: Product[]; categories: Category[] }) {
  const params = useSearchParams();
  const search = params.get("search") || params.get("q") || "";
  return (
    <ShopPage page="shop">
      <Catalog key={search} products={initialProducts} categories={categories} search={search} title={search ? `“${search}”` : "Shop"} asH2 />
    </ShopPage>
  );
}
