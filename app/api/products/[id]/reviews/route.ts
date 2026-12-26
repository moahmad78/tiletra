import { NextRequest, NextResponse } from "next/server";
import { getPublishedReviewsForProduct } from "@/lib/actions/reviews";
import { getAuthenticatedMobileUser, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { hiddenAuthors, publicAuthorName } from "@/lib/review-safety";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "10", 10);
    const sort = (searchParams.get("sort") || "newest") as "newest" | "highest" | "lowest";

    // Newer apps ask for a list made for this person: blocked people left out, own reviews marked.
    const personal = searchParams.get("me") === "1";
    const viewer = personal ? await getAuthenticatedMobileUser(req) : null;
    if (personal && !viewer && req.headers.get("authorization")) {
      return NextResponse.json({ success: false, error: "Please log in again." }, { status: 401 });
    }
    const blocked = (searchParams.get("blocked") || "").split(",").filter(Boolean).slice(0, 50);
    const hideAuthors = personal ? await hiddenAuthors(viewer?.id, blocked) : [];

    const result = await getPublishedReviewsForProduct(id, { page, limit, sort, hideAuthors });

    // Format author names for customer privacy ("First L.")
    const people: string[] = [...new Set<string>(result.reviews.map((r: any) => r.userId))];
    const formattedReviews = result.reviews.map((r: any) => {
      return {
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        status: r.status,
        author: publicAuthorName(r.user?.name),
        mine: Boolean(viewer && r.userId === viewer.id),
        // Same number, same person, in this answer only: lets the app hide all of theirs at once.
        person: people.indexOf(r.userId),
        authorAvatar: r.user?.avatar || null,
        verifiedPurchase: true,
        createdAt: r.createdAt,
        media: r.media || [],
      };
    });

    const responseData = {
      success: true,
      reviews: formattedReviews,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      stats: result.stats,
    };

    const res = NextResponse.json(responseData);
    if (personal) res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("Access-Control-Allow-Origin", "*");
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    return res;
  } catch (error: any) {
    console.error("[GET /api/products/:id/reviews Error]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch product reviews" },
      { status: 500 }
    );
  }
}
