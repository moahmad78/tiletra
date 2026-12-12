import { NextRequest, NextResponse } from "next/server";
import {
  generateOrderInvoicePdfBuffer,
  verifyInvoicePdfSignature,
} from "@/lib/invoice-pdf";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const sig = req.nextUrl.searchParams.get("sig") || "";

  if (!verifyInvoicePdfSignature(id, sig)) {
    return NextResponse.json({ error: "Invalid or expired invoice signature" }, { status: 403 });
  }

  const res = await generateOrderInvoicePdfBuffer(id);
  if (!res) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(res.buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${res.filename}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
