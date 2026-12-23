import type { ReactNode } from "react";
import type { Category } from "@/lib/data/categories";
import type { Product } from "@/lib/data/products";
import ShopPage from "@/components/fresh/ShopPage";
import { Rail } from "@/components/fresh/parts";
import Hero, { type HeroSlide } from "@/components/fresh/Hero";
import CategoryTile from "@/components/fresh/CategoryTile";
import CompactProductCard from "@/components/CompactProductCard";
import RecentlyViewedSlider from "@/components/suggestions/RecentlyViewedSlider";
import InfiniteProductCatalog from "@/components/InfiniteProductCatalog";
import IntrihubBrandSEOSection from "@/components/IntrihubBrandSEOSection";

interface HomeClientProps {
  categories: Category[];
  trending: Product[];
  bestsellers: Product[];
  newArrivals: Product[];
  banners: HeroSlide[];
  /** Page H1. Keyword landing pages pass their own so the page keeps exactly one H1. */
  h1Text?: string | null;
  /** Visible intro for keyword landing pages. Must contain the page's H1; the hidden H1 is then dropped. */
  intro?: ReactNode;
  /** Extra visible content (FAQ, links) rendered after the catalog. */
  details?: ReactNode;
}

const MIN_ROW = 3;

export default function HomeClient({ categories, trending = [], bestsellers = [], newArrivals = [], banners = [], h1Text, intro, details }: HomeClientProps) {
  // The same product is not shown in two rows, unless that would leave a row nearly empty.
  const seen = new Set(trending.map((p) => p.id));
  const fresh = (list: Product[]) => {
    const own = list.filter((p) => !seen.has(p.id));
    const row = own.length >= MIN_ROW ? own : list;
    row.forEach((p) => seen.add(p.id));
    return row.length >= MIN_ROW ? row : [];
  };
  const rows: [string, Product[]][] = [["Trending", trending], ["Bestsellers", fresh(bestsellers)], ["New arrivals", fresh(newArrivals)]];

  return (
    <ShopPage page="home">
      {!intro && <h1 className="sr-only">{h1Text || "Buy Tiles, Hardware, Electrical & Building Materials Online in Bengaluru"}</h1>}
      {intro}
      <Hero slides={banners} />
      <Rail title="Categories" href="/categories" cats>
        {categories.filter((c) => !c.parentId).map((c) => <CategoryTile key={c.slug} category={c} />)}
      </Rail>
      {rows.map(([title, list]) => list.length > 0 && (
        <Rail key={title} title={title} href="/shop">
          {list.map((p) => <CompactProductCard key={p.id} product={p} />)}
        </Rail>
      ))}
      <RecentlyViewedSlider />
      <InfiniteProductCatalog categories={categories} />
      {details}
      <IntrihubBrandSEOSection />
    </ShopPage>
  );
}
