import { NextRequest, NextResponse } from "next/server";
import { checkIsAdmin } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

/**
 * Proxies authenticated Delhivery packing slip PDF retrieval for admin label printing.
 * GET /api/shipping/label?provider=delhivery&waybill=...
 */
export async function GET(req: NextRequest) {
  const isAdmin = await checkIsAdmin();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const waybill = searchParams.get("waybill")?.trim();
  const provider = (searchParams.get("provider") || "delhivery").toLowerCase();

  if (!waybill) {
    return NextResponse.json({ error: "Waybill is required" }, { status: 400 });
  }

  if (provider !== "delhivery") {
    return NextResponse.json({ error: "Unsupported provider for direct label proxy" }, { status: 400 });
  }

  const token = process.env.DELHIVERY_API_TOKEN?.trim();
  const baseUrl = (process.env.DELHIVERY_BASE_URL?.trim() || "https://track.delhivery.com").replace(/\/$/, "");
  if (!token) {
    return NextResponse.json({ error: "DELHIVERY_API_TOKEN is not configured" }, { status: 500 });
  }

  try {
    const res = await fetch(
      `${baseUrl}/api/p/packing_slip?wbns=${encodeURIComponent(waybill)}&pdf=true`,
      {
        method: "GET",
        headers: { Authorization: `Token ${token}` },
      }
    );

    const contentType = res.headers.get("content-type") || "application/pdf";
    if (contentType.includes("application/json")) {
      const data = await res.json().catch(() => ({}));
      const pdfLink = data?.packages?.[0]?.pdf_download_link || data?.pdf_download_link;
      if (pdfLink) {
        return NextResponse.redirect(pdfLink);
      }
      return NextResponse.json(data, { status: res.status });
    }

    const buffer = await res.arrayBuffer();
    return new NextResponse(buffer, {
      status: res.status,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="delhivery-label-${waybill}.pdf"`,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to fetch Delhivery packing slip";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
