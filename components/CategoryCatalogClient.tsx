import type { Product } from "@/lib/data/products";
import Catalog from "@/components/fresh/Catalog";

export default function CategoryCatalogClient({ products, categoryName, headingLevel = "h1" }: { products: Product[]; categoryName: string; headingLevel?: "h1" | "h2" }) {
  return <Catalog products={products} title={categoryName} asH2={headingLevel === "h2"} />;
}
