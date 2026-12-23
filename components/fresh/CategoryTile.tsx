import Link from "next/link";
import type { Category } from "@/lib/data/categories";
import { resolveCanonicalCategorySlug } from "@/lib/redirects/category-map";
import { shortCategoryName } from "@/lib/category-names";
import { SafeImage } from "@/components/ui/SafeImage";

export default function CategoryTile({ category: c }: { category: Category }) {
  return (
    <Link className="f-cat" href={`/shop/${resolveCanonicalCategorySlug(c.slug)}`} aria-label={c.name}>
      <div className="f-ci"><SafeImage src={`/images/categories/cat-${c.slug}.webp`} fallbackSrc={c.image || `/images/categories/cat-${c.slug}.jpg`} alt="" fill sizes="(max-width: 767px) 20vw, 200px" className="object-cover" /></div>
      <span>{shortCategoryName(c.name)}</span>
    </Link>
  );
}
