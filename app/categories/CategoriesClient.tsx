"use client";

import type { Category } from "@/lib/data/categories";
import type { Product } from "@/lib/data/products";
import ShopPage from "@/components/fresh/ShopPage";
import Catalog from "@/components/fresh/Catalog";
import CategoryTile from "@/components/fresh/CategoryTile";
import { Heading } from "@/components/fresh/parts";

export default function CategoriesClient({ categories, initialProducts = [] }: { categories: Category[]; initialProducts?: Product[] }) {
  return (
    <ShopPage page="categories">
      <Heading title="Categories" />
      <div className="f-cats f-allcats">{categories.filter((c) => !c.parentId).map((c) => <CategoryTile key={c.id} category={c} />)}</div>
      <section className="f-sec"><Catalog products={initialProducts} categories={categories} title="All items" asH2 /></section>
    </ShopPage>
  );
}
