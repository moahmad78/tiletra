import { Metadata } from "next";
import { getProductBySlug, getProducts } from "@/lib/actions/products";
import { prisma } from "@/lib/prisma";
import ProductDetailsClient from "@/components/ProductDetailsClient";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { BASE_SITE_URL, getCanonicalUrl, generateProductSchema, generateBreadcrumbSchema, truncateAtWord } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";
import { getRedirectForPath } from "@/lib/redirects";

export const revalidate = 60;

/** The apps share a link with the item's id in place of its name: send those to the real page. */
async function goToItemById(id: string) {
  const item = await prisma.product.findUnique({ where: { id }, select: { slug: true } }).catch(() => null);
  if (item && item.slug !== id) permanentRedirect(`/product/${item.slug}`);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    await goToItemById(slug);
    return {
      title: "Product Not Found",
      description: "The requested interior and construction product could not be found on IntriHub.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const isDiscontinued = product.status === "discontinued";
  const canonicalUrl = getCanonicalUrl(`/product/${product.slug}`);
  // Specific high-intent titles & descriptions for curated products
  let title = product.name;
  let description = "";

  if (product.slug === "m-sand-50-kg-bag-1742") {
    title = "M-Sand 50 kg Bag Price in Bangalore";
    description = "Buy manufactured M-sand 50 kg bag in Bangalore at ₹249 on IntriHub. High-grade plastering and masonry sand with fast direct-to-site delivery.";
  } else if (product.slug === "adani-acc-suraksha-power-ppc-cement-50-kg-bag-0862") {
    title = "ACC Suraksha Cement 50kg Price Bangalore";
    description = "Buy Adani ACC Suraksha Power PPC Cement 50 kg bag at ₹399 in Bangalore on IntriHub. Premium moisture-resistant cement with prompt site delivery.";
  } else {
    title = isDiscontinued
      ? `${product.name} (Discontinued)`
      : product.name.includes("Bangalore") || product.name.includes("Price")
      ? product.name
      : `${product.name} in Bangalore`;
    if (title.length > 48) {
      title = truncateAtWord(title, 48);
    }
    const cleanDesc = (product.description || "")
      .replace(/#{1,6}\s+[^\n]+/g, "")
      .replace(/[*_`~[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    description = cleanDesc.length > 10
      ? truncateAtWord(cleanDesc, 155)
      : `Buy ${product.name} online on IntriHub. Direct building & interior materials with rapid site delivery across Bangalore.`;
  }

  const validImages = (product.images || [])
    .filter((img) => typeof img === "string" && !img.startsWith("data:"))
    .map((img) =>
      img.startsWith("http") ? img : `${BASE_SITE_URL}${img.startsWith("/") ? img : `/${img}`}`
    );

  // One small picture made for link previews. The photo's name in the address makes a new photo show up at once.
  const photoKey = validImages[0]?.split("/").pop()?.replace(/\W+/g, "").slice(-16) || "0";
  const shareImage = `${BASE_SITE_URL}/share/${encodeURIComponent(product.slug)}?v=${photoKey}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    // Add noindex for discontinued items per PRD section 4.1 while still returning HTTP 200 with alternatives
    robots: isDiscontinued
      ? {
          index: false,
          follow: true,
        }
      : {
          index: true,
          follow: true,
        },
    openGraph: {
      title: `${title} | IntriHub`,
      description,
      url: canonicalUrl,
      type: "website",
      siteName: "IntriHub",
      images: [{ url: shareImage, width: 1200, height: 630, type: "image/jpeg", alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | IntriHub`,
      description,
      images: [shareImage],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, allProducts, publishedReviews] = await Promise.all([
    getProductBySlug(slug),
    getProducts(),
    prisma.review.findMany({
      where: {
        product: { slug },
        status: "PUBLISHED",
      },
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        createdAt: true,
        user: {
          select: {
            name: true,
          },
        },
        media: {
          select: {
            id: true,
            type: true,
            url: true,
            thumbnailUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }).catch(() => []),
  ]);

  if (!product) {
    await goToItemById(slug);
    // Check if a permanent 301 redirect exists for this product URL
    const redirectRecord = await getRedirectForPath(`/product/${slug}`);
    if (redirectRecord && redirectRecord.toPath) {
      // 301/308 records are permanent: send 308 so Google moves the URL over
      // instead of keeping the old one (a 307 is treated as temporary).
      if (redirectRecord.statusCode === 302 || redirectRecord.statusCode === 307) {
        redirect(redirectRecord.toPath);
      }
      permanentRedirect(redirectRecord.toPath);
    }
    notFound();
  }

  const categoryRelated = allProducts.filter(
    (p) => p.categorySlug === product.categorySlug && p.id !== product.id
  );
  const otherCategoryPool = allProducts.filter(
    (p) => p.id !== product.id && p.categorySlug !== product.categorySlug
  );
  const relatedProducts = [
    ...categoryRelated,
    ...otherCategoryPool,
  ].slice(0, categoryRelated.length >= 12 ? 12 : 6);

  const productExtra = product as Record<string, unknown>;
  const fallbackPrice =
    typeof productExtra.pricePerSqft === "number"
      ? productExtra.pricePerSqft
      : typeof productExtra.mrp === "number"
      ? productExtra.mrp
      : 0;

  const minPrice = product.variants?.length
    ? Math.min(...product.variants.map((v) => v.pricePerBox || v.pricePerSqft || 0))
    : fallbackPrice;

  const schemaImages = (product.images || [])
    .filter((img) => typeof img === "string" && !img.startsWith("data:"))
    .map((img) =>
      img.startsWith("http") ? img : `${BASE_SITE_URL}${img.startsWith("/") ? img : `/${img}`}`
    );
  const rawReviewCount = typeof productExtra.reviewCount === "number" ? productExtra.reviewCount : 0;
  const realReviewCount =
    publishedReviews.length > 0
      ? publishedReviews.length
      : rawReviewCount;

  const rawAvgRating = typeof productExtra.avgRating === "number" ? productExtra.avgRating : null;
  const realAvgRating =
    publishedReviews.length > 0
      ? Number((publishedReviews.reduce((sum, r) => sum + r.rating, 0) / publishedReviews.length).toFixed(1))
      : rawAvgRating;

  const productSchema = generateProductSchema({
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    images: schemaImages.length > 0 ? schemaImages : [`${BASE_SITE_URL}/images/intrihub-og-image.jpg`],
    price: minPrice,
    inStock: product.variants?.some((v) => v.stockBoxes > 0) ?? true,
    categoryName: product.categoryName || product.categorySlug,
    brand: typeof productExtra.brand === "string" ? productExtra.brand : "IntriHub",
    material: product.material,
    avgRating: realAvgRating,
    reviewCount: realReviewCount,
    reviews: publishedReviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      createdAt: r.createdAt,
      author: r.user?.name || "Verified Customer",
    })),
  });

  const breadcrumbsSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    {
      name: product.categoryName || "Shop",
      url: `/shop/${product.categorySlug || ""}`,
    },
    { name: product.name, url: `/product/${product.slug}` },
  ]);

  return (
    <>
      <JsonLd data={productSchema} />
      <JsonLd data={breadcrumbsSchema} />
      <ProductDetailsClient
        product={product}
        relatedProducts={relatedProducts}
        allProducts={allProducts}
      />
    </>
  );
}

