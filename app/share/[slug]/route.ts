import path from "path";
import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { getProductBySlug } from "@/lib/actions/products";

/**
 * The picture shown when an item's link is shared on WhatsApp, Facebook and so on.
 * Those apps want a small JPEG of 1200x630, while our photos are large WebP files of any shape.
 */
const W = 1200;
const H = 630;
const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const FALLBACK = "/images/intrihub-og-image.jpg";

async function readPhoto(src: string): Promise<Buffer | null> {
  const clean = src.replace(/^https?:\/\/(www\.)?intrihub\.com/i, "").split("?")[0];
  if (!clean.startsWith("/")) return null;
  const upload = clean.match(/^\/(?:api\/)?uploads\/([\w.-]+)$/)?.[1];
  if (upload?.startsWith("kyc-")) return null;

  const file = path.resolve(PUBLIC_DIR, upload ? `uploads/${upload}` : `.${decodeURIComponent(clean)}`);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return null;
  const onDisk = await readFile(file).catch(() => null);
  if (onDisk || !upload) return onDisk;

  const row = await prisma.uploadedFile.findUnique({ where: { fileName: upload }, select: { dataBase64: true } });
  return row?.dataBase64 ? Buffer.from(row.dataBase64, "base64") : null;
}

async function drawCard(photo: Buffer): Promise<Buffer> {
  const [item, logo] = await Promise.all([
    sharp(photo).rotate().resize({ width: W - 80, height: H - 130, fit: "inside" }).toBuffer({ resolveWithObject: true }),
    sharp(path.join(PUBLIC_DIR, "logo", "intri-web-logo.png")).resize({ height: 56 }).png().toBuffer(),
  ]);
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: item.data, left: Math.round((W - item.info.width) / 2), top: 24 },
      { input: logo, left: 40, top: H - 80 },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  for (const src of (product?.images || []).slice(0, 3)) {
    try {
      const photo = typeof src === "string" ? await readPhoto(src) : null;
      if (!photo) continue;
      return new NextResponse(new Uint8Array(await drawCard(photo)), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
      });
    } catch (err) {
      console.warn("[share] could not draw", slug, err);
    }
  }
  return new NextResponse(null, { status: 302, headers: { Location: FALLBACK, "Cache-Control": "public, max-age=3600" } });
}
