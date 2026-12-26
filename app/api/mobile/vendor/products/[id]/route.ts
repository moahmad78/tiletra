import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { updateVendorProduct, deleteVendorProduct } from "@/lib/actions/vendor";
import { formatProduct } from "@/lib/formatters";
import { getAuthenticatedVendor } from "@/lib/mobile-auth";
import { badPhotoLink, PHOTO_LINK_ERROR } from "@/lib/photo-link";

const OLD_APP_DEFAULTS: Record<string, string | number> = {
  material: "Glazed Vitrified (GVT)",
  finish: "Glossy",
  size: "600x600 mm (2x2 ft)",
  thickness: "9 mm",
  hsnCode: "6907",
  weightKg: 2.5,
  piecesPerBox: 4,
  coverageRate: 16,
  warrantyDuration: "1 Year",
};

/**
 * The edit page of app versions before 1.2.1 fills empty fields with tile details and always
 * sends empty lists and starting values for fields it does not show. Keep what is saved instead.
 */
function dropOldAppMadeUpValues(body: any, saved: any) {
  const isEmpty = (v: unknown) => v === null || v === undefined || v === "";

  for (const [key, madeUp] of Object.entries(OLD_APP_DEFAULTS)) {
    if (body[key] === madeUp && isEmpty(saved[key])) delete body[key];
  }

  for (const key of ["highlights", "keywords"]) {
    if (!Array.isArray(body[key]) || body[key].filter(Boolean).length === 0) delete body[key];
    else body[key] = [...new Set([...(Array.isArray(saved[key]) ? saved[key] : []), ...body[key].filter(Boolean)])];
  }
  if (body.condition === "New") delete body.condition;
  if (body.isFragile === false) delete body.isFragile;
  if (Number(body.minOrderQuantity) === 1) delete body.minOrderQuantity;
  delete body.dispatchLeadTime;
  delete body.warrantyType;

  if (Array.isArray(body.variants)) {
    for (const v of body.variants) {
      const was: any = saved.variants.find((x: any) => x.id === v?.id);
      if (!was) continue;
      for (const key of ["size", "finish"]) {
        if (v[key] === OLD_APP_DEFAULTS[key] && isEmpty(was[key]) && isEmpty(saved[key])) delete v[key];
      }
    }
  }
}

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        variants: true,
        attributes: true,
      },
    });

    if (!product || product.vendorId !== auth.vendor.id) {
      return mobileApiResponse({ success: false, error: "Product not found or unauthorized" }, 404);
    }

    return mobileApiResponse({
      success: true,
      product: {
        ...formatProduct(product),
        colorImages: (() => {
          try {
            const raw = (product.specs as any)?.colorImages;
            if (raw) return typeof raw === 'string' ? JSON.parse(raw) : raw;
            const attr = product.attributes?.find(a => a.key === 'colorImages');
            if (attr?.value) return JSON.parse(attr.value);
          } catch {}
          return undefined;
        })(),
      },
    });
  } catch (err: any) {
    console.error("Mobile get vendor product error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to fetch product" },
      500
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    // Only the edit page of app versions before 1.2.1 sends highlights.
    if (Array.isArray(body.highlights)) {
      const saved = await prisma.product.findFirst({
        where: { id, vendorId: auth.vendor.id },
        include: { variants: true },
      });
      if (saved) dropOldAppMadeUpValues(body, saved);
    }

    if (badPhotoLink(body)) {
      const saved = await prisma.product.findFirst({
        where: { id, vendorId: auth.vendor.id },
        select: { images: true, variants: { select: { image: true, swatchImage: true, images: true } } },
      });
      const has = [...(saved?.images || []), ...(saved?.variants || []).flatMap((v) => [v.image, v.swatchImage, ...v.images])];
      if (badPhotoLink(body, has.filter((photo): photo is string => Boolean(photo)))) {
        return mobileApiResponse({ success: false, error: PHOTO_LINK_ERROR }, 400);
      }
    }

    const updateData: any = {};
    if (body.name !== undefined) updateData.name = body.name.trim();
    if (body.brand !== undefined) updateData.brand = body.brand?.trim() || null;
    if (body.modelNumber !== undefined) updateData.modelNumber = body.modelNumber?.trim() || null;
    if (body.sku !== undefined) updateData.sku = body.sku?.trim() || null;
    if (body.mrp !== undefined) updateData.mrp = body.mrp !== null && body.mrp !== "" ? Number(body.mrp) : null;
    if (body.unitOfSale !== undefined) updateData.unitOfSale = body.unitOfSale;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.categoryId !== undefined) updateData.categoryId = body.categoryId;
    if (body.categoryName !== undefined) updateData.categoryName = body.categoryName;
    if (body.categorySlug !== undefined) updateData.categorySlug = body.categorySlug;
    if (body.material !== undefined) updateData.material = body.material;
    if (body.finish !== undefined) updateData.finish = body.finish;
    if (body.size !== undefined) updateData.size = body.size;
    if (body.thickness !== undefined) updateData.thickness = body.thickness;
    if (body.weightKg !== undefined) updateData.weightKg = body.weightKg !== null && body.weightKg !== "" ? Number(body.weightKg) : null;
    if (body.isBulky !== undefined) updateData.isBulky = Boolean(body.isBulky);
    if (body.hsnCode !== undefined) updateData.hsnCode = body.hsnCode?.trim() || null;
    if (body.gstRate !== undefined) updateData.gstRate = body.gstRate !== null && body.gstRate !== "" ? Number(body.gstRate) : undefined;
    if (body.gstPercent !== undefined) updateData.gstPercent = body.gstPercent !== null && body.gstPercent !== "" ? Number(body.gstPercent) : 18;
    if (body.coverageRate !== undefined) updateData.coverageRate = body.coverageRate !== null && body.coverageRate !== "" ? Number(body.coverageRate) : null;
    if (body.piecesPerBox !== undefined) updateData.piecesPerBox = body.piecesPerBox !== null && body.piecesPerBox !== "" ? Number(body.piecesPerBox) : null;
    if (body.wastageFactor !== undefined) updateData.wastageFactor = body.wastageFactor !== null && body.wastageFactor !== "" ? Number(body.wastageFactor) : 1.1;
    if (body.lowStockAlert !== undefined) updateData.lowStockAlert = body.lowStockAlert !== null && body.lowStockAlert !== "" ? Number(body.lowStockAlert) : 10;
    if (body.warrantyDuration !== undefined) updateData.warrantyDuration = body.warrantyDuration?.trim() || null;
    if (body.returnPolicyDays !== undefined) updateData.returnPolicyDays = body.returnPolicyDays !== null && body.returnPolicyDays !== "" ? Number(body.returnPolicyDays) : 7;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.hasVariants !== undefined) updateData.hasVariants = Boolean(body.hasVariants);
    if (body.highlights !== undefined) updateData.highlights = Array.isArray(body.highlights) ? body.highlights.filter(Boolean) : [];
    if (body.keywords !== undefined) updateData.keywords = Array.isArray(body.keywords) ? body.keywords.filter(Boolean) : [];
    if (body.manufacturer !== undefined) updateData.manufacturer = body.manufacturer?.trim() || null;
    if (body.condition !== undefined) updateData.condition = body.condition || "New";
    if (body.minOrderQuantity !== undefined) updateData.minOrderQuantity = Number(body.minOrderQuantity) || 1;
    if (body.maxOrderQuantity !== undefined) updateData.maxOrderQuantity = body.maxOrderQuantity ? Number(body.maxOrderQuantity) : null;
    // isBestseller / isTrending are set by IntriHub only, never from the vendor app.
    if (body.isNewArrival !== undefined) updateData.isNewArrival = Boolean(body.isNewArrival);

    if (body.images !== undefined) {
      updateData.images = Array.isArray(body.images) ? body.images : [body.images];
    }

    // Dynamic Attributes / Specifications (Key-Value)
    if (Array.isArray(body.attributes)) {
      updateData.attributes = body.attributes
        .filter((a: any) => a && typeof a.key === "string" && a.key.trim() && typeof a.value === "string" && a.value.trim())
        .map((a: any) => ({
          key: a.key.trim(),
          value: a.value.trim(),
        }));
    }

    // Dynamic Multi-Variants
    if (Array.isArray(body.variants) && body.variants.length > 0) {
      // The app sends only what its form shows; the rest of a saved option stays as it is.
      const savedOptions = await prisma.productVariant.findMany({ where: { productId: id, product: { vendorId: auth.vendor.id } } });
      const before = await prisma.product.findUnique({ where: { id }, select: { mrp: true } });
      const mrpChanged = Boolean(body.mrp) && Number(body.mrp) !== Number(before?.mrp ?? 0);
      updateData.variants = body.variants.map((v: any, vIdx: number) => {
        const was: any = savedOptions.find((x) => x.id === v.id) || {};
        const vPricePerBox = Number(v.pricePerBox || v.price || 0);
        const vPricePerSqft = Number(v.pricePerSqft || 0);
        const vStock = Number(v.stockBoxes !== undefined && v.stockBoxes !== null ? v.stockBoxes : 50);
        const vSqftPerBox = Number(v.sqftPerBox || was.sqftPerBox || body.coverageRate || 1);
        return {
          id: v.id && !v.id.startsWith("new-") ? v.id : undefined,
          sku: v.sku || null,
          variantName: v.variantName || v.color || "Standard",
          attributeLabel: was.attributeLabel || undefined,
          // The pack or size shown to the customer follows the size typed in the form.
          attributeValue: was.attributeValue ? (v.size && v.size !== was.size ? v.size : was.attributeValue) : undefined,
          ...(was.attributes && v.size && v.size !== was.size && was.attributeLabel
            ? { attributes: { ...was.attributes, [was.attributeLabel]: v.size } }
            : {}),
          size: v.size || body.size || "Standard",
          finish: v.finish || body.finish || "Standard",
          color: v.color || "Standard",
          colorHex: v.colorHex || null,
          swatchImage: v.swatchImage || null,
          image: v.image || (v.color && body.colorImages && body.colorImages[v.color]) || (Array.isArray(v.images) && v.images[0] ? v.images[0] : null),
          images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
          unit: v.unit || body.unitOfSale || "box",
          price: vPricePerBox,
          pricePerBox: vPricePerBox,
          pricePerSqft: vPricePerSqft,
          sqftPerBox: vSqftPerBox,
          piecesPerBox: v.piecesPerBox ? Number(v.piecesPerBox) : (was.piecesPerBox ?? (body.piecesPerBox ? Number(body.piecesPerBox) : 4)),
          stockBoxes: vStock,
          active: v.active !== undefined ? Boolean(v.active) : true,
          lowStockAlert: v.lowStockAlert ? Number(v.lowStockAlert) : (was.lowStockAlert ?? 10),
          minOrderQuantity: was.minOrderQuantity ?? undefined,
          maxOrderQuantity: was.maxOrderQuantity ?? undefined,
          barcode: was.barcode || undefined,
          isDefault: v.isDefault !== undefined ? Boolean(v.isDefault) : (was.isDefault ?? vIdx === 0),
          mrp: v.mrp ? Number(v.mrp) : was.mrp && !mrpChanged ? Number(was.mrp) : (body.mrp ? Number(body.mrp) : null),
          weightKg: v.weightKg ? Number(v.weightKg) : (was.weightKg ?? (body.weightKg ? Number(body.weightKg) : 2.5)),
        };
      });
      updateData.hasVariants = body.hasVariants ?? (body.variants.length > 1);
    } else if (body.pricePerBox !== undefined || body.pricePerSqft !== undefined || body.stockBoxes !== undefined) {
      // Single-item fallback: update default variant
      const existingProduct = await prisma.product.findUnique({
        where: { id },
        include: { variants: true },
      });
      if (existingProduct && existingProduct.variants.length > 0) {
        const v0 = existingProduct.variants[0];
        const newPricePerBox = body.pricePerBox !== undefined ? Number(body.pricePerBox) : Number(v0.pricePerBox || v0.price || 0);
        const newPricePerSqft = body.pricePerSqft !== undefined ? Number(body.pricePerSqft) : Number(v0.pricePerSqft || 0);
        const newStock = body.stockBoxes !== undefined ? Number(body.stockBoxes) : Number(v0.stockBoxes);
        updateData.variants = [
          {
            ...v0,
            price: newPricePerBox,
            pricePerBox: newPricePerBox,
            pricePerSqft: newPricePerSqft,
            stockBoxes: newStock,
            mrp: body.mrp !== undefined ? Number(body.mrp) : v0.mrp,
          },
        ];
      }
    }

    if (body.costPrice || body.buyRate || body.dispatchLeadTime || body.warrantyType || body.isFragile !== undefined || body.colorImages) {
      const current = await prisma.product.findUnique({ where: { id }, select: { specs: true } });
      const currentSpecs = (current?.specs as Record<string, any>) || {};
      updateData.specs = {
        ...currentSpecs,
        ...(body.costPrice || body.buyRate ? { costPrice: Number(body.costPrice || body.buyRate), buyRate: Number(body.costPrice || body.buyRate) } : {}),
        ...(body.dispatchLeadTime ? { dispatchLeadTime: body.dispatchLeadTime } : {}),
        ...(body.warrantyType ? { warrantyType: body.warrantyType } : {}),
        ...(body.isFragile !== undefined ? { isFragile: Boolean(body.isFragile) } : {}),
        ...(body.colorImages && typeof body.colorImages === 'object' ? { colorImages: JSON.stringify(body.colorImages) } : {}),
      };
    }

    const res = await updateVendorProduct(auth.vendor.id, id, updateData);

    if (!res.success || !res.product) {
      return mobileApiResponse({ success: false, error: res.error || "Failed to update product" }, 400);
    }

    return mobileApiResponse({
      success: true,
      product: res.product,
      message: "Product updated successfully!",
    });
  } catch (err: any) {
    console.error("Mobile patch vendor product error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to update product" },
      500
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const { id } = await params;
    const res = await deleteVendorProduct(auth.vendor.id, id);

    if (!res.success) {
      return mobileApiResponse({ success: false, error: res.error || "Failed to delete product" }, 400);
    }

    return mobileApiResponse({
      success: true,
      message: "Product removed successfully!",
    });
  } catch (err: any) {
    console.error("Mobile delete vendor product error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to delete product" },
      500
    );
  }
}
