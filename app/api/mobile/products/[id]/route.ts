import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { forCustomers } from "@/lib/mobile-product";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
        status: "active",
        approvalStatus: "approved",
        AND: [
          {
            OR: [
              { vendorId: null },
              { vendor: { isOnline: true } },
            ],
          },
        ],
      },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            slug: true,
            logo: true,
            description: true,
            category: true,
            isOnline: true,
          },
        },
        variants: { where: { active: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        priceTiers: true,
        attributes: true,
        // Only what a customer may see: no hidden reviews, and not who wrote them or on which order.
        reviews: {
          where: { status: "PUBLISHED" },
          select: { id: true, productId: true, rating: true, title: true, body: true, status: true, createdAt: true },
          take: 10,
          orderBy: { createdAt: "desc" },
        },
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            calculatorType: true,
          },
        },
      },
    });

    if (!product) {
      return mobileApiResponse({ success: false, error: "Product not found or currently unavailable" }, 404);
    }

    // Fetch related products
    const relatedProducts = await prisma.product.findMany({
      where: {
        categorySlug: product.categorySlug,
        id: { not: product.id },
        status: "active",
        approvalStatus: "approved",
        AND: [
          {
            OR: [
              { vendorId: null },
              { vendor: { isOnline: true } },
            ],
          },
        ],
      },
      take: 6,
      select: {
        id: true,
        name: true,
        slug: true,
        images: true,
        pricePerSqft: true,
        mrp: true,
        unitOfSale: true,
        rating: true,
        reviewCount: true,
      },
    });

    return mobileApiResponse({
      success: true,
      product: (await forCustomers([product]))[0],
      relatedProducts,
    });
  } catch (err: any) {
    console.error("Mobile product details error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to fetch product details" },
      500
    );
  }
}
