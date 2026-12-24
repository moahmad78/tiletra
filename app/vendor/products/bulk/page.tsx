"use client";

import { useState, useEffect, useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, Cable, Download, FileSpreadsheet, Layers, Paintbrush, Upload, Zap } from "lucide-react";
import { resolveColorHex } from "@/lib/catalog";
import { createProductsBulk } from "@/lib/actions/products";
import { getVendorPricingMargin, getVendorProfile } from "@/lib/actions/vendor";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { toast } from "sonner";
import { calcSellingPrice } from "@/lib/pricing";

// How each category is usually sold, used when a row has no Unit column.
const DEFAULT_UNIT_BY_CATEGORY: Record<string, string> = {
  "tiles-flooring": "box",
  "tiles-granite": "box",
  "plywood-laminates-surfaces": "sheet",
  plywood: "sheet",
  "paint-finishes": "bucket",
  paints: "bucket",
  "electricals-wires": "piece",
  electrical: "piece",
  "hardware-fasteners": "piece",
  "ceiling-drywall": "bag",
};

// ── Category-Specific Template Definitions ──
type CategoryTemplate = {
  id: string;
  name: string;
  icon: any;
  filename: string;
  description: string;
  csvContent: string;
};

const CATEGORY_TEMPLATES: CategoryTemplate[] = [
  {
    id: "all",
    name: "Master All-in-One Template",
    icon: Layers,
    filename: "intrihub_vendor_master_template.csv",
    description: "Universal sheet containing all categories and columns for mixed product batches.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Unit,Material,Dimensions_H_W_D,Thickness_mm,Volume_Litres,Wire_Gauge_sqmm,Grade,Finish,Specifications,Images,Description
tiles-flooring,"Kajaria Statuario Grand Gloss Vitrified Tile",Kajaria,"Italian White Marble Look High-Gloss Tile",3400,2650,200,Box,Vitrified Ceramic,800x800mm,9.5 mm,,,High Gloss,"Anti-Skid: Medium; Water Absorption: <0.05%",/images/products/prod-important-tile-glossy-2679-0.webp,"Premium high-gloss mirror finish vitrified tiles for luxury living rooms and showrooms."
electricals-wires,"Roma Classic 6 Module Modular Plate",Anchor Panasonic,"Sleek Polycarbonate Modular Grid Plate",320,240,150,Piece,Polycarbonate,200x85x15 mm,,,,Gloss,"Type: Modular Switch Plate; Warranty: 5 Years",/images/products/prod-schneider-opale-16a-switch-0.jpg,"Premium flame retardant polycarbonate modular switch plate with sleek gloss finish."
electricals-wires,"Havells LifeLine Plus 1.5 sq mm Wire",Havells,"100% Electrolytic Copper High Safety House Wire",2850,2250,80,Coil,Pure Copper,90m Coil,,1.5 sq mm,,FR PVC,"Conductor: Pure Copper; Voltage: 1100V",/images/products/prod-havells-lifeline-plus-2-5-wire-90m-0.jpg,"High safety 90-meter house wiring copper cable engineered with oxygen-free copper."
paint-finishes,"Asian Paints Royale Luxury Interior Matt",Asian Paints,"Ultra-sheen Teflon Anti-fungal Wall Paint",4800,3950,60,Bucket,Emulsion Paint,4 Litres,,4 Litres,,Matt,"Dry Time: 30 Mins; Coats Required: 2",/images/categories/cat-paint-finishes.jpg,"Luxury interior emulsion paint with Teflon surface protector for high washability."
plywood-laminates-surfaces,"CenturyPly Club Prime BWP Marine Plywood",CenturyPly,"Boiling Water Proof Marine Grade Plywood",4200,3450,100,Sheet,Gurjan Hardwood,8x4 ft,19 mm,,BWP Marine Grade (IS 710),Smooth,"Warranty: 25 Years; Termite Proof: Yes",/images/products/prod-centuryply-club-prime-bwp-19mm-0.webp,"Heavy-duty boiling water proof plywood sheet with high density Gurjan hardwood core."`,
  },
  {
    id: "tiles-granite",
    name: "Tiles & Granite",
    icon: Boxes,
    filename: "intrihub_tiles_and_granite_template.csv",
    description: "Tailored for Floor Tiles, Wall Tiles, Bathroom/Kitchen Tiles & Natural Granite slabs.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Unit,Size,Thickness_mm,Finish,Material,Look,Sqft_Per_Box,Pieces_Per_Box,Specifications,Images,Description
tiles-flooring,"Kajaria Statuario Grand Gloss Vitrified Tile",Kajaria,"Italian White Marble Look High-Gloss Vitrified Tile",3400,2650,200,Box,800x800mm,9.5 mm,High Gloss,Vitrified Ceramic,Italian Marble,15.5,3,"Water Absorption: <0.05%; Anti-Skid: Medium",/images/products/prod-important-tile-glossy-2679-0.webp,"Premium high-gloss mirror finish vitrified tiles for luxury living rooms and showrooms."
tiles-flooring,"Black Galaxy Premium Polished Granite Slab",South Granites,"Mirror Finish Golden Flakes Natural Granite",180,145,500,Sqft,10x4 ft Slab,18 mm,Polished Mirror,Natural Granite,Granite Galaxy,1,1,"Density: High; Application: Kitchen Countertops",/images/products/prod-black-galaxy-mirror-polished-granite-0.webp,"Durable mirror polished black granite with sparkling golden mica flakes for countertops."`,
  },
  {
    id: "electrical",
    name: "Electrical (Switchboards & Panels)",
    icon: Zap,
    filename: "intrihub_electrical_switchboards_template.csv",
    description: "Tailored for Modular Plates, Switches, Sockets, Distribution Boards & MCBs.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Unit,Material,Dimensions_H_W_D,Specifications,Images,Description
electricals-wires,"Roma Classic 6 Module Modular Grid Plate",Anchor Panasonic,"Sleek Polycarbonate Modular Grid Plate",320,240,150,Piece,Polycarbonate,200x85x15 mm,"Type: Modular Switch Plate; Warranty: 5 Years",/images/products/prod-schneider-opale-16a-switch-0.jpg,"Premium flame retardant polycarbonate modular switch plate with sleek gloss finish."
electricals-wires,"Schneider Electric 16A 1-Way Power Switch",Schneider Electric,"Heavy Duty 16A Modular Power Switch with Indicator",190,145,300,Piece,Polycarbonate & Brass,45x45x40 mm,"Current Rating: 16A; Voltage: 240V; Warranty: 10 Years",/images/products/prod-schneider-opale-16a-switch-0.jpg,"Heavy load 16A modular switch suitable for ACs, Geysers, and heavy appliances."`,
  },
  {
    id: "electrical-wires",
    name: "Electrical (Wires & Cables)",
    icon: Cable,
    filename: "intrihub_electrical_wires_cables_template.csv",
    description: "Tailored for Single Core FR PVC Wires, Submersible Cables & Armoured Wires.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Unit,Wire_Gauge_sqmm,Coil_Length_m,Voltage_Rating,Flame_Retardant,Specifications,Images,Description
electricals-wires,"Havells LifeLine Plus 1.5 sq mm House Wire",Havells,"100% Electrolytic Copper High Safety House Wire",2850,2250,80,Coil,1.5 sq mm,90 m,1100V,Yes - Grade FR-LSH,"Conductor: Pure Copper; Insulation: Flame Retardant PVC",/images/products/prod-havells-lifeline-plus-2-5-wire-90m-0.jpg,"High safety 90-meter house wiring copper cable engineered with oxygen-free copper."
electricals-wires,"Polycab Optima Plus 2.5 sq mm FR PVC Cable",Polycab,"High Current Capacity FR PVC Insulated Cable",4200,3390,60,Coil,2.5 sq mm,90 m,1100V,Yes - Grade FR,"Conductor: Annealed Bare Copper; Oxygen Index: >29%",/images/products/prod-havells-lifeline-plus-2-5-wire-90m-0.jpg,"Heavy-duty 2.5 sq mm cable for high amperage power circuits and power plugs."`,
  },
  {
    id: "paints",
    name: "Paints & Emulsions",
    icon: Paintbrush,
    filename: "intrihub_paints_emulsions_template.csv",
    description: "Tailored for Luxury Interior Emulsions, Exterior Weatherproof Paints & Primers.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Volume_Litres,Sheen_Finish,Usage_Area,Coverage_Sqft,Specifications,Images,Description
paint-finishes,"Asian Paints Royale Luxury Interior Matt Emulsion",Asian Paints,"Ultra-sheen Teflon Anti-fungal Washable Wall Paint",4800,3950,60,4 Litres,Soft Sheen Matt,Interior Walls,280 sq.ft,"Dry Time: 30 Mins; Coats Required: 2",/images/categories/cat-paint-finishes.jpg,"Luxury interior emulsion paint with Teflon surface protector for high washability."
paint-finishes,"Berger WeatherCoat Long Life 10 Exterior Paint",Berger Paints,"Heavy Rain & UV Resistant Exterior Acrylic Emulsion",6200,5150,40,10 Litres,Rich Sheen,Exterior Walls,650 sq.ft,"Warranty: 10 Years; Anti-Algal: Yes",/images/categories/cat-paint-finishes.jpg,"All-weather protective exterior acrylic emulsion with silicone additives for anti-fading."`,
  },
  {
    id: "plywood",
    name: "Plywood & Laminates",
    icon: FileSpreadsheet,
    filename: "intrihub_plywood_laminates_template.csv",
    description: "Tailored for BWP Marine Grade, Commercial MR Grade, Blockboards & Flush Doors.",
    csvContent: `Category,Product_Name,Brand_Name,Caption_Tagline,MRP_Price,Your_Rate,Stock_Qty,Dimensions_L_W,Thickness_mm,Grade,Wood_Core,Specifications,Images,Description
plywood-laminates-surfaces,"CenturyPly Club Prime BWP Marine Grade Plywood",CenturyPly,"Boiling Water Proof Marine Grade Plywood Sheet",4200,3450,100,8x4 ft,19 mm,BWP Marine Grade (IS 710),Gurjan Core Hardwood,"Warranty: 25 Years; Borer & Termite Proof: Yes",/images/products/prod-centuryply-club-prime-bwp-19mm-0.webp,"Heavy-duty boiling water proof plywood sheet with high density Gurjan hardwood core."
plywood-laminates-surfaces,"Greenply Commercial Moisture Resistant (MR) Plywood",Greenply,"High Strength Interior MR Grade Plywood",2600,2150,120,8x4 ft,12 mm,MR Grade (IS 303),Hardwood Eucalyptus,"Formaldehyde Emission: E1 Standard; Warranty: 10 Years",/images/products/prod-centuryply-club-prime-bwp-19mm-0.webp,"Precision calibrated interior plywood for wardrobes, cabinets, and modular woodwork."`,
  },
];

function sanitizeImageUrl(url: any): string {
  if (!url || typeof url !== "string") return "/images/placeholder-product.svg";
  const trimmed = url.trim();
  if (!trimmed) return "/images/placeholder-product.svg";

  if (trimmed.startsWith("data:image/")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return "/placeholders/product.svg";
    }
  }

  if (trimmed.startsWith("uploads/")) return `/${trimmed}`;
  if (trimmed.startsWith("api/")) return `/${trimmed}`;

  return "/placeholders/product.svg";
}

function parseCSVLine(text: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCSVText(csvString: string) {
  const lines = csvString
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return { headers: [], rows: [], error: "CSV must contain a header line and at least 1 product row." };
  }

  const rawHeaders = parseCSVLine(lines[0]);
  const headers = rawHeaders.map((h) => h.toLowerCase().replace(/[\s_-]+/g, ""));

  const rows: any[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const rowObj: any = { _rawRowNumber: i + 1, _rawValues: values };

    headers.forEach((h, idx) => {
      rowObj[h] = values[idx] !== undefined ? values[idx] : "";
    });
    rows.push(rowObj);
  }

  return { headers, rawHeaders, rows, error: null };
}

function formatPrice(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

/** The sheets gain a Colour column, so one item can be sold in several colours. */
const withColour = (csv: string) =>
  csv.split("\n").map((line, i) => line + (i === 0 ? ",Colour" : ",")).join("\n");

/** Rows with the same category, brand and name are one item with several options. */
function groupRows(list: any[]): Array<{ first: any; rows: any[] }> {
  const map = new Map<string, any[]>();
  for (const p of list) {
    const key = [p.categorySlug, p.brand, p.name].join("|").toLowerCase();
    map.set(key, [...(map.get(key) || []), p]);
  }
  return [...map.values()].map((rows) => ({ first: rows[0], rows }));
}

/** What tells this row apart from the item's other rows. */
function optionOf(row: any, rows: any[]): Record<string, string> {
  if (rows.length < 2) return {};
  const out: Record<string, string> = {};
  for (const [label, key] of [["Size", "size"], ["Thickness", "thickness"], ["Colour", "colour"], ["Finish", "finish"]] as const) {
    if (new Set(rows.map((r) => r[key] || "")).size > 1) out[label] = row[key] || "Standard";
  }
  return out;
}

export default function VendorBulkProductImportPage() {
  const router = useRouter();
  const fileInputId = useId();
  const { vendor, loading: vendorLoading } = useEffectiveVendor();
  // The logged-in vendor object is cached in the browser; ask the server whether auto-publish is on now.
  const [liveAutoPublish, setLiveAutoPublish] = useState<boolean | null>(null);
  useEffect(() => {
    if (!vendor?.id) return;
    getVendorProfile(vendor.id)
      .then((p: any) => setLiveAutoPublish(p ? Boolean(p.autoPublishEnabled) : null))
      .catch(() => setLiveAutoPublish(null));
  }, [vendor?.id]);
  const autoPublishOn = liveAutoPublish ?? Boolean(vendor?.autoPublishEnabled);

  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState<string>("all");
  const [csvText, setCsvText] = useState<string>("");
  const [parsedProducts, setParsedProducts] = useState<any[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<number>(0);
  const [showManualEditor, setShowManualEditor] = useState<boolean>(false);

  const [margin, setMargin] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (vendor?.id) getVendorPricingMargin(vendor.id).then(setMargin).catch(() => {});
  }, [vendor?.id]);
  const customerPrice = (rate: number) => calcSellingPrice(rate, margin);

  const handleDownloadTemplate = (templateId: string) => {
    const tmpl = CATEGORY_TEMPLATES.find((t) => t.id === templateId) || CATEGORY_TEMPLATES[0];
    const blob = new Blob(["\uFEFF" + withColour(tmpl.csvContent)], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = tmpl.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be chosen again after a correction
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Save your sheet as CSV first, then choose it here.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setCsvText(content);
        validateAndTransformCSV(content);
      }
    };
    reader.readAsText(file);
  };

  function validateAndTransformCSV(rawContent: string) {
    const parsed = parseCSVText(rawContent);
    const errors: string[] = [];

    if (parsed.error) {
      setValidationErrors([parsed.error]);
      setParsedProducts([]);
      return;
    }

    const products: any[] = [];

    parsed.rows.forEach((row, i) => {
      const rowNum = row._rawRowNumber;
      const name = row.productname || row.product_name || row.name || row.title;
      if (!name || !name.trim()) {
        errors.push(`Row ${rowNum}: Product Name is required.`);
        return;
      }

      const category = (row.category || row.categoryname || row.category_name || "").trim();
      const categorySlug = category.toLowerCase().replace(/[\s_]+/g, "-");
      const brand = row.brandname || row.brand_name || row.brand || "";
      // Your_Rate is what the vendor gets paid; the customer price adds IntriHub's margin on the server.
      // Older sheets used a Selling_Price column for the same number.
      const vendorRate = parseFloat(row.yourrate || row.vendorrate || row.rate || row.sellingprice || row.selling_price || row.price || "0");
      const mrpPrice = parseFloat(row.mrpprice || row.mrp_price || row.mrp || "0");
      const stockQty = parseInt(row.stockqty || row.stock_qty || row.stock || "", 10);
      const unit = (row.unit || DEFAULT_UNIT_BY_CATEGORY[categorySlug] || "piece").toLowerCase();
      const sqftPerBox = parseFloat(row.sqftperbox || row.coveragesqft || "") || undefined;
      const piecesPerBox = parseInt(row.piecesperbox || "", 10) || undefined;

      if (!category) {
        errors.push(`Row ${rowNum} (${name}): Category is required.`);
      }
      if (!brand.trim()) {
        errors.push(`Row ${rowNum} (${name}): Brand Name is required.`);
      }
      if (isNaN(vendorRate) || vendorRate <= 0) {
        errors.push(`Row ${rowNum} (${name}): Your Rate must be a positive number.`);
      }
      if (isNaN(mrpPrice) || mrpPrice <= 0) {
        errors.push(`Row ${rowNum} (${name}): MRP is required.`);
      } else if (vendorRate > 0 && customerPrice(vendorRate) > mrpPrice) {
        errors.push(`Row ${rowNum} (${name}): Customer price ${formatPrice(customerPrice(vendorRate))} would be above MRP ${formatPrice(mrpPrice)}.`);
      }
      if (isNaN(stockQty) || stockQty < 0) {
        errors.push(`Row ${rowNum} (${name}): Stock Qty is required.`);
      }

      const imgField = row.images || row.image || row.imageurls || "";
      const rawImageUrls = imgField
        ? imgField.split(";").map((u: string) => sanitizeImageUrl(u.trim()))
        : [];
      const images = rawImageUrls.length > 0 ? rawImageUrls : ["/placeholders/product.svg"];

      const specsStr = row.specifications || row.specs || "";
      const specsObj: Record<string, string> = {};
      if (specsStr) {
        specsStr.split(";").forEach((pair: string) => {
          const [k, v] = pair.split(":");
          if (k && v) specsObj[k.trim()] = v.trim();
        });
      }

      if (row.thicknessmm || row.thickness_mm) specsObj["Thickness"] = row.thicknessmm || row.thickness_mm;
      if (row.volumelitres || row.volume_litres) specsObj["Volume"] = row.volumelitres || row.volume_litres;
      if (row.wiregaugesqmm || row.wire_gauge_sqmm) specsObj["Gauge"] = row.wiregaugesqmm || row.wire_gauge_sqmm;
      if (row.grade) specsObj["Grade"] = row.grade;
      if (row.look) specsObj["Look"] = row.look;
      if (row.coillengthm) specsObj["Length"] = row.coillengthm;
      if (row.voltagerating) specsObj["Voltage"] = row.voltagerating;
      if (row.woodcore) specsObj["Core"] = row.woodcore;
      if (row.usagearea) specsObj["Use"] = row.usagearea;

      products.push({
        _rowNum: rowNum,
        name: name.trim(),
        categorySlug,
        categoryName: category.replace(/[-_]+/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
        brand: brand.trim(),
        caption: row.captiontagline || row.caption_tagline || "",
        vendorRate,
        price: customerPrice(vendorRate),
        pricePerBox: customerPrice(vendorRate),
        pricePerSqft: customerPrice(vendorRate),
        sqftPerBox,
        piecesPerBox,
        mrp: mrpPrice,
        stock: stockQty,
        stockBoxes: stockQty,
        unitOfSale: unit,
        material: row.material || "Standard",
        finish: row.finish || row.sheenfinish || "Standard",
        size: row.size || row.dimensionshwd || row.dimensionslw || row.volumelitres || row.wiregaugesqmm || "Standard",
        colour: (row.colour || row.color || "").trim(),
        thickness: row.thicknessmm || undefined,
        description: row.description || `High quality ${name.trim()} supplied by certified vendor.`,
        images,
        specs: specsObj,
      });
    });

    for (const { first, rows } of groupRows(products)) {
      const names = rows.map((r) => JSON.stringify(optionOf(r, rows)));
      if (rows.length > 1 && new Set(names).size < names.length) errors.push(`${first.name}: two rows are the same option. Give each row its own size, thickness or colour.`);
    }

    setValidationErrors(errors);
    setParsedProducts(products);
  }

  const handleExecuteImport = async () => {
    if (!vendor?.id) {
      toast.error("Vendor session not found. Please log in again.");
      return;
    }

    if (parsedProducts.length === 0) {
      toast.error("No valid products to import. Please check CSV format.");
      return;
    }

    if (validationErrors.length > 0) {
      toast.error("Please resolve validation errors before importing.");
      return;
    }

    setIsImporting(true);
    setImportProgress(10);

    try {

      const inputs = groupRows(parsedProducts).map(({ first: p, rows }) => ({
        name: p.name,
        categorySlug: p.categorySlug,
        categoryName: p.categoryName,
        brand: p.brand,
        pricePerSqft: p.pricePerSqft,
        pricePerBox: p.pricePerBox,
        mrp: p.mrp,
        unitOfSale: p.unitOfSale,
        description: p.description,
        images: Array.from(new Set(rows.flatMap((r) => r.images as string[]))).filter((x, _i, all) => all.length === 1 || !x.includes("placeholder")),
        hasVariants: rows.length > 1,
        stockBoxes: p.stockBoxes,
        material: p.material,
        finish: p.finish,
        size: p.size,
        thickness: p.thickness,
        vendorId: vendor.id,
        status: "active" as const,
        vendorRate: p.vendorRate,
        specs: p.specs,
        variants: rows.map((r, i) => {
          const attributes = optionOf(r, rows);
          const name = Object.values(attributes).join(" / ");
          return {
            variantName: name || undefined,
            size: Object.entries(attributes).filter(([k]) => k !== "Colour").map(([, x]) => x).join(" / ") || r.size || "Standard",
            finish: r.finish || "Standard",
            color: r.colour || "Standard",
            colorHex: r.colour ? resolveColorHex(r.colour) : null,
            image: r.images[0]?.includes("placeholder") ? null : r.images[0],
            attributes: rows.length > 1 ? attributes : null,
            pricePerBox: r.pricePerBox,
            pricePerSqft: r.pricePerSqft,
            vendorRate: r.vendorRate,
            sqftPerBox: r.sqftPerBox || 1,
            piecesPerBox: r.piecesPerBox,
            stockBoxes: r.stockBoxes,
            mrp: r.mrp,
            isDefault: i === 0,
          };
        }),
      }));

      setImportProgress(40);
      const res = await createProductsBulk(inputs);
      setImportProgress(90);

      if (res.success) {
        toast.success(
          autoPublishOn
            ? `Imported ${res.count || inputs.length} products. They are live now.`
            : `Imported ${res.count || inputs.length} products. They go live once IntriHub approves them.`
        );
        setTimeout(() => {
          router.push("/vendor/products");
        }, 1200);
      } else {
        toast.error(res.error || "Failed to import products");
      }
    } catch (e: any) {
      toast.error(e?.message || "Something went wrong during bulk import.");
    } finally {
      setIsImporting(false);
      setImportProgress(100);
    }
  };

  const groups = groupRows(parsedProducts);
  return (
    <div className="v-gap">
      <div className="v-top"><h1>Upload a sheet</h1><Link href="/vendor/products" className="v-btn">Back to items</Link></div>
      <section className="v-card v-pad">
        <h2>Download the sheet</h2>
        <p className="text-[#5b6b82] mb-4">Choose what you sell, fill the sheet and save it as CSV. Delete the example rows. For more sizes or colours of one item, repeat its name in a new row.</p>
        <div className="v-row justify-between">
          <div className="v-chips">
            {CATEGORY_TEMPLATES.map((t) => <button key={t.id} type="button" aria-pressed={selectedTemplateCategory === t.id} onClick={() => setSelectedTemplateCategory(t.id)}>{t.id === "all" ? "Everything" : t.name}</button>)}
          </div>
          <button type="button" className="v-btn" onClick={() => handleDownloadTemplate(selectedTemplateCategory)}><Download size={17} /> Download</button>
        </div>
      </section>
      <section className="v-card">
        <div className="v-pad v-row justify-between">
          <h2>Upload your sheet</h2>
          <div className="v-row">
            <button type="button" className="v-link" onClick={() => setShowManualEditor(!showManualEditor)}>{showManualEditor ? "Hide the text" : "Paste as text"}</button>
            <label htmlFor={fileInputId} className="v-btn"><Upload size={17} /> Choose file</label>
            <input id={fileInputId} type="file" accept=".csv" className="sr-only" onChange={handleFileUpload} />
          </div>
        </div>
        {showManualEditor && (
          <div className="px-[22px] pb-5"><label className="v-field">Sheet as text<textarea className="!h-[180px] py-3" value={csvText} onChange={(e) => { setCsvText(e.target.value); validateAndTransformCSV(e.target.value); }} /></label></div>
        )}
        {validationErrors.length > 0 && csvText.trim() && (
          <div className="mx-[22px] mb-5 p-4 rounded-[14px] bg-[#fdeeee] text-[#b91c1c]" role="alert">
            {validationErrors.slice(0, 6).map((x) => <p key={x}>{x}</p>)}
            {validationErrors.length > 6 && <p>{validationErrors.length - 6} more to correct</p>}
          </div>
        )}
        {groups.map(({ first: p, rows }) => (
          <div key={p._rowNum} className="border-t border-[#e3e9f2] pb-1">
            <div className="v-item !border-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="v-pic" src={p.images[0] || "/placeholders/product.svg"} alt="" />
              <div className="v-name"><b>{p.name}</b><span>{p.categoryName}, {p.brand}{rows.length > 1 ? `, ${rows.length} options` : ""}</span></div>
              {rows.length === 1 && <div className="v-price">{formatPrice(p.price)}<small>your rate {formatPrice(p.vendorRate)}</small></div>}
              {rows.length === 1 && <span className="v-pill">{p.stock} in stock</span>}
            </div>
            {rows.length > 1 && rows.map((r) => (
              <div key={r._rowNum} className="v-sub"><span>{Object.values(optionOf(r, rows)).join(" / ")}</span><b className="font-semibold">{formatPrice(r.price)}</b><span className="v-pill">{r.stock} in stock</span></div>
            ))}
          </div>
        ))}
        {parsedProducts.length > 0 && (
          <div className="v-pad border-t border-[#e3e9f2] v-row justify-between">
            <span className="text-[#5b6b82]">{autoPublishOn ? "They go on sale at once." : "They go on sale after IntriHub checks them."}</span>
            <button type="button" className="v-btn main" disabled={isImporting || validationErrors.length > 0} onClick={handleExecuteImport}>{isImporting ? `Adding ${importProgress}%` : `Add ${groups.length} ${groups.length === 1 ? "item" : "items"}`}</button>
          </div>
        )}
      </section>
    </div>
  );
}
