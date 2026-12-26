import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { handleMobileCorsOptions, mobileApiResponse } from "@/lib/mobile-auth";
import { blockAuthors, listBlocks, unblock } from "@/lib/review-safety";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

/** The people whose reviews this customer has blocked. Guests keep their list on the phone. */
async function withUser(req: NextRequest, work: (userId: string) => Promise<Response | void>) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return mobileApiResponse({ success: false, error: "Please log in." }, 401);
    return (await work(user.id)) || mobileApiResponse({ success: true, blocks: await listBlocks(user.id) });
  } catch (error) {
    console.error("[/api/reviews/blocks]", error);
    return mobileApiResponse({ success: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export async function GET(req: NextRequest) {
  return withUser(req, async () => {});
}

export async function POST(req: NextRequest) {
  return withUser(req, async (userId) => {
    const body = z.object({ reviewIds: z.array(z.string().min(1).max(64)).min(1).max(50) }).safeParse(await req.json().catch(() => null));
    if (!body.success) return mobileApiResponse({ success: false, error: "No review given." }, 400);
    await blockAuthors(userId, body.data.reviewIds);
  });
}

export async function DELETE(req: NextRequest) {
  return withUser(req, async (userId) => {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return mobileApiResponse({ success: false, error: "Nobody chosen." }, 400);
    await unblock(userId, id);
  });
}
