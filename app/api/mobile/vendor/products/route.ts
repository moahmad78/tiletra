import { NextRequest } from "next/server";
import { mobileApiResponse, handleMobileCorsOptions } from "@/lib/mobile-auth";
import { getVendorProducts, createVendorProduct } from "@/lib/actions/vendor";
import { getAuthenticatedVendor } from "@/lib/mobile-auth";
import { badPhotoLink, PHOTO_LINK_ERROR } from "@/lib/photo-link";

export async function OPTIONS() {
  return handleMobileCorsOptions();
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const status = searchParams.get("status") || "all";
    const approvalStatus = searchParams.get("approvalStatus") || "all";

    const products = await getVendorProducts(auth.vendor.id, {
      search,
      status,
      approvalStatus,
    });

    return mobileApiResponse({
      success: true,
      products,
      count: products.length,
    });
  } catch (err: any) {
    console.error("Mobile vendor get products error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to fetch vendor products" },
      500
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedVendor(req);
    if ("error" in auth) {
      return mobileApiResponse({ success: false, error: auth.error }, auth.status as any);
    }

    const body = await req.json().catch(() => ({}));
    const {
      name,
      categoryId,
      categorySlug,
      categoryName,
      pricePerSqft,
      pricePerBox,
      mrp,
      unitOfSale,
      description,
      images,
      stockBoxes,
      material,
      finish,
      size,
      thickness,
      usage,
      look,
      status,
      brand,
      hsnCode,
      gstRate,
      piecesPerBox,
      sqftPerBox,
      lowStockAlert,
      warrantyDuration,
      returnPolicyDays,
      videoUrl,
      weightKg,
      isBulky,
      highlights,
      keywords,
      manufacturer,
      modelNumber,
      condition,
      countryOfOrigin,
      minOrderQuantity,
      maxOrderQuantity,
      costPrice,
      buyRate,
      vendorRate,
      dispatchLeadTime,
      warrantyType,
      isFragile,
      isBestseller,
      isTrending,
      isNewArrival,
      colorImages,
    } = body;

    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return mobileApiResponse({ success: false, error: "Please enter a valid product name" }, 400);
    }
    if (badPhotoLink(body)) return mobileApiResponse({ success: false, error: PHOTO_LINK_ERROR }, 400);

    const explicitSqft =
      pricePerSqft !== undefined && pricePerSqft !== null && pricePerSqft !== ""
        ? Number(pricePerSqft)
        : 0;
    const explicitBox =
      pricePerBox !== undefined && pricePerBox !== null && pricePerBox !== ""
        ? Number(pricePerBox)
        : 0;
    const numSqftPerBox = sqftPerBox ? Number(sqftPerBox) : 1;
    const resolvedBoxPrice =
      explicitBox > 0
        ? explicitBox
        : explicitSqft > 0
          ? explicitSqft * numSqftPerBox
          : 100;
    const numPrice = explicitSqft > 0 ? explicitSqft : resolvedBoxPrice;
    const resolvedVendorRate =
      vendorRate !== undefined && vendorRate !== null && vendorRate !== ""
        ? Number(vendorRate)
        : buyRate !== undefined && buyRate !== null && buyRate !== ""
          ? Number(buyRate)
          : costPrice !== undefined && costPrice !== null && costPrice !== ""
            ? Number(costPrice)
            : 0;

    const numMrp = mrp ? Number(mrp) : 0;
    const numStock = stockBoxes !== undefined && stockBoxes !== null && stockBoxes !== "" ? Number(stockBoxes) : 50;
    const rawImgList = Array.isArray(images) ? images : images ? [images] : [];
    const colorImgs = colorImages && typeof colorImages === "object" ? Object.values(colorImages).filter((x): x is string => typeof x === "string" && Boolean(x)) : [];
    const imgList = Array.from(new Set([...rawImgList, ...colorImgs]));

    const incomingVariants = Array.isArray(body.variants) && body.variants.length > 0
      ? body.variants.map((v: any) => {
          const vSqft = Number(v.pricePerSqft) || numPrice;
          const vBox = Number(v.pricePerBox) || (explicitBox > 0 ? explicitBox : vSqft * numSqftPerBox);
          // The app sends each variant's own customer price per box. Selling prices are
          // computed from the vendor rate, so give each variant a rate in the same
          // proportion as the main product; otherwise every variant got the main price.
          const ownBox = Number(v.pricePerBox) || 0;
          const rateRatio = resolvedVendorRate > 0 && explicitBox > 0 ? resolvedVendorRate / explicitBox : 0;
          const variantRate =
            v.vendorRate !== undefined && v.vendorRate !== null && v.vendorRate !== ""
              ? Number(v.vendorRate)
              : ownBox > 0 && rateRatio > 0 && ownBox !== explicitBox
                ? Math.round(ownBox * rateRatio * 100) / 100
                : undefined;
          return {
            ...(variantRate ? { vendorRate: variantRate } : {}),
            size: v.size || size || "Standard",
            finish: v.finish || finish || "Standard",
            color: v.color || "Standard",
            colorHex: v.colorHex || undefined,
            variantName: [v.color, v.size].filter((x: any) => x && x !== "Standard").join(" / ") || undefined,
            pricePerSqft: vSqft,
            pricePerBox: vBox,
            sqftPerBox: numSqftPerBox,
            stockBoxes: v.stockBoxes !== undefined && v.stockBoxes !== "" ? Number(v.stockBoxes) : numStock,
            // No MRP field per variant in the app: never let a dearer variant sit above its MRP.
            mrp: Number(v.mrp) || Math.max(numMrp, ownBox),
            thickness: v.thickness || thickness || undefined,
            image: v.image || (v.color && colorImages && colorImages[v.color]) || undefined,
            lowStockAlert: lowStockAlert ? Number(lowStockAlert) : undefined,
          };
        })
      : [
          {
            size: size || "Standard",
            finish: finish || "Standard",
            color: (body.selectedColors && body.selectedColors[0]) || "Standard",
            pricePerSqft: numPrice,
            pricePerBox: resolvedBoxPrice,
            sqftPerBox: numSqftPerBox,
            stockBoxes: numStock,
            mrp: numMrp,
            thickness: thickness || undefined,
            image: (body.selectedColors && body.selectedColors[0] && colorImages && colorImages[body.selectedColors[0]]) || (imgList.length > 0 ? imgList[0] : undefined),
            lowStockAlert: lowStockAlert ? Number(lowStockAlert) : undefined,
          },
        ];

    const res = await createVendorProduct(auth.vendor.id, {
      name: name.trim(),
      categoryId: categoryId || undefined,
      categorySlug: categorySlug || "general",
      categoryName: categoryName || "General",
      vendorRate: resolvedVendorRate > 0 ? resolvedVendorRate : undefined,
      mrp: numMrp,
      unitOfSale: unitOfSale || "box",
      material: material || "Standard",
      description: description?.trim() || "",
      images: imgList,
      status: status || "active",
      variants: incomingVariants,
      brand: brand?.trim() || undefined,
      hsnCode: hsnCode?.trim() || undefined,
      gstPercent: gstRate !== undefined && gstRate !== "" ? Number(gstRate) : undefined,
      hasVariants: Array.isArray(body.variants) && body.variants.length > 1,
      piecesPerBox: piecesPerBox ? Number(piecesPerBox) : undefined,
      coverageRate: sqftPerBox ? Number(sqftPerBox) : undefined,
      lowStockAlert: lowStockAlert ? Number(lowStockAlert) : undefined,
      warrantyDuration: warrantyDuration?.trim() || undefined,
      returnPolicyDays: returnPolicyDays !== undefined && returnPolicyDays !== "" ? Number(returnPolicyDays) : undefined,
      videoUrl: videoUrl?.trim() || undefined,
      weightKg: weightKg ? Number(weightKg) : undefined,
      isBulky: Boolean(isBulky),
      manufacturer: manufacturer?.trim() || undefined,
      modelNumber: modelNumber?.trim() || undefined,
      condition: condition || "New",
      countryOfOrigin: countryOfOrigin || "India",
      minOrderQuantity: minOrderQuantity ? Number(minOrderQuantity) : 1,
      maxOrderQuantity: maxOrderQuantity ? Number(maxOrderQuantity) : undefined,
      highlights: Array.isArray(highlights) ? highlights.filter(Boolean) : undefined,
      keywords: Array.isArray(keywords) ? keywords.filter(Boolean) : undefined,
      // "Bestseller" and "Trending" describe sales, so only IntriHub sets them (admin panel).
      isBestseller: false,
      isTrending: false,
      isNewArrival: Boolean(isNewArrival),
      specs: {
        ...(thickness ? { thickness } : {}),
        ...(usage ? { usage } : {}),
        ...(look ? { look } : {}),
        ...(costPrice || buyRate ? { costPrice: Number(costPrice || buyRate), buyRate: Number(costPrice || buyRate) } : {}),
        ...(dispatchLeadTime ? { dispatchLeadTime } : {}),
        ...(warrantyType ? { warrantyType } : {}),
        ...(isFragile ? { isFragile: true } : {}),
        ...(body.selectedColors && Array.isArray(body.selectedColors) ? { colours: body.selectedColors.join(", ") } : {}),
        ...(brand ? { brand: brand.trim() } : {}),
        ...(colorImages && typeof colorImages === "object" ? { colorImages: JSON.stringify(colorImages) } : {}),
        ...(manufacturer ? { manufacturer: manufacturer.trim() } : {}),
        ...(modelNumber ? { modelNumber: modelNumber.trim() } : {}),
        ...(hsnCode ? { hsnCode: hsnCode.trim() } : {}),
        ...(gstRate !== undefined && gstRate !== "" ? { gstRate: `${gstRate}%` } : {}),
        ...(piecesPerBox ? { piecesPerBox: `${piecesPerBox} pcs` } : {}),
        ...(sqftPerBox ? { coveragePerBox: `${sqftPerBox} sq.ft` } : {}),
        ...(warrantyDuration ? { warranty: warrantyDuration } : {}),
      },
    } as any);

    if (!res.success || !res.product) {
      return mobileApiResponse({ success: false, error: res.error || "Failed to create product" }, 400);
    }

    return mobileApiResponse({
      success: true,
      product: res.product,
      message: "Product created successfully!",
    }, 201);
  } catch (err: any) {
    console.error("Mobile vendor create product error:", err);
    return mobileApiResponse(
      { success: false, error: err.message || "Failed to create product" },
      500
    );
  }
}
