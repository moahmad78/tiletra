import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readFile } from "fs/promises";
import path from "path";
import { isValidSafeFilename } from "@/lib/sanitization";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await params;

    if (!filename) {
      return new NextResponse(null, {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
        },
      });
    }

    // Path Traversal Mitigation: strictly validate filename format
    if (!isValidSafeFilename(filename)) {
      return NextResponse.json(
        {
          success: false,
          error: "Security validation failed: Invalid filename or path traversal detected.",
        },
        { status: 400 }
      );
    }

    const uploadDir = path.resolve(process.cwd(), "public", "uploads");
    const localFilePath = path.resolve(uploadDir, filename);

    // Defense-in-depth: Verify resolved path strictly resides within the authorized uploads directory
    if (!localFilePath.startsWith(uploadDir)) {
      return NextResponse.json(
        {
          success: false,
          error: "Security validation failed: Path traversal detected.",
        },
        { status: 400 }
      );
    }

    const getSafeMediaHeaders = (mimeType: string, isStaticPlaceholder: boolean = false) => {
      const isSafeImage = ["image/webp", "image/jpeg", "image/jpg", "image/png", "image/gif", "image/avif"].includes(mimeType);

      const headers: Record<string, string> = {
        "Content-Type": mimeType,
        "Cache-Control": filename.startsWith("kyc-") ? "private, no-store" : isStaticPlaceholder ? "public, max-age=86400" : "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": isSafeImage
          ? "inline"
          : mimeType === "application/pdf"
          ? `attachment; filename="${filename.replace(/\.[a-z0-9]+$/i, "")}.pdf"`
          : "attachment",
      };

      if (!isSafeImage) {
        headers["Content-Security-Policy"] = "default-src 'none'; sandbox;";
      }

      return headers;
    };

    // 1. Try local disk first (for localhost & cached container images)
    try {
      const fileBuffer = await readFile(localFilePath);
      const ext = path.extname(filename).toLowerCase();
      // Papers sent before 24 Dec 2026 were saved with a .webp name even when they were PDFs.
      const isPdf = fileBuffer.subarray(0, 5).toString("latin1") === "%PDF-";
      const mimeType = isPdf
        ? "application/pdf"
        : ext === ".webp"
          ? "image/webp"
          : ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".gif"
          ? "image/gif"
          : ext === ".avif"
          ? "image/avif"
          : ext === ".pdf"
          ? "application/pdf"
          : "application/octet-stream";

      return new NextResponse(fileBuffer, {
        status: 200,
        headers: getSafeMediaHeaders(mimeType),
      });
    } catch {
      // Local disk read failed or running in serverless / live production environment
    }

    // 2. Query PostgreSQL database for permanent persistent media
    const dbFile = await (prisma as any).uploadedFile.findUnique({
      where: { fileName: filename },
    });

    if (dbFile && dbFile.dataBase64) {
      const imageBuffer = Buffer.from(dbFile.dataBase64, "base64");
      const safeMime =
        dbFile.mimeType === "image/svg+xml"
          ? "application/octet-stream"
          : dbFile.mimeType || "image/webp";
      return new NextResponse(imageBuffer, {
        status: 200,
        headers: getSafeMediaHeaders(safeMime),
      });
    }

    // 3. Not here: say so, so the page can show its placeholder or try again. An empty picture hid the problem.
    return new NextResponse(null, {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: any) {
    console.error("[Media Route Error]:", error);
    return new NextResponse(null, {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}
