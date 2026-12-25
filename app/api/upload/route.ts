import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import sharp from "sharp";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeFilename } from "@/lib/sanitization";
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_DOC_MIMES,
  ALLOWED_EXTENSIONS,
  verifyFileMagicBytes,
} from "@/lib/validations/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB limit

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anonymous";
    const rateCheck = checkRateLimit(`upload:${ip}`, 30, 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: "Upload rate limit exceeded. Please wait before uploading more files." },
        { status: 429 }
      );
    }

    let isAuthorized = false;
    let actorType = "UNKNOWN";
    let effectiveVendorId: string | null = null;

    // 1. Check Vendor Workspace Auth (passes req for cookie & header inspection)
    try {
      const { resolveVendorContext } = await import("@/lib/vendor-workspace-auth");
      const workspaceContext = await resolveVendorContext(req);
      if (workspaceContext) {
        isAuthorized = true;
        actorType = workspaceContext.actor.type;
        effectiveVendorId = workspaceContext.vendorId;
      }
    } catch { }

    // 2. Check Admin Auth (cookie or header)
    if (!isAuthorized) {
      try {
        const { checkIsAdmin, verifyAdminSessionToken } = await import("@/lib/server-auth");
        const isAdmin = await checkIsAdmin();
        if (isAdmin) {
          isAuthorized = true;
          actorType = "ADMIN";
        } else {
          const adminCookie = req.cookies.get("intrihub_admin_token")?.value;
          if (adminCookie) {
            const verified = verifyAdminSessionToken(adminCookie);
            if (verified.valid) {
              isAuthorized = true;
              actorType = "ADMIN";
            }
          }
        }
      } catch { }
    }

    // 3. Check CPO Auth (cookie, x-cpo-token, or Bearer auth)
    if (!isAuthorized) {
      try {
        const cpoCookie =
          req.cookies.get("intrihub_cpo_token")?.value ||
          req.headers.get("x-cpo-token") ||
          (req.headers.get("authorization")?.startsWith("Bearer ")
            ? req.headers.get("authorization")?.replace("Bearer ", "").trim()
            : undefined);
        if (cpoCookie) {
          const { verifyCpoSessionToken } = await import("@/lib/cpo/auth");
          const verified = await verifyCpoSessionToken(cpoCookie);
          if (verified.valid) {
            isAuthorized = true;
            actorType = "CPO";
          }
        }
        if (!isAuthorized) {
          const { getCpoSession } = await import("@/lib/cpo/auth");
          const cpoSession = await getCpoSession();
          if (cpoSession) {
            isAuthorized = true;
            actorType = "CPO";
          }
        }
      } catch { }
    }

    // 4. Check Vendor Auth
    if (!isAuthorized) {
      try {
        const { getAuthenticatedVendor, verifyVendorSessionToken } = await import("@/lib/server-auth");
        const vendor = await getAuthenticatedVendor();
        if (vendor) {
          isAuthorized = true;
          actorType = "VENDOR";
          effectiveVendorId = vendor.vendorId;
        } else {
          const vendorCookie = req.cookies.get("intrihub_vendor_token")?.value;
          if (vendorCookie) {
            const verified = verifyVendorSessionToken(vendorCookie);
            if (verified.valid && verified.vendorId) {
              isAuthorized = true;
              actorType = "VENDOR";
              effectiveVendorId = verified.vendorId;
            }
          }
        }
      } catch { }
    }

    // 4.5 Check Mobile Bearer Auth (Mobile Vendor / Mobile Admin)
    if (!isAuthorized) {
      try {
        const { getAuthenticatedMobileUser } = await import("@/lib/mobile-auth");
        const mobileUser = await getAuthenticatedMobileUser(req);
        if (mobileUser) {
          isAuthorized = true;
          actorType = mobileUser.role === "admin" || mobileUser.role === "superadmin" ? "ADMIN" : "VENDOR";
          if (actorType === "VENDOR") {
            const v = await prisma.vendor.findFirst({
              where: {
                OR: [
                  { ownerId: mobileUser.id },
                  ...(mobileUser.email && mobileUser.emailVerified ? [{ contactEmail: mobileUser.email }] : []),
                ],
              },
              select: { id: true },
            });
            // A customer changing their profile photo in the app has no shop.
            if (v) effectiveVendorId = v.id;
            else actorType = "USER";
          }
        }
      } catch { }
    }

    // 5. Check Customer/User Session or Dev Fallback
    if (!isAuthorized) {
      try {
        const sessionCookie = req.cookies.get("intrihub_session")?.value;
        if (sessionCookie) {
          isAuthorized = true;
          actorType = "USER";
        }
      } catch { }
    }

    // Papers for a vendor's KYC: added by the help desk, or by a new vendor on the public form (no login yet).
    const formData = await req.formData();
    const isKyc = formData.get("purpose") === "vendor-kyc";
    if (!isAuthorized && isKyc) {
      const { requireHelpdeskApi } = await import("@/lib/api-guard");
      if (!(await requireHelpdeskApi())) {
        isAuthorized = true;
        actorType = "HELPDESK";
      } else if (
        formData.getAll("file").length === 1 &&
        checkRateLimit(`upload-kyc:${ip}`, 12, 60 * 60 * 1000).allowed &&
        checkRateLimit("upload-kyc:all", 200, 60 * 60 * 1000).allowed
      ) {
        isAuthorized = true;
        actorType = "VENDOR_APPLICANT";
      } else {
        return NextResponse.json({ success: false, error: "Too many uploads. Please try again after some time." }, { status: 429 });
      }
    }

    if (!isAuthorized && process.env.NODE_ENV !== "production") {
      isAuthorized = true;
      actorType = "DEV_PANEL";
    }

    if (!isAuthorized) {
       return NextResponse.json(
         { success: false, error: "Unauthorized: You must be logged in as CPO, Admin, or Vendor to upload files." },
         { status: 401 }
       );
    }

    const files = (formData.getAll("file") as unknown) as File[];
    const shouldWatermark =
      formData.get("applyWatermark") === "true" ||
      formData.get("watermark") === "true" ||
      req.nextUrl.searchParams.get("watermark") === "true";

    let requestVendorId: string = "";

    if (actorType === "CPO" || actorType === "ADMIN" || actorType === "DEV_PANEL" || actorType === "USER") {
      let explicitVendorId = (
        (formData.get("vendorId") as string) ||
        req.nextUrl.searchParams.get("vendorId") ||
        ""
      ).trim();

      if (!explicitVendorId && actorType === "CPO") {
        try {
          const { getActiveCpoWorkspaceStatus } = await import("@/lib/cpo/auth");
          const ws = await getActiveCpoWorkspaceStatus();
          if (ws.active && ws.vendorId) {
            explicitVendorId = ws.vendorId;
          }
        } catch { }
      }

      if (!explicitVendorId) {
        try {
          const firstVendor = await prisma.vendor.findFirst({
            where: { status: "approved" },
            select: { id: true },
          });
          if (firstVendor) {
            explicitVendorId = firstVendor.id;
          }
        } catch { }
      }

      if (!explicitVendorId) {
        try {
          const anyVendor = await prisma.vendor.findFirst({
            select: { id: true },
          });
          if (anyVendor) {
            explicitVendorId = anyVendor.id;
          }
        } catch { }
      }

      requestVendorId = explicitVendorId || "system-catalog";
    } else if (actorType === "VENDOR") {
      if (!effectiveVendorId) {
        return NextResponse.json(
          { success: false, error: "Unauthorized: Vendor session missing vendorId." },
          { status: 401 }
        );
      }
      requestVendorId = effectiveVendorId;
    } else {
      requestVendorId = "system-catalog";
    }

    if (!files || files.length === 0) {
      return NextResponse.json({ success: false, error: "No files provided" }, { status: 400 });
    }

    const uploadDir = path.resolve(process.cwd(), "public", "uploads");
    const imagesUploadDir = path.resolve(process.cwd(), "public", "images", "uploads");
    try {
      await mkdir(uploadDir, { recursive: true });
      await mkdir(imagesUploadDir, { recursive: true });
    } catch {
      // Ignore directory creation errors on read-only serverless filesystems
    }

    const uploadedUrls: string[] = [];
    const base64List: string[] = [];

    for (const file of files) {
      if (!file.name) continue;

      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { success: false, error: `File "${file.name}" exceeds maximum allowed size of 10MB.` },
          { status: 400 }
        );
      }

      const mimeCandidate = (file.type || "").toLowerCase().trim();
      const extCandidate = path.extname(file.name).toLowerCase();

      // Explicitly reject SVG / XML / HTML / Executables to prevent Stored XSS and execution (PRD FR-9)
      if (
        mimeCandidate.includes("svg") ||
        mimeCandidate.includes("xml") ||
        mimeCandidate.includes("html") ||
        extCandidate === ".svg" ||
        extCandidate === ".xml" ||
        extCandidate === ".html" ||
        extCandidate === ".htm" ||
        extCandidate === ".js" ||
        extCandidate === ".php" ||
        !ALLOWED_EXTENSIONS.has(extCandidate)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Security validation failed: Only standard raster image formats (JPEG, PNG, WebP) and PDF documents are allowed. SVG and executable formats are prohibited.",
          },
          { status: 400 }
        );
      }

      const isImage = ALLOWED_IMAGE_MIMES.has(mimeCandidate);
      const isDoc = ALLOWED_DOC_MIMES.has(mimeCandidate);

      if (!isImage && !isDoc) {
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported MIME type: ${mimeCandidate}. Only image/jpeg, image/png, image/webp, and application/pdf are accepted.`,
          },
          { status: 400 }
        );
      }

      const rawBytes = await file.arrayBuffer();
      const rawBuffer = Buffer.from(rawBytes);

      // Deep inspection: Binary Magic Bytes Verification
      const magicCheck = verifyFileMagicBytes(rawBuffer);
      if (!magicCheck.valid) {
        return NextResponse.json(
          {
            success: false,
            error: "Security validation failed: File binary header does not match authorized image/document signatures.",
          },
          { status: 400 }
        );
      }

      let processedBuffer: Buffer = rawBuffer;
      let mimeType = "image/webp";
      let ext = ".webp";

      const rawBase = path.basename(file.name, path.extname(file.name));
      const sanitizedBase = sanitizeFilename(rawBase)
        .replace(/[^a-zA-Z0-9]/g, "-")
        .toLowerCase()
        .slice(0, 30);
      const vendorPrefix = requestVendorId
        ? `v-${requestVendorId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 15)}-`
        : "";
      // Identity papers get a name nobody can guess and that says nothing about what is inside.
      const fileStem = isKyc ? `kyc-${randomBytes(20).toString("hex")}` : `${vendorPrefix}${sanitizedBase || "upload"}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      // If PDF document, keep original buffer and mime
      if (extCandidate === ".pdf" || mimeCandidate === "application/pdf") {
        processedBuffer = rawBuffer;
        mimeType = "application/pdf";
        ext = ".pdf";
      } else {
        try {
          // Optimize raster image with sharp: resize to max 1600px, convert to WebP, quality 82 (PRD FR-3 & FR-9)
          let imageSharp = sharp(rawBuffer)
            .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true });

          if (shouldWatermark) {
            try {
              const meta = await sharp(rawBuffer).metadata();
              const imgW = meta.width || 800;
              const logoPath = path.resolve(process.cwd(), "public", "logo", "intri-web-logo.png");
              const targetW = Math.max(120, Math.min(480, Math.round(imgW * 0.28)));

              const watermarkBuffer = await sharp(logoPath)
                .resize({ width: targetW, fit: "inside" })
                .ensureAlpha()
                .linear([1, 1, 1, 0.65], [0, 0, 0, 0])
                .png()
                .toBuffer();

              imageSharp = imageSharp.composite([
                {
                  input: watermarkBuffer,
                  gravity: "southeast",
                  blend: "over",
                },
              ]);
            } catch (wmErr) {
              console.warn("[Upload] Watermark overlay skipped:", wmErr);
            }
          }

          processedBuffer = await imageSharp
            .webp({ quality: 82, effort: 4 })
            .toBuffer();
          mimeType = "image/webp";
          ext = ".webp";

          // Pre-generate 400px and 800px variants on disk if writable
          try {
            const buf400 = await sharp(processedBuffer)
              .resize({ width: 400, fit: "inside", withoutEnlargement: true })
              .webp({ quality: 80 })
              .toBuffer();
            await writeFile(path.join(uploadDir, `${fileStem}-400.webp`), buf400);
            await writeFile(path.join(imagesUploadDir, `${fileStem}-400.webp`), buf400);

            const buf800 = await sharp(processedBuffer)
              .resize({ width: 800, fit: "inside", withoutEnlargement: true })
              .webp({ quality: 80 })
              .toBuffer();
            await writeFile(path.join(uploadDir, `${fileStem}-800.webp`), buf800);
            await writeFile(path.join(imagesUploadDir, `${fileStem}-800.webp`), buf800);
          } catch {
            // Ignore disk write errors on serverless
          }
        } catch (sharpError) {
          console.warn("[Upload] Sharp optimization fallback to original:", sharpError);
          processedBuffer = rawBuffer;
          mimeType = mimeCandidate || "image/jpeg";
          ext = extCandidate || ".jpg";
        }
      }

      // Named after processing: a PDF keeps .pdf, a picture becomes .webp.
      const uniqueFileName = `${fileStem}${ext}`;

      const base64String = processedBuffer.toString("base64");
      const dataUri = `data:${mimeType};base64,${base64String}`;
      base64List.push(dataUri);

      const finalFileUrl = `/api/uploads/${uniqueFileName}`;

      // 1. Save permanently to PostgreSQL Database (100% First-Party Storage)
      try {
        await (prisma as any).uploadedFile.upsert({
          where: { fileName: uniqueFileName },
          update: {
            mimeType,
            dataBase64: base64String,
            sizeBytes: processedBuffer.length,
          },
          create: {
            fileName: uniqueFileName,
            mimeType,
            dataBase64: base64String,
            sizeBytes: processedBuffer.length,
          },
        });
      } catch (dbError) {
        console.error("[Upload] Failed to persist file to Neon DB:", dbError);
      }

      // 2. Also save to local disk if writable
      try {
        await writeFile(path.join(uploadDir, uniqueFileName), processedBuffer);
        await writeFile(path.join(imagesUploadDir, uniqueFileName), processedBuffer);
      } catch {
        // Ephemeral disk write ignore
      }

      uploadedUrls.push(finalFileUrl);
    }

    if (uploadedUrls.length === 0) {
      return NextResponse.json({ success: false, error: "The photo did not reach us. Please try again." }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      urls: uploadedUrls,
      url: uploadedUrls[0] || "",
      dataUris: base64List,
    });
  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "File upload failed" },
      { status: 500 }
    );
  }
}
