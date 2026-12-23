import { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { BookOpen } from "lucide-react";
import ShopPage from "@/components/fresh/ShopPage";
import { EmptyNote, Heading } from "@/components/fresh/parts";
import { getGuidePosts, seedInitialGuidesIfEmpty, type GuidePostItem } from "@/lib/actions/guides";
import { BASE_SITE_URL, getCanonicalUrl, generateBreadcrumbSchema, safeJsonLd } from "@/lib/seo";

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; q?: string }>;
}): Promise<Metadata> {
  const resolved = searchParams ? await searchParams : {};
  const isFiltered = Boolean(
    (resolved.category && resolved.category !== "all") ||
      (resolved.q && resolved.q.trim().length > 0)
  );

  return {
    title: "Building & Interior Buying Guides",
    description:
      "Explore comprehensive buying guides for tiles, sanitaryware, electricals, plumbing, and architectural materials. Compare specs and calculate quantities.",
    alternates: {
      canonical: getCanonicalUrl("/guides"),
    },
    robots: {
      index: !isFiltered,
      follow: true,
    },
    openGraph: {
      title: "Building & Interior Buying Guides | IntriHub",
      description:
        "Expert technical buying guides for tiles, sanitaryware, electricals, plumbing, and construction materials.",
      url: getCanonicalUrl("/guides"),
      type: "website",
      siteName: "IntriHub",
      images: [
        {
          url: "/logo/intri-web-logo.png",
          width: 1200,
          height: 630,
          alt: "IntriHub Buying Guides",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Building & Interior Buying Guides | IntriHub",
      description:
        "Expert technical buying guides for tiles, sanitaryware, electricals, plumbing, and construction materials.",
      images: ["/logo/intri-web-logo.png"],
    },
  };
}

export const revalidate = 60; // ISR revalidate every 60 seconds

const TRENDS = [
  ["Matte tiles", "/matte-tiles-bangalore"], ["Terracotta tiles", "/terracotta-look-tiles"], ["Sandstone tiles", "/sandstone-effect-tiles"],
  ["Travertine tiles", "/warm-travertine-tiles"], ["Honey oak tiles", "/honey-oak-wood-tiles"], ["E0 plywood", "/e0-grade-plywood"],
  ["Veneer designs", "/plywood-veneer-designs"], ["Modular furniture", "/modular-plywood-furniture"], ["Acoustic panels", "/acoustic-panels-interior"],
  ["Nature laminates", "/nature-inspired-laminates"], ["Cement price", "/cement-price-in-bangalore"], ["TMT bar price", "/tmt-bar-price-in-bangalore"],
  ["Inspiration", "/inspiration"], ["Checklist for contractors", "/guides/interior-material-checklist-contractors"],
];

export default async function GuidesIndexPage({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; q?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const activeCategory = resolvedParams.category || "all";
  const searchQuery = (resolvedParams.q || "").toLowerCase();

  // Auto seed and fetch guides
  await seedInitialGuidesIfEmpty();
  const data = await getGuidePosts();
  const allGuides: GuidePostItem[] = (data.posts as any) || [];

  // Filter published only (with publish dates in past or now)
  const publishedGuides: GuidePostItem[] = allGuides.filter((g: GuidePostItem) => {
    if (g.status !== "PUBLISHED") return false;
    if (g.publishedAt && new Date(g.publishedAt).getTime() > Date.now()) return false;
    return true;
  });

  // Extract unique categories
  const categories: string[] = ["all", ...Array.from(new Set(publishedGuides.map((g: GuidePostItem) => g.category)))];

  // Apply filters
  const filteredGuides: GuidePostItem[] = publishedGuides.filter((guide: GuidePostItem) => {
    const matchesCategory =
      activeCategory === "all" ||
      guide.category.toLowerCase() === activeCategory.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      guide.title.toLowerCase().includes(searchQuery) ||
      guide.slug.toLowerCase().includes(searchQuery) ||
      (guide.excerpt && guide.excerpt.toLowerCase().includes(searchQuery));

    return matchesCategory && matchesSearch;
  });

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Guides & Resources", url: "/guides" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(breadcrumbsSchema),
        }}
      />
      <ShopPage page="guides">
        <Heading title="Guides" />
        <nav className="f-lookups f-gtop" aria-label="Topic">
          {categories.map((cat) => (
            <Link key={cat} href={cat === "all" ? "/guides" : `/guides?category=${encodeURIComponent(cat)}`} aria-current={activeCategory.toLowerCase() === cat.toLowerCase() ? "true" : undefined}>
              {cat === "all" ? "All" : cat}
            </Link>
          ))}
        </nav>
        {filteredGuides.length === 0 ? (
          <EmptyNote icon={<BookOpen className="f-i" />} title="No guides here yet" text="Try another topic." href="/guides" action="All guides" />
        ) : (
          <div className="f-guides">
            {filteredGuides.map((guide: GuidePostItem, n) => (
              <Link key={guide.id || guide.slug} href={`/guides/${guide.slug}`} className="f-card f-guide">
                <div className="f-gpic">
                  {guide.featuredImage ? <Image src={guide.featuredImage} alt="" fill sizes="(max-width:767px) 100vw, 420px" className="object-cover" priority={n < 2} /> : <BookOpen className="f-i" />}
                </div>
                <h2>{guide.title}</h2>
                <p className="f-mut">{(guide as any).readTime || `${guide.readTimeMinutes || 5} min read`}</p>
              </Link>
            ))}
          </div>
        )}
        <section className="f-sec">
          <div className="f-head"><h2>Material trends</h2></div>
          <nav className="f-lookups" aria-label="Material trends">{TRENDS.map(([name, href]) => <Link key={href} href={href}>{name}</Link>)}</nav>
        </section>
      </ShopPage>
    </>
  );
}
