"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Trash2, ExternalLink, Loader2 } from "lucide-react";
import ImageUploadManager from "@/components/admin/ImageUploadManager";
import UnifiedVariantManager from "@/components/shared/UnifiedVariantManager";
import PriceTierEditor, { type EditableTier } from "@/components/vendor/PriceTierEditor";
import { getVendorProductPriceTiers } from "@/lib/actions/vendor";
import AttributeEditor from "@/components/admin/AttributeEditor";
import { getProductById, updateProduct, deleteProduct } from "@/lib/actions/products";
import { getCategories } from "@/lib/actions/categories";
import type { Product, Material, ProductVariant, UnitOfSale, ProductAttribute } from "@/lib/data/products";
import { UNIT_OF_SALE_OPTIONS, getDefaultUnitOfSale } from "@/lib/units";
import { CATALOG_MATERIALS } from "@/lib/catalog";
import type { Category } from "@/lib/data/categories";
import { toast } from "sonner";

export default function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [categorySlug, setCategorySlug] = useState("floor-tiles");
  const [unitOfSale, setUnitOfSale] = useState<UnitOfSale>("box");
  // null until loaded, so a failed load never wipes saved tiers on save
  const [priceTiers, setPriceTiers] = useState<EditableTier[] | null>(null);
  const [tierBaseRate, setTierBaseRate] = useState<number | null>(null);
  const [optionRates, setOptionRates] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!id) return;
    getVendorProductPriceTiers(id).then((r) => {
      if (r.success) {
        setPriceTiers(r.tiers);
        setTierBaseRate(r.vendorRate);
        setOptionRates(r.optionRates);
      }
    });
  }, [id]);
  const [material, setMaterial] = useState<Material>("Vitrified");
  const [description, setDescription] = useState("");
  const [isBestseller, setIsBestseller] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [manualRating, setManualRating] = useState<string>("4.8");
  const [manualReviewCount, setManualReviewCount] = useState<string>("18");
  const [tagsInput, setTagsInput] = useState("");
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<any[]>([]);
  const [specs, setSpecs] = useState<any>({});
  const [coverageRate, setCoverageRate] = useState<string>("");
  const [piecesPerBox, setPiecesPerBox] = useState<string>("");
  const [wastagePercent, setWastagePercent] = useState<string>("10");

  // Advanced Specifications & Customization
  const [brand, setBrand] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [thickness, setThickness] = useState("");
  const [finish, setFinish] = useState("");
  const [warranty, setWarranty] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [gstPercent, setGstPercent] = useState("18");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");

  useEffect(() => {
    async function load() {
      try {
        setInitialLoading(true);
        const [p, cats] = await Promise.all([
          getProductById(id),
          getCategories(),
        ]);
        setProduct(p);
        setCategories(cats);

        if (p) {
          setName(p.name);
          setSlug(p.slug);
          setCategorySlug(p.categorySlug);
          setUnitOfSale(p.unitOfSale || "box");
          setMaterial(p.material);
          setDescription(p.description);
          setIsBestseller(p.isBestseller);
          setIsNew(p.isNew);
          setManualRating(p.manualRating !== null && p.manualRating !== undefined ? String(p.manualRating) : (p.rating ? String(p.rating) : "4.8"));
          setManualReviewCount(p.manualReviewCount !== null && p.manualReviewCount !== undefined ? String(p.manualReviewCount) : (p.reviewCount ? String(p.reviewCount) : "18"));
          setTagsInput(p.tags?.join(", ") || "");
          setImages(p.images);
          setHasVariants(Boolean(p.hasVariants) || (p.variants && p.variants.length > 1));
          setVariants(
            (p.variants || []).map((v) => ({
              ...v,
              variantName: v.variantName || v.attributeValue || v.size || "Standard",
              price: v.price !== null && v.price !== undefined ? Number(v.price) : Number(v.pricePerBox),
              active: v.active !== false,
              isDefault: Boolean(v.isDefault),
              images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
            }))
          );
          setAttributes(p.attributes || []);
          setSpecs(p.specs || {});
          setCoverageRate(p.coverageRate ? String(p.coverageRate) : "");
          setPiecesPerBox(p.piecesPerBox ? String(p.piecesPerBox) : "");
          setWastagePercent(p.wastageFactor ? String(Math.round((p.wastageFactor - 1) * 100)) : "10");

          // Load advanced specifications
          setBrand(p.brand || (p.specs as any)?.brand || "");
          setModelNumber(p.modelNumber || (p.specs as any)?.modelNumber || "");
          setThickness(p.thickness || (p.specs as any)?.thickness || "");
          setFinish(p.finish || (p.specs as any)?.finish || "");
          setWarranty(p.warranty || (p.specs as any)?.warranty || "");
          setHsnCode(p.hsnCode || (p.specs as any)?.hsnCode || "");
          setGstPercent(p.gstPercent ? String(p.gstPercent) : (p.gstRate ? String(p.gstRate) : "18"));
          setMetaTitle(p.metaTitle || "");
          setMetaDescription(p.metaDescription || "");
        }
      } catch (err) {
        console.error("Error loading product for editing:", err);
      } finally {
        setInitialLoading(false);
      }
    }
    load();
  }, [id]);

  if (initialLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="animate-spin text-[#F26522]" size={32} />
          <p className="text-sm font-bold text-[#052a51]">Loading product details...</p>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-white p-12 rounded-3xl text-center border border-gray-200">
        <p className="text-lg font-bold text-[#052a51]">Product Not Found</p>
        <Link href="/admin/products" className="mt-4 inline-block text-xs font-bold text-[#F26522]">
          ← Back to Products
        </Link>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Please enter product name");
      return;
    }
    if (images.length === 0) {
      toast.error("Please add at least one product photo");
      return;
    }
    // Validate Variants
    const activeVariants = variants.filter((v: any) => v.active !== false);
    if (activeVariants.length === 0) {
      toast.error("At least one active variant is required");
      return;
    }

    for (const v of activeVariants as any[]) {
      const priceVal = Number(v.price ?? v.pricePerBox ?? 0);
      if (isNaN(priceVal) || priceVal <= 0) {
        toast.error(`Variant "${v.variantName || v.size || "Unnamed"}" must have a valid selling price (> 0)`);
        return;
      }
      if (v.mrp && Number(v.mrp) < priceVal) {
        toast.error(`Selling price for "${v.variantName || v.size}" cannot exceed MRP (₹${v.mrp})`);
        return;
      }
    }

    const validImages = images.filter((img) => img && img.trim() && !img.includes("placeholder"));
    const primaryImg = validImages[0] || images[0] || null;

    const mappedVariants = variants.map((v: any, index) => {
      const price = Number(v.price ?? v.pricePerBox ?? 0);
      const cleanImg = v.image && validImages.includes(v.image) ? v.image : primaryImg;
      const cleanImages = Array.isArray(v.images) && v.images.length > 0
        ? v.images.filter((img: string) => validImages.includes(img))
        : (cleanImg ? [cleanImg] : []);

      return {
        id: v.id,
        variantName: v.variantName || v.size || `Variant ${index + 1}`,
        size: v.size || "Standard",
        finish: v.finish || "Glossy",
        color: v.color || "Standard",
        colorHex: v.colorHex || null,
        swatchImage: v.swatchImage || null,
        image: cleanImg,
        images: cleanImages.length > 0 ? cleanImages : (cleanImg ? [cleanImg] : []),
        unit: v.unit || unitOfSale,
        attributeLabel: v.attributeLabel || null,
        attributeValue: v.attributeValue || null,
        attributes: v.attributes || null,
        sku: v.sku || null,
        barcode: v.barcode || null,
        price,
        mrp: v.mrp ? Number(v.mrp) : null,
        pricePerBox: v.pricePerBox ? Number(v.pricePerBox) : price,
        pricePerSqft: v.pricePerSqft ? Number(v.pricePerSqft) : (price || 1000),
        sqftPerBox: v.sqftPerBox ? Number(v.sqftPerBox) : 1,
        weightKg: v.weightKg ? Number(v.weightKg) : 2.5,
        stockBoxes: v.stockBoxes !== undefined ? Number(v.stockBoxes) : 50,
        active: v.active !== false,
        lowStockAlert: v.lowStockAlert !== undefined ? Number(v.lowStockAlert) : 10,
        minOrderQuantity: v.minOrderQuantity !== undefined ? Number(v.minOrderQuantity) : 1,
        maxOrderQuantity: v.maxOrderQuantity ? Number(v.maxOrderQuantity) : null,
        isDefault: Boolean(v.isDefault),
      };
    });

    setSaving(true);
    const selectedCat = categories.find((c) => c.slug === categorySlug);

    const res = await updateProduct(product.id, {
      ...(priceTiers !== null ? { priceTiers } : {}),
      name: name.trim(),
      categorySlug,
      categoryName: selectedCat?.name || product.categoryName,
      description: description.trim(),
      material,
      images,
      unitOfSale,
      attributes,
      coverageRate: !isNaN(parseFloat(coverageRate)) && parseFloat(coverageRate) > 0 ? parseFloat(coverageRate) : null,
      piecesPerBox: !isNaN(parseInt(piecesPerBox, 10)) && parseInt(piecesPerBox, 10) > 0 ? parseInt(piecesPerBox, 10) : null,
      wastageFactor: (parseFloat(wastagePercent) || 10) / 100 + 1.0,
      hasVariants: hasVariants && mappedVariants.length > 0,
      variants: mappedVariants,
      isBestseller,
      isNew,
      manualRating: manualRating ? parseFloat(manualRating) : null,
      manualReviewCount: manualReviewCount ? parseInt(manualReviewCount, 10) : null,
      specs: {
        ...specs,
        brand: brand.trim() || undefined,
        modelNumber: modelNumber.trim() || undefined,
        thickness: thickness.trim() || undefined,
        finish: finish.trim() || undefined,
        warranty: warranty.trim() || undefined,
      },
      brand: brand.trim() || null,
      modelNumber: modelNumber.trim() || null,
      thickness: thickness.trim() || null,
      finish: finish.trim() || null,
      warranty: warranty.trim() || null,
      hsnCode: hsnCode.trim() || null,
      gstPercent: gstPercent ? Number(gstPercent) : 18,
      metaTitle: metaTitle.trim() || null,
      metaDescription: metaDescription.trim() || null,
    });

    setSaving(false);

    if (res.success) {
      toast.success(`"${name}" updated successfully!`);
      router.push("/admin/products");
    } else {
      toast.error(res.error || "Failed to update product");
    }
  };

  const handleDelete = async () => {
    if (window.confirm(`Are you sure you want to delete "${product.name}"?`)) {
      const res = await deleteProduct(product.id);
      if (res.success) {
        toast.success("Product deleted");
        router.push("/admin/products");
      } else {
        toast.error(res.error || "Failed to delete product");
      }
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white p-5 rounded-2xl border border-gray-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-100 transition-colors"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h2 className="text-xl font-black text-[#052a51]">Edit: {product.name}</h2>
            <p className="text-xs text-gray-400">ID: {product.id} · Category: {product.categoryName}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/product/${product.slug}`}
            target="_blank"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#052a51] bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
          >
            <ExternalLink size={13} />
            <span>Public Page</span>
          </Link>

          <button
            type="button"
            onClick={handleDelete}
            className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
            title="Delete this product"
          >
            <Trash2 size={16} />
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F26522] hover:bg-[#d95a1e] text-white text-xs font-bold rounded-xl shadow-md active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
            <span>{saving ? "Saving to DB..." : "Update Product"}</span>
          </button>
        </div>
      </div>

      {/* ── Section 1: Basic Information ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-[#052a51]">1. General Information</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Product Title *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex items-center justify-between">
              <span>URL Slug</span>
              <span className="text-[10px] text-emerald-600 font-medium lowercase">auto-managed by backend</span>
            </label>
            <input
              type="text"
              value={slug}
              readOnly
              disabled
              className="w-full px-3.5 py-2.5 bg-gray-100 border border-gray-200 rounded-xl text-sm font-mono text-gray-500 cursor-not-allowed select-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Category *
            </label>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-[#052a51] focus:outline-none focus:border-[#F26522] cursor-pointer"
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Unit of Sale *
            </label>
            <select
              required
              value={unitOfSale}
              onChange={(e) => setUnitOfSale(e.target.value as UnitOfSale)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-[#052a51] focus:outline-none focus:border-[#F26522] cursor-pointer"
            >
              {UNIT_OF_SALE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Material *
            </label>
            <select
              value={material}
              onChange={(e) => setMaterial(e.target.value as Material)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-[#052a51] focus:outline-none focus:border-[#F26522] cursor-pointer"
            >
              {CATALOG_MATERIALS.map((mat) => (
                <option key={mat} value={mat}>
                  {mat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Brand, Model, Thickness & Finish */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-gray-100">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Brand / Manufacturer
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Kajaria, Somany, Astral"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Model Number / Code
            </label>
            <input
              type="text"
              value={modelNumber}
              onChange={(e) => setModelNumber(e.target.value)}
              placeholder="e.g. MOD-8821, SER-09"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Thickness (e.g. 9mm, 12mm)
            </label>
            <input
              type="text"
              value={thickness}
              onChange={(e) => setThickness(e.target.value)}
              placeholder="e.g. 9 mm, 12 mm"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Surface Finish
            </label>
            <input
              type="text"
              value={finish}
              onChange={(e) => setFinish(e.target.value)}
              placeholder="e.g. Glossy, Matte, Carving"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
            Product Description
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-700 focus:outline-none focus:border-[#F26522]"
          />
        </div>
      </div>

      {/* ── Section 2: Dynamic Attributes & Specs ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-[#052a51]">2. Custom Specifications & Attributes</h3>
        <AttributeEditor attributes={attributes} onChange={setAttributes} />
      </div>

      {/* ── Section 3: Photo Gallery ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-[#052a51]">3. Product Photography</h3>
        <ImageUploadManager images={images} onChange={setImages} vendorId={product?.vendorId || null} />
      </div>

      {/* ── Section 4: Variants, Sizes & Pricing ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <UnifiedVariantManager
          hasVariants={hasVariants}
          onHasVariantsChange={setHasVariants}
          isAdminOrCpo
          variants={variants.map((v) => (v.costPrice == null && optionRates[v.id] ? { ...v, costPrice: optionRates[v.id] } : v)) as any}
          onChange={setVariants as any}
          unitOfSale={unitOfSale}
          vendorId={product.vendorId}
        />

        {priceTiers !== null && (
          <PriceTierEditor
            tiers={priceTiers}
            onChange={setPriceTiers}
            baseVendorRate={tierBaseRate}
            unitLabel={unitOfSale || "unit"}
          />
        )}

        {/* Coverage & Packaging Specifications */}
        <div className={`grid grid-cols-1 ${unitOfSale === "box" ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-4 pt-4 border-t border-gray-100`}>
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex justify-between">
              <span>
                {unitOfSale === "box"
                  ? "Coverage Rate (sq.ft / box)"
                  : unitOfSale === "litre" || unitOfSale === "can" || unitOfSale === "bucket" || unitOfSale === "bottle"
                  ? "Coverage Rate (sq.ft / litre / coat)"
                  : unitOfSale === "meter" || unitOfSale === "coil"
                  ? "Length (meters / coil or unit)"
                  : unitOfSale === "roll"
                  ? "Coverage Rate (sq.ft / roll)"
                  : unitOfSale === "kg"
                  ? "Coverage Rate (sq.ft / kg)"
                  : unitOfSale === "sqft"
                  ? "Direct Area Unit (1:1 sq.ft)"
                  : "Coverage / Yield per Unit"}
              </span>
              <span className="text-[10px] text-gray-400 font-normal">Packaging Specs</span>
            </label>
            <input
              type="number"
              step="any"
              min={0}
              value={coverageRate}
              onChange={(e) => setCoverageRate(e.target.value)}
              placeholder={
                unitOfSale === "box"
                  ? "e.g. 16 (sq.ft per box)"
                  : unitOfSale === "litre" || unitOfSale === "can" || unitOfSale === "bucket"
                  ? "e.g. 120 (sq.ft per litre)"
                  : unitOfSale === "meter" || unitOfSale === "coil"
                  ? "e.g. 90 (meters per coil)"
                  : unitOfSale === "roll"
                  ? "e.g. 57 (sq.ft per roll)"
                  : unitOfSale === "kg"
                  ? "e.g. 20 (sq.ft per kg)"
                  : "e.g. 20"
              }
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-[#F26522]"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              {unitOfSale === "box"
                ? "Sq.ft covered per box (e.g. 16 for standard 600x600 tiles)"
                : unitOfSale === "litre" || unitOfSale === "can" || unitOfSale === "bucket"
                ? "Sq.ft covered per litre per coat (e.g. 120 for emulsion)"
                : unitOfSale === "meter" || unitOfSale === "coil"
                ? "Meters in one coil/unit (e.g. 90m for wire coils)"
                : unitOfSale === "roll"
                ? "Sq.ft covered per roll (e.g. 57 for wallpaper)"
                : unitOfSale === "kg"
                ? "Sq.ft covered per kg (e.g. 20 for tile adhesive/putty)"
                : "Leave empty if not applicable"}
            </p>
          </div>

          {/* Pieces Per Box (Tiles Specific) */}
          {unitOfSale === "box" && (
            <div>
              <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex justify-between">
                <span>Pieces per Box</span>
                <span className="text-[10px] text-gray-400 font-normal">Optional</span>
              </label>
              <input
                type="number"
                step="1"
                min={1}
                value={piecesPerBox}
                onChange={(e) => setPiecesPerBox(e.target.value)}
                placeholder="Enter pieces per box"
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-[#F26522]"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Pieces per retail box (allows piece-count estimation)
              </p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex justify-between">
              <span>Wastage Buffer Margin (%)</span>
              <span className="text-[10px] text-gray-400 font-normal">Default: 10%</span>
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={50}
                value={wastagePercent}
                onChange={(e) => setWastagePercent(e.target.value)}
                placeholder="10"
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-[#F26522]"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                %
              </span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              Cutting/application buffer added automatically before rounding
            </p>
          </div>
        </div>
      </div>

      {/* ── Section 5: Badges & Tags ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-[#052a51]">5. Display Badges & Promotion</h3>

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isBestseller}
              onChange={(e) => setIsBestseller(e.target.checked)}
              className="w-4 h-4 accent-[#F26522] rounded cursor-pointer"
            />
            <span className="text-sm font-bold text-[#052a51]">Feature as "Bestseller"</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isNew}
              onChange={(e) => setIsNew(e.target.checked)}
              className="w-4 h-4 accent-[#052a51] rounded cursor-pointer"
            />
            <span className="text-sm font-bold text-[#052a51]">Mark as "New Arrival"</span>
          </label>
        </div>

        {/* Display Rating & Review Count Inputs (Admin Controlled) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Display Rating (out of 5.0, optional)
            </label>
            <input
              type="number"
              step="0.1"
              min="1.0"
              max="5.0"
              value={manualRating}
              onChange={(e) => setManualRating(e.target.value)}
              placeholder="Enter manual rating (leave blank to hide)"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
            <p className="text-[10px] text-gray-400 mt-1">Controls the star rating badge shown on storefront & cards.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Display Review Count (optional)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={manualReviewCount}
              onChange={(e) => setManualReviewCount(e.target.value)}
              placeholder="Enter manual review count (leave blank to hide)"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
            <p className="text-[10px] text-gray-400 mt-1">Controls the count displayed next to star rating badge.</p>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
            Search Tags (comma-separated)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
          />
        </div>
      </div>

      {/* ── Section 6: Tax, Compliance & Warranty ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <h3 className="text-base font-black text-[#052a51]">6. Tax, Compliance &amp; Warranty</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              HSN Code
            </label>
            <input
              type="text"
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g. 6907, 8481"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              GST Rate (%)
            </label>
            <select
              value={gstPercent}
              onChange={(e) => setGstPercent(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            >
              <option value="0">0% (Nil)</option>
              <option value="5">5% (Essential)</option>
              <option value="12">12% (Standard)</option>
              <option value="18">18% (Standard / Ceramic &amp; Construction)</option>
              <option value="28">28% (Luxury)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5">
              Warranty Details
            </label>
            <input
              type="text"
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              placeholder="e.g. 10 Years Manufacturer Warranty"
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>
        </div>
      </div>

      {/* ── Section 7: SEO & Google Discovery ── */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-[#052a51]">7. Search Engine Optimization (SEO)</h3>
          <span className="text-[10px] font-bold text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full">
            AI &amp; Google Discovery
          </span>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex justify-between">
              <span>Meta Title Tag</span>
              <span className="text-[10px] text-gray-400 font-normal">{metaTitle.length}/60 characters</span>
            </label>
            <input
              type="text"
              value={metaTitle}
              onChange={(e) => setMetaTitle(e.target.value)}
              placeholder={name ? `Buy ${name} Online | IntriHub` : "Enter SEO title"}
              maxLength={70}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#052a51] uppercase tracking-wider block mb-1.5 flex justify-between">
              <span>Meta Description</span>
              <span className="text-[10px] text-gray-400 font-normal">{metaDescription.length}/160 characters</span>
            </label>
            <textarea
              rows={2}
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              placeholder="Summary of product shown on search engine results..."
              maxLength={200}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 focus:outline-none focus:border-[#F26522]"
            />
          </div>

          {/* Live SERP Preview */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200/70 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Search Snippet Preview</span>
            <p className="text-sm font-semibold text-blue-700 truncate hover:underline cursor-pointer">
              {metaTitle || (name ? `${name} | IntriHub Direct` : "Product Name | IntriHub")}
            </p>
            <p className="text-[11px] text-emerald-800 font-mono truncate">
              https://intrihub.com/product/{slug || "item-slug"}
            </p>
            <p className="text-xs text-gray-600 line-clamp-2">
              {metaDescription || description?.slice(0, 150) || "Explore high quality construction materials and premium products on IntriHub."}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Update Button */}
      <div className="flex justify-end gap-3 pt-4">
        <Link
          href="/admin/products"
          className="px-5 py-3 text-xs font-bold text-gray-500 hover:text-[#052a51] rounded-xl hover:bg-gray-100 transition-colors"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#F26522] hover:bg-[#d95a1e] text-white text-xs font-bold rounded-xl shadow-md active:scale-95 transition-all cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
          <span>{saving ? "Saving Changes..." : "Save Changes"}</span>
        </button>
      </div>
    </form>
  );
}
