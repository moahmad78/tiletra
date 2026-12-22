"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { getProductById } from "@/lib/actions/products";
import { updateVendorProduct, getVendorProfile, getVendorProductPriceTiers, getVendorPricingMargin } from "@/lib/actions/vendor";
import PriceTierEditor, { type EditableTier } from "@/components/vendor/PriceTierEditor";
import { getCategories } from "@/lib/actions/categories";
import type { Category } from "@/lib/data/categories";
import type { Product } from "@/lib/data/products";
import { UNIT_OF_SALE_OPTIONS } from "@/lib/units";
import ImageUploadManager from "@/components/admin/ImageUploadManager";
import UnifiedVariantManager from "@/components/shared/UnifiedVariantManager";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  Layers,
  Info,
  Loader2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

export default function VendorEditProductPage() {
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;
  const { vendor } = useEffectiveVendor();
  // This vendor's commission %, used by the variant table for rate <-> customer price.
  const [vendorMarginPct, setVendorMarginPct] = useState<number>(10);
  useEffect(() => {
    if (!vendor?.id) return;
    getVendorPricingMargin(vendor.id, null, typeof productId === "string" ? productId : null)
      .then((pct) => {
        if (Number.isFinite(pct) && pct > 0) setVendorMarginPct(pct);
      })
      .catch(() => {});
  }, [vendor?.id]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form State
  const [name, setName] = useState("");
  const [categorySlug, setCategorySlug] = useState("floor-tiles");
  const [categoryName, setCategoryName] = useState("Floor Tiles");
  const [material, setMaterial] = useState("Vitrified");
  const [unitOfSale, setUnitOfSale] = useState("box");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>(["/placeholders/product.svg"]);

  // Dynamic Attributes
  const [attributes, setAttributes] = useState<{ key: string; value: string }[]>([]);
  const [coverageRate, setCoverageRate] = useState<string>("");
  const [piecesPerBox, setPiecesPerBox] = useState<string>("");
  const [wastagePercent, setWastagePercent] = useState<string>("10");
  const [vendorProfile, setVendorProfile] = useState<any | null>(null);

  // Advanced Specifications & Customization
  const [brand, setBrand] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [thickness, setThickness] = useState("");
  const [finish, setFinish] = useState("");
  const [warranty, setWarranty] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [gstPercent, setGstPercent] = useState("18");

  // Variants
  const [hasVariants, setHasVariants] = useState(false);
  // Quantity tiers: null until loaded, so a failed load never wipes saved tiers on save.
  const [priceTiers, setPriceTiers] = useState<EditableTier[] | null>(null);
  const [tierBaseRate, setTierBaseRate] = useState<number | null>(null);
  const [variants, setVariants] = useState<any[]>([
    {
      variantName: "Standard",
      size: "600x600mm",
      finish: "Glossy",
      color: "Standard",
      price: 1200,
      pricePerBox: 1200,
      pricePerSqft: 60,
      sqftPerBox: 20,
      stockBoxes: 50,
      active: true,
      isDefault: true,
    },
  ]);

  useEffect(() => {
    async function init() {
      try {
        setLoading(true);
        const [cats, prod] = await Promise.all([
          getCategories(),
          getProductById(productId),
        ]);
        setCategories(cats);

        if (vendor?.id) {
          getVendorProfile(vendor.id).then((v) => setVendorProfile(v));
        }
        getVendorProductPriceTiers(productId).then((r) => {
          if (r.success) {
            setPriceTiers(r.tiers);
            setTierBaseRate(r.vendorRate);
          }
        });

        if (prod) {
          setName(prod.name);
          setCategorySlug(prod.categorySlug || "floor-tiles");
          setCategoryName(prod.categoryName || "Floor Tiles");
          setMaterial(prod.material || "Vitrified");
          setUnitOfSale(prod.unitOfSale || "box");
          setDescription(prod.description || "");
          setImages(prod.images && prod.images.length > 0 ? prod.images : ["/placeholders/product.svg"]);
          setCoverageRate(prod.coverageRate ? String(prod.coverageRate) : "");
          setPiecesPerBox(prod.piecesPerBox ? String(prod.piecesPerBox) : "");
          setWastagePercent(prod.wastageFactor ? String(Math.round((prod.wastageFactor - 1) * 100)) : "10");

          // Load advanced specs
          setBrand(prod.brand || (prod.specs as any)?.brand || "");
          setModelNumber(prod.modelNumber || (prod.specs as any)?.modelNumber || "");
          setThickness(prod.thickness || (prod.specs as any)?.thickness || "");
          setFinish(prod.finish || (prod.specs as any)?.finish || "");
          setWarranty(prod.warranty || (prod.specs as any)?.warranty || "");
          setHsnCode(prod.hsnCode || (prod.specs as any)?.hsnCode || "");
          setGstPercent(prod.gstPercent ? String(prod.gstPercent) : (prod.gstRate ? String(prod.gstRate) : "18"));

          setHasVariants(Boolean(prod.hasVariants) || (prod.variants && prod.variants.length > 1));
          if (prod.variants && prod.variants.length > 0) {
            setVariants(
              prod.variants.map((v) => ({
                id: v.id,
                sku: v.sku || null,
                variantName: v.variantName || v.attributeValue || v.size || "Standard",
                size: v.size || "Standard",
                finish: v.finish || "Glossy",
                color: v.color || "Standard",
                colorHex: v.colorHex || null,
                swatchImage: v.swatchImage || null,
                image: v.image || null,
                images: Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []),
                unit: v.unit || null,
                attributeLabel: v.attributeLabel || null,
                attributeValue: v.attributeValue || null,
                attributes: (v as any).attributes || null,
                mrp: v.mrp ? Number(v.mrp) : null,
                weightKg: v.weightKg ? Number(v.weightKg) : 2.5,
                price: v.price !== null && v.price !== undefined ? Number(v.price) : Number(v.pricePerBox),
                pricePerBox: v.pricePerBox,
                pricePerSqft: v.pricePerSqft,
                sqftPerBox: v.sqftPerBox,
                stockBoxes: v.stockBoxes ?? 50,
                active: v.active !== false,
                lowStockAlert: v.lowStockAlert ?? 10,
                minOrderQuantity: v.minOrderQuantity ?? 1,
                maxOrderQuantity: v.maxOrderQuantity ?? null,
                isDefault: Boolean(v.isDefault),
                barcode: v.barcode || null,
              }))
            );
          }
          if (prod.attributes && prod.attributes.length > 0) {
            setAttributes(prod.attributes.map((a) => ({ key: a.key, value: a.value })));
          }
        } else {
          toast.error("Product not found");
          router.push("/vendor/products");
        }
      } catch (err) {
        console.error("Error loading product:", err);
      } finally {
        setLoading(false);
      }
    }

    if (productId) {
      init();
    }
  }, [productId, router]);

  const handleCategoryChange = (slug: string) => {
    setCategorySlug(slug);
    const found = categories.find((c) => c.slug === slug);
    if (found) setCategoryName(found.name);
  };

  const handleAddAttribute = () => {
    setAttributes((prev) => [...prev, { key: "", value: "" }]);
  };

  const handleRemoveAttribute = (idx: number) => {
    setAttributes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAttributeChange = (idx: number, field: "key" | "value", value: string) => {
    setAttributes((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.id) {
      toast.error("Please login as a vendor first");
      return;
    }

    if (!name.trim()) {
      toast.error("Product name is required");
      return;
    }

    // Validate Variants
    const activeVariants = variants.filter((v) => v.active !== false);
    if (activeVariants.length === 0) {
      toast.error("At least one active variant is required");
      return;
    }

    for (const v of activeVariants) {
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

    const validImages = images.filter((img) => img && img.trim().length > 0 && !img.includes("placeholder"));
    const primaryImg = validImages[0] || images[0] || null;

    const mappedVariants = variants.map((v, index) => {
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
        unit: v.unit || null,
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

    const cleanAttributes = attributes.filter((a) => a.key.trim() && a.value.trim());

    setSaving(true);
    const res = await updateVendorProduct(vendor.id, productId, {
      name: name.trim(),
      categorySlug,
      categoryName,
      material,
      unitOfSale,
      description: description.trim(),
      images: images.filter((img) => img.trim().length > 0),
      attributes: cleanAttributes,
      coverageRate: !isNaN(parseFloat(coverageRate)) && parseFloat(coverageRate) > 0 ? parseFloat(coverageRate) : null,
      piecesPerBox: !isNaN(parseInt(piecesPerBox, 10)) && parseInt(piecesPerBox, 10) > 0 ? parseInt(piecesPerBox, 10) : null,
      wastageFactor: (parseFloat(wastagePercent) || 10) / 100 + 1.0,
      hasVariants: hasVariants && mappedVariants.length > 0,
      variants: mappedVariants,
      brand: brand.trim() || null,
      modelNumber: modelNumber.trim() || null,
      thickness: thickness.trim() || null,
      finish: finish.trim() || null,
      warranty: warranty.trim() || null,
      hsnCode: hsnCode.trim() || null,
      gstPercent: gstPercent ? Number(gstPercent) : 18,
      ...(priceTiers !== null ? { priceTiers } : {}),
    });
    setSaving(false);

    if (res.success) {
      toast.success(
        (res as any).product?.approvalStatus === "pending"
          ? "Changes saved. They go live after IntriHub approves them."
          : "Changes saved and live on the store."
      );
      router.push("/vendor/products");
    } else {
      toast.error(res.error || "Failed to update product");
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-gray-400">
        <Loader2 className="animate-spin inline-block mb-3 text-emerald-600" size={32} />
        <p className="text-sm font-medium">Loading product details...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/vendor/products"
            className="p-2 rounded-xl bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
              Edit Product Listing
            </h1>
            <p className="text-xs text-gray-500">
              {vendorProfile?.autoPublishEnabled
                ? "Changes go live as soon as you save."
                : "Changes go live after IntriHub approves them."}
            </p>
          </div>
        </div>
      </div>

      {/* Auto-Publish or Approval Notice */}
      {vendorProfile?.autoPublishEnabled ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-950">
          <Zap size={18} className="text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">✓ Auto-Publish Active (Trusted Seller):</strong>
            <p className="mt-0.5 text-emerald-800">
              Saving changes will update this listing instantly on the storefront without waiting in the approval queue.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-blue-900">
          <Clock size={18} className="text-blue-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Quality & Catalog Review:</strong>
            <p className="mt-0.5 text-blue-800">
              Saving changes will resubmit this listing to the Super Admin queue for quick quality verification before going live.
            </p>
          </div>
        </div>
      )}

      {/* Jump to a section */}
      <nav aria-label="Sections" className="sticky top-[60px] z-20 -mx-1 px-1 py-2 bg-gray-50/95 backdrop-blur">
        <div className="flex gap-2 overflow-x-auto">
          {[
            { id: "sec-basic", label: "1. Basic Info" },
            { id: "sec-photos", label: "2. Photos" },
            { id: "sec-specs", label: "3. Specifications" },
            { id: "sec-price", label: "4. Variants & Price" },
            { id: "sec-tax", label: "5. Tax & Warranty" },
          ].map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(sec.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:border-[#F26522] hover:text-[#F26522] transition-colors"
            >
              {sec.label}
            </a>
          ))}
        </div>
      </nav>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div id="sec-basic" className="scroll-mt-32 bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
            1. Basic Information
          </h2>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Product Title *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter complete product title"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Category *
              </label>
              <select
                value={categorySlug}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              >
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Material / Composition *
              </label>
              <input
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="Enter material types"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Unit of Sale *
              </label>
              <select
                required
                value={unitOfSale}
                onChange={(e) => setUnitOfSale(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all cursor-pointer"
              >
                {UNIT_OF_SALE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Brand, Model, Thickness & Finish */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-3 border-t border-gray-100">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Brand / Manufacturer
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Kajaria, Astral"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Model Number / Code
              </label>
              <input
                type="text"
                value={modelNumber}
                onChange={(e) => setModelNumber(e.target.value)}
                placeholder="e.g. MOD-102"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Thickness
              </label>
              <input
                type="text"
                value={thickness}
                onChange={(e) => setThickness(e.target.value)}
                placeholder="e.g. 9 mm, 12 mm"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Surface Finish
              </label>
              <input
                type="text"
                value={finish}
                onChange={(e) => setFinish(e.target.value)}
                placeholder="e.g. Glossy, Matte"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
              Description & Specifications
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Describe key features, technical standards (IS/BIS), warranty, and installation guidance..."
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
            />
          </div>
        </div>

        {/* Product Images (Upload + URL Link) */}
        <div id="sec-photos" className="scroll-mt-32 bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                2. Product Photos & Media
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Upload image files or paste direct URLs (CDN/S3/Imgur). First image will be the primary storefront cover.
              </p>
            </div>
            <span className="text-xs font-bold text-gray-400 bg-gray-100 px-2.5 py-1 rounded-lg">
              {images.filter((img) => img !== "/placeholders/product.svg").length} photo(s)
            </span>
          </div>
          <ImageUploadManager images={images} onChange={setImages} vendorId={vendor?.id || null} />
        </div>

        {/* Flexible Custom Attributes */}
        <div id="sec-specs" className="scroll-mt-32 bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                3. Technical Specifications & Attributes
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Add item properties (e.g., Gauge, Current Rating, Voltage, Water Absorption, ISI Mark)
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddAttribute}
              className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 bg-emerald-50 px-3 py-1.5 rounded-xl cursor-pointer"
            >
              <Plus size={14} /> Add Property
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attributes.map((attr, idx) => (
              <div key={idx} className="flex items-center gap-2 bg-gray-50 p-2.5 rounded-2xl border border-gray-200/60">
                <input
                  type="text"
                  placeholder="Enter attribute name"
                  value={attr.key}
                  onChange={(e) => handleAttributeChange(idx, "key", e.target.value)}
                  className="w-1/2 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-800"
                />
                <input
                  type="text"
                  placeholder="Enter attribute value"
                  value={attr.value}
                  onChange={(e) => handleAttributeChange(idx, "value", e.target.value)}
                  className="w-1/2 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-800"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveAttribute(idx)}
                  className="p-2 text-gray-400 hover:text-rose-600 rounded-xl cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Variants & Pricing */}
        <div id="sec-price" className="scroll-mt-32 bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
            4. Variants &amp; Price
          </h2>
          <UnifiedVariantManager
            hasVariants={hasVariants}
            onHasVariantsChange={setHasVariants}
            variants={variants}
            onChange={setVariants}
            unitOfSale={unitOfSale}
            vendorId={vendor?.id}
            marginPct={vendorMarginPct}
          />

          {priceTiers !== null && (
            <PriceTierEditor
              tiers={priceTiers}
              onChange={setPriceTiers}
              baseVendorRate={tierBaseRate}
              unitLabel={unitOfSale || "unit"}
            />
          )}

          {/* Packaging Specifications Settings */}
          <div className={`grid grid-cols-1 ${unitOfSale === "box" ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-4 pt-4 border-t border-gray-100`}>
            <div>
              <label className="text-xs font-bold text-gray-800 uppercase tracking-wider block mb-1.5 flex justify-between">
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
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-emerald-600"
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
                <label className="text-xs font-bold text-gray-800 uppercase tracking-wider block mb-1.5 flex justify-between">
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
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  Pieces per retail box (allows piece-count estimation)
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-gray-800 uppercase tracking-wider block mb-1.5 flex justify-between">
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
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:bg-white focus:outline-none focus:border-emerald-600"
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

        {/* ── Tax, Compliance & Warranty ── */}
        <div id="sec-tax" className="scroll-mt-32 bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
            5. Tax, Compliance &amp; Warranty
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                HSN Code
              </label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="e.g. 6907, 8481"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                GST Rate (%)
              </label>
              <select
                value={gstPercent}
                onChange={(e) => setGstPercent(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all cursor-pointer"
              >
                <option value="0">0% (Nil)</option>
                <option value="5">5% (Essential)</option>
                <option value="12">12% (Standard)</option>
                <option value="18">18% (Standard / Construction &amp; Tiles)</option>
                <option value="28">28% (Luxury)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Warranty
              </label>
              <input
                type="text"
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                placeholder="e.g. 10 Years Warranty"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
              />
            </div>
          </div>
        </div>

        {/* Submit Buttons */}
        <div className="sticky bottom-0 z-20 flex items-center justify-end gap-3 px-4 py-3 bg-white/95 backdrop-blur border border-gray-200 rounded-2xl shadow-lg">
          <Link
            href="/vendor/products"
            className="px-6 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-8 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Updating Listing...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>{vendorProfile?.autoPublishEnabled ? "Save Changes" : "Save & Send for Approval"}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
