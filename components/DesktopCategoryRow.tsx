"use client";

import { useRef } from "react";
import Link from "next/link";
import { resolveCanonicalCategorySlug } from "@/lib/redirects/category-map";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Category } from "@/lib/data/categories";
import { SafeImage } from "@/components/ui/SafeImage";

interface DesktopCategoryRowProps {
  categories: Category[];
}

function SafeDesktopCategoryCard({
  cat,
}: {
  cat: Category;
}) {
  const categoryImage = cat.image && cat.image.trim() ? cat.image : `/images/categories/cat-${cat.slug}.webp`;

  return (
    <Link
      href={`/shop/${resolveCanonicalCategorySlug(cat.slug)}`}
      aria-label={`Explore ${cat.name}`}
      className="shrink-0 w-[155px] sm:w-[165px] lg:w-[175px] group"
    >
      <div className="bg-white rounded-2xl p-2 border border-gray-200/90 shadow-2xs hover:shadow-md hover:border-[#F26522] transition-all text-center flex flex-col h-full active:scale-98">
        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 shrink-0">
          <SafeImage
            src={categoryImage}
            fallbackSrc={`/images/categories/cat-${cat.slug}.jpg`}
            alt=""
            fill
            className="object-cover group-hover:scale-108 transition-transform duration-300"
            sizes="175px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>

        <div className="px-1 py-2 flex items-center justify-center flex-1">
          <p className="text-xs sm:text-sm font-bold text-[#08264f] group-hover:text-[#F26522] transition-colors leading-tight line-clamp-1">
            {cat.name}
          </p>
        </div>
      </div>
    </Link>
  );
}

/**
 * DesktopCategoryRow
 * Seamless slow auto-scrolling category marquee.
 * Pauses on mouse hover and resumes smoothly on mouse leave.
 */
export default function DesktopCategoryRow({ categories }: DesktopCategoryRowProps) {
  const topCategories = categories.filter((c) => !c.parentId);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleManualScroll = (direction: "left" | "right") => {
    if (!scrollContainerRef.current) return;
    const shift = 420;
    scrollContainerRef.current.scrollBy({
      left: direction === "left" ? -shift : shift,
      behavior: "smooth",
    });
  };

  return (
    <section
      id="categories"
      className="py-6 select-none relative group/row"
    >
      <div className="w-full max-w-[1400px] mx-auto px-4 md:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl lg:text-2xl font-extrabold text-[#08264f] tracking-tight">
              Categories
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleManualScroll("left")}
              aria-label="Previous categories"
              className="w-8 h-8 rounded-full bg-white border border-gray-200 hover:border-[#F26522] hover:text-[#F26522] text-[#08264f] shadow-2xs flex items-center justify-center transition-all cursor-pointer active:scale-95"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => handleManualScroll("right")}
              aria-label="Next categories"
              className="w-8 h-8 rounded-full bg-white border border-gray-200 hover:border-[#F26522] hover:text-[#F26522] text-[#08264f] shadow-2xs flex items-center justify-center transition-all cursor-pointer active:scale-95"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* High-Performance Smooth Horizontal Track */}
        <div
          ref={scrollContainerRef}
          className="overflow-x-auto scrollbar-none py-1 scroll-smooth"
        >
          <div className="flex items-center gap-3.5 pr-3.5 w-max">
            {topCategories.map((cat) => (
              <SafeDesktopCategoryCard
                key={`cat-${cat.slug}`}
                cat={cat}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
