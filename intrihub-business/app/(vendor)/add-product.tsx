import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
} from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import VendorPricingFields from "../../src/components/VendorPricingFields";
import { validateVendorPricing, normalizeMarginPct, DEFAULT_MARGIN_PCT } from "../../src/utils/pricing";
import {
  ArrowLeft,
  Camera,
  Upload,
  Layers,
  IndianRupee,
  CheckCircle2,
  X,
  Plus,
  Trash2,
  Boxes,
  ChevronDown,
  Scale,
  Ruler,
  Palette,
  Search,
  Check,
  Zap,
  Tag,
  BadgePercent,
  ShieldCheck,
  Video,
  TrendingUp,
  FileText,
  Truck,
  Shield,
  Star,
  Info,
} from "lucide-react-native";
import {
  createVendorProduct,
  fetchVendorCategories,
  fetchVendorDashboard,
  fetchVendorProfile,
} from "../../src/api/vendor";
import { uploadBusinessImage } from "../../src/api/auth";
import {
  CATALOG_COLOURS,
  CATALOG_UNITS,
  CATALOG_DIMENSIONS,
  CATALOG_FINISHES,
  CATALOG_MATERIALS,
  CATALOG_THICKNESSES,
  DIMENSION_UNITS,
  resolveColorHex,
} from "../../src/constants/catalog";
import ColorPalettePickerModal from "../../src/components/ColorPalettePickerModal";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { useTranslation } from "../../src/store/i18nStore";

interface VariantFormItem {
  color: string;
  colorHex?: string;
  size: string;
  thickness?: string;
  finish: string;
  pricePerBox: string;
  pricePerSqft: string;
  stockBoxes: string;
  image?: string;
}

export default function AddProductScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [categorySlug, setCategorySlug] = useState("floor-tiles");
  const [categoryName, setCategoryName] = useState("Floor Tiles");
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [unitOfSale, setUnitOfSale] = useState("box");
  const [pricePerSqft, setPricePerSqft] = useState("45");
  const [pricePerBox, setPricePerBox] = useState("");
  const [mrp, setMrp] = useState("");
  const [stockBoxes, setStockBoxes] = useState("");
  const [weightKg, setWeightKg] = useState("2.5");
  const [isBulky, setIsBulky] = useState(false);
  const [description, setDescription] = useState("");
  const [size, setSize] = useState("600x600 mm (2x2 ft)");
  const [thickness, setThickness] = useState("9 mm");
  const [selectedColors, setSelectedColors] = useState<string[]>(["Alaska White"]);
  const [colorImages, setColorImages] = useState<Record<string, string>>({});
  const [finish, setFinish] = useState("Glossy");
  const [material, setMaterial] = useState("Glazed Vitrified (GVT)");
  const [usage, setUsage] = useState("Floor & Wall");
  const [look, setLook] = useState("Modern / Solid");
  const [images, setImages] = useState<string[]>([]);
  const [primaryImageUrlInput, setPrimaryImageUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);

  // CPO Catalog Parity Fields
  const [brand, setBrand] = useState("Generic / Unbranded");
  const [gstRate, setGstRate] = useState("18");
  const [hsnCode, setHsnCode] = useState("6907");
  const [piecesPerBox, setPiecesPerBox] = useState("4");
  const [sqftPerBox, setSqftPerBox] = useState("16");
  const [lowStockAlert, setLowStockAlert] = useState("10");
  const [warrantyDuration, setWarrantyDuration] = useState("1 Year");
  const [returnPolicyDays, setReturnPolicyDays] = useState("7");
  const [videoUrl, setVideoUrl] = useState("");

  // ── Extended CPO Parity Fields ──
  const [buyRate, setBuyRate] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [condition, setCondition] = useState<string>("New");
  const [countryOfOrigin, setCountryOfOrigin] = useState("India");
  const [dispatchLeadTime, setDispatchLeadTime] = useState("24 Hours");
  const [warrantyType, setWarrantyType] = useState("Manufacturer Warranty");
  const [isFragile, setIsFragile] = useState(false);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isTrending, setIsTrending] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(false);
  const [minOrderQuantity, setMinOrderQuantity] = useState("1");
  const [maxOrderQuantity, setMaxOrderQuantity] = useState("");
  // Start empty: highlights are claims about this product, so the vendor writes them.
  const [highlights, setHighlights] = useState<string[]>([]);
  const [newHighlight, setNewHighlight] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [activeStep, setActiveStep] = useState<number>(1);
  const scrollRef = useRef<ScrollView>(null);

  // Multi-Variants State
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantFormItem[]>([
    {
      color: "Alaska White",
      colorHex: resolveColorHex("Alaska White"),
      size: "600x600 mm (2x2 ft)",
      thickness: "9 mm",
      finish: "Glossy",
      pricePerBox: "",
      pricePerSqft: "",
      stockBoxes: "",
    },
  ]);

  // Dropdown Picker Modal State
  const [dropdownType, setDropdownType] = useState<
    "category" | "unit" | "size" | "thickness" | "finish" | "material" | "usage" | "look" | "variant_size" | "variant_thickness" | "variant_finish" | null
  >(null);
  const [dropdownVariantIdx, setDropdownVariantIdx] = useState<number | null>(null);
  const [dimensionUnitFilter, setDimensionUnitFilter] = useState<"all" | "feet" | "inch" | "mm" | "cm">("all");
  const [customOptionInput, setCustomOptionInput] = useState("");
  const [dropdownSearch, setDropdownSearch] = useState("");

  // Rich Color Palette Picker Modal State (Solid, Gradient, Spectrum)
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [colorPickerVariantIdx, setColorPickerVariantIdx] = useState<number | null>(null);
  const [isPrimaryColorPicker, setIsPrimaryColorPicker] = useState(false);

  // Custom Local Master Options
  const [customUnits, setCustomUnits] = useState<string[]>([]);
  const [customSizes, setCustomSizes] = useState<string[]>([]);
  const [customThicknesses, setCustomThicknesses] = useState<string[]>([]);
  const [customFinishes, setCustomFinishes] = useState<string[]>([]);
  const [customMaterials, setCustomMaterials] = useState<string[]>([]);
  const [customUsages, setCustomUsages] = useState<string[]>([]);
  const [customLooks, setCustomLooks] = useState<string[]>([]);

  // Inline "+ Custom" input state for chip selectors (Condition, GST, Dispatch SLA, Warranty, Return)
  const [customChipField, setCustomChipField] = useState<
    "condition" | "gst" | "dispatch" | "warranty" | "warrantyType" | "returnDays" | null
  >(null);
  const [customChipText, setCustomChipText] = useState("");

  const { data: dashboardData } = useQuery({
    queryKey: ["vendor-dashboard"],
    queryFn: () => fetchVendorDashboard(),
  });
  const isAutoPublish = Boolean(dashboardData?.vendor?.autoPublishEnabled);

  // Admin-set commission for this vendor (0 = category default); turns rate into customer price.
  const { data: profileData } = useQuery({
    queryKey: ["vendor-profile"],
    queryFn: () => fetchVendorProfile(),
  });
  const vendorCommission = Number(profileData?.vendor?.commissionRate);
  const vendorMarginPct =
    Number.isFinite(vendorCommission) && vendorCommission > 0
      ? normalizeMarginPct(vendorCommission)
      : DEFAULT_MARGIN_PCT;

  const { data: categoriesData } = useQuery({
    queryKey: ["vendor-categories"],
    queryFn: () => fetchVendorCategories(),
  });

  const categories = categoriesData?.categories || [
    { id: "1", name: "Floor Tiles", slug: "floor-tiles" },
    { id: "2", name: "Wall Tiles", slug: "wall-tiles" },
    { id: "3", name: "Granite & Marble", slug: "granite-marble" },
    { id: "4", name: "Plumbing & Sanitary", slug: "plumbing-sanitary" },
    { id: "5", name: "Hardware & Tools", slug: "hardware-tools" },
  ];

  const allUnits = Array.from(new Set([...CATALOG_UNITS, ...customUnits]));
  const allSizes = Array.from(new Set([...CATALOG_DIMENSIONS, ...customSizes]));
  const allThicknesses = Array.from(new Set([...CATALOG_THICKNESSES, ...customThicknesses]));
  const allFinishes = Array.from(new Set([...CATALOG_FINISHES, ...customFinishes]));
  const allMaterials = Array.from(new Set([...CATALOG_MATERIALS, ...customMaterials]));
  const allUsages = Array.from(
    new Set([
      "Floor & Wall",
      "Indoor",
      "Outdoor",
      "Bathroom",
      "Kitchen",
      "Commercial",
      "Industrial",
      "Roofing",
      "Electrical",
      "Plumbing",
      ...customUsages,
    ])
  );
  const allLooks = Array.from(
    new Set([
      "Modern / Solid",
      "Marble",
      "Wood",
      "Stone",
      "Terrazzo",
      "Rustic",
      "Metallic",
      "Matte Textured",
      "3D",
      "Classic",
      ...customLooks,
    ])
  );

  const createMutation = useMutation({
    mutationFn: createVendorProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vendor-products"] });
      queryClient.invalidateQueries({ queryKey: ["vendor-dashboard"] });
      Alert.alert(
        isAutoPublish ? "Product Published 🎉" : "Submitted for Approval ⏳",
        isAutoPublish
          ? "Your product is now published and directly live on Intrihub storefront!"
          : "Your product has been submitted and is awaiting Super Admin approval before going live.",
        [{ text: "OK", onPress: () => router.back() }]
      );
    },
    onError: (err: any) => {
      Alert.alert(tText("Error"), err?.response?.data?.error || err?.message || tText("Failed to create product"));
    },
  });

  const handlePickImage = async () => {
    try {
      if (Platform.OS === "ios") {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          Alert.alert(tText("Permission Required"), tText("Gallery access is required to upload product images."));
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        const asset = result.assets[0];
        setUploading(true);
        const uploadRes = await uploadBusinessImage(
          asset.uri,
          asset.fileName || `product-${Date.now()}.jpg`,
          asset.mimeType || "image/jpeg"
        );
        setUploading(false);

        if (uploadRes.success && uploadRes.url) {
          setImages((prev) => [...prev, uploadRes.url!]);
          setPrimaryImageUrlInput(uploadRes.url!);
        } else {
          Alert.alert(tText("Upload Error"), uploadRes.error || "Failed to upload image");
        }
      }
    } catch (e: any) {
      setUploading(false);
      Alert.alert(tText("Error"), e?.message || "Something went wrong during image selection");
    }
  };

  const handlePickColorImage = async (colorName: string) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        const asset = result.assets[0];
        setUploading(true);
        const uploadRes = await uploadBusinessImage(
          asset.uri,
          asset.fileName || `color-${colorName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}.jpg`,
          asset.mimeType || "image/jpeg"
        );
        setUploading(false);

        if (uploadRes.success && uploadRes.url) {
          setColorImages((prev) => ({ ...prev, [colorName]: uploadRes.url! }));
          setImages((prev) => Array.from(new Set([uploadRes.url!, ...prev])));
          // Also auto-bind to any existing variant with this color
          setVariants((prev) =>
            prev.map((v) =>
              v.color.trim().toLowerCase() === colorName.trim().toLowerCase() && !v.image
                ? { ...v, image: uploadRes.url! }
                : v
            )
          );
          Alert.alert(tText("Success"), `Photo attached for "${colorName}".`);
        } else {
          Alert.alert(tText("Upload Error"), uploadRes.error || "Failed to upload color image");
        }
      }
    } catch (e: any) {
      setUploading(false);
      Alert.alert(tText("Error"), e?.message || "Failed to pick image");
    }
  };

  const handleRemoveColorImage = (colorName: string) => {
    setColorImages((prev) => {
      const next = { ...prev };
      delete next[colorName];
      return next;
    });
  };

  const handlePickVariantImage = async (variantIdx: number) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        const asset = result.assets[0];
        setUploading(true);
        const uploadRes = await uploadBusinessImage(
          asset.uri,
          asset.fileName || `var-${variantIdx}-${Date.now()}.jpg`,
          asset.mimeType || "image/jpeg"
        );
        setUploading(false);

        if (uploadRes.success && uploadRes.url) {
          handleUpdateVariant(variantIdx, "image", uploadRes.url);
        } else {
          Alert.alert(tText("Upload Error"), uploadRes.error || "Failed to upload image");
        }
      }
    } catch (e: any) {
      setUploading(false);
      Alert.alert(tText("Error"), e?.message || "Something went wrong during image selection");
    }
  };

  const handleAddVariant = () => {
    const defaultColor = `Option ${variants.length + 1}`;
    setVariants((prev) => [
      ...prev,
      {
        color: defaultColor,
        colorHex: resolveColorHex(defaultColor),
        size: size || "600x600 mm (2x2 ft)",
      image: (defaultColor && colorImages[defaultColor]) || undefined,
        thickness: thickness || "9 mm",
        finish: finish || "Glossy",
        pricePerBox: pricePerBox || "",
        pricePerSqft: pricePerSqft || "",
        stockBoxes: stockBoxes || "",
      },
    ]);
  };

  const handleUpdateVariant = (index: number, field: keyof VariantFormItem, value: string) => {
    setVariants((prev) => {
      const next = [...prev];
      if (field === "color") {
        const detectedHex = resolveColorHex(value);
        next[index] = { ...next[index], color: value, colorHex: detectedHex };
      } else {
        next[index] = { ...next[index], [field]: value };
      }
      return next;
    });
  };

  const handleRemoveVariant = (index: number) => {
    if (variants.length <= 1) {
      Alert.alert(tText("Notice"), tText("You need at least one variant when multi-variant is enabled."));
      return;
    }
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCustomOption = () => {
    if (!customOptionInput.trim()) {
      Alert.alert(tText("Validation"), tText("Please enter a value to add."));
      return;
    }
    const val = customOptionInput.trim();

    if (dropdownType === "category") {
      setCategoryName(val);
      setCategorySlug(val.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "unit") {
      const lower = val.toLowerCase();
      setCustomUnits((prev) => Array.from(new Set([...prev, lower])));
      setUnitOfSale(lower);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "size") {
      setCustomSizes((prev) => Array.from(new Set([...prev, val])));
      setSize(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "thickness") {
      setCustomThicknesses((prev) => Array.from(new Set([...prev, val])));
      setThickness(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "finish") {
      setCustomFinishes((prev) => Array.from(new Set([...prev, val])));
      setFinish(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "material") {
      setCustomMaterials((prev) => Array.from(new Set([...prev, val])));
      setMaterial(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "usage") {
      setCustomUsages((prev) => Array.from(new Set([...prev, val])));
      setUsage(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "look") {
      setCustomLooks((prev) => Array.from(new Set([...prev, val])));
      setLook(val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "variant_size" && dropdownVariantIdx !== null) {
      setCustomSizes((prev) => Array.from(new Set([...prev, val])));
      handleUpdateVariant(dropdownVariantIdx, "size", val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "variant_thickness" && dropdownVariantIdx !== null) {
      setCustomThicknesses((prev) => Array.from(new Set([...prev, val])));
      handleUpdateVariant(dropdownVariantIdx, "thickness", val);
      setCustomOptionInput("");
      setDropdownType(null);
    } else if (dropdownType === "variant_finish" && dropdownVariantIdx !== null) {
      setCustomFinishes((prev) => Array.from(new Set([...prev, val])));
      handleUpdateVariant(dropdownVariantIdx, "finish", val);
      setCustomOptionInput("");
      setDropdownType(null);
    }
  };

  const handleTogglePrimaryColor = (colorName: string) => {
    setSelectedColors((prev) => {
      if (prev.includes(colorName)) {
        if (prev.length <= 1) {
          Alert.alert(tText("Notice"), tText("At least one colour must remain selected."));
          return prev;
        }
        return prev.filter((c) => c !== colorName);
      } else {
        return [...prev, colorName];
      }
    });
  };

  // ── CPO Engine Calculations ──
  const saleNum = parseFloat(pricePerBox) || 0;
  const buyNum = parseFloat(buyRate) || 0;
  const marginAmt = saleNum - buyNum;
  const marginPct = saleNum > 0 && buyNum > 0 ? Math.round((marginAmt / saleNum) * 100) : null;

  const calculateCompleteness = () => {
    let score = 0;
    if (name.trim().length > 3) score += 20;
    if (categoryName) score += 15;
    if (pricePerBox && parseFloat(pricePerBox) > 0) score += 15;
    if (images.length > 0 || primaryImageUrlInput.trim()) score += 15;
    if (stockBoxes && parseInt(stockBoxes, 10) > 0) score += 10;
    if (description.trim().length > 10) score += 10;
    if (brand.trim()) score += 5;
    if (weightKg && parseFloat(weightKg) > 0) score += 5;
    if (highlights.length > 0) score += 5;
    return Math.min(100, score);
  };

  const handleAddHighlight = () => {
    if (!newHighlight.trim()) return;
    setHighlights((prev) => [...prev, newHighlight.trim()]);
    setNewHighlight("");
  };

  const handleRemoveHighlight = (idx: number) => {
    setHighlights((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddKeyword = () => {
    if (!newKeyword.trim()) return;
    const clean = newKeyword.trim().toLowerCase();
    if (!keywords.includes(clean)) {
      setKeywords((prev) => [...prev, clean]);
    }
    setNewKeyword("");
  };

  const handleRemoveKeyword = (tag: string) => {
    setKeywords((prev) => prev.filter((k) => k !== tag));
  };

  const applyCustomChipValue = (
    field: "condition" | "gst" | "dispatch" | "warranty" | "warrantyType" | "returnDays"
  ) => {
    const val = customChipText.trim();
    if (!val) {
      Alert.alert(tText("Validation"), tText("Please enter a custom value."));
      return;
    }
    if (field === "condition") setCondition(val);
    else if (field === "gst") setGstRate(val.replace(/[^0-9.]/g, "") || "0");
    else if (field === "dispatch") setDispatchLeadTime(val);
    else if (field === "warranty") setWarrantyDuration(val);
    else if (field === "warrantyType") setWarrantyType(val);
    else if (field === "returnDays") setReturnPolicyDays(val.replace(/[^0-9]/g, "") || "0");
    setCustomChipText("");
    setCustomChipField(null);
  };

  const renderCustomChipEditor = (
    field: "condition" | "gst" | "dispatch" | "warranty" | "warrantyType" | "returnDays",
    placeholder: string,
    numeric = false
  ) => {
    if (customChipField !== field) return null;
    return (
      <View style={[styles.addOptionInlineBox, { marginTop: 8 }]}>
        <TextInput
          style={styles.addOptionInput}
          value={customChipText}
          onChangeText={setCustomChipText}
          placeholder={placeholder}
          keyboardType={numeric ? "numeric" : "default"}
        />
        <TouchableOpacity style={styles.addOptionBtn} onPress={() => applyCustomChipValue(field)}>
          <Check size={14} color="#FFFFFF" />
          <Text style={styles.addOptionBtnText}>{tText("Apply")}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Moving forward checks the step being left, so mistakes show up where they were made.
  const goToStep = (target: number) => {
    const next = Math.max(1, Math.min(5, target));
    if (next > activeStep) {
      if (activeStep === 1 && !name.trim()) {
        Alert.alert(tText("Missing detail"), tText("Please enter the product title."));
        return;
      }
      if (activeStep <= 2 && next > 2) {
        const check = validateVendorPricing({ vendorRate: buyRate, mrp, marginPct: vendorMarginPct });
        if (!check.valid) {
          if (activeStep !== 2) setActiveStep(2);
          Alert.alert(tText("Pricing Error"), check.rateError || check.mrpError || tText("Please check Your Rate and MRP."));
          return;
        }
        if (!hasVariants && !isValidStock(stockBoxes)) {
          if (activeStep !== 2) setActiveStep(2);
          Alert.alert(tText("Missing detail"), tText("Please enter how many you have in stock (0 or more)."));
          return;
        }
      }
    }
    setActiveStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  // Stock must be typed in (0 is allowed); an empty box must not silently save as 0.
  const isValidStock = (val: string) => val.trim() !== "" && Number.isInteger(Number(val)) && Number(val) >= 0;

  const handleSubmit = () => {
    if (!name.trim()) {
      Alert.alert(tText("Validation Error"), tText("Product title is required."));
      return;
    }

    const pricingCheck = validateVendorPricing({ vendorRate: buyRate, mrp, marginPct: vendorMarginPct });
    if (!pricingCheck.valid) {
      Alert.alert(tText("Pricing Error"), pricingCheck.rateError || pricingCheck.mrpError || "Please check Your Rate and Company MRP.");
      return;
    }

    if (!hasVariants && !isValidStock(stockBoxes)) {
      Alert.alert(tText("Missing detail"), tText("Please enter how many you have in stock (0 or more)."));
      return;
    }

    const parsedWeight = parseFloat(weightKg);
    if (isNaN(parsedWeight) || parsedWeight <= 0) {
      Alert.alert(tText("Validation Error"), tText("Please enter an approximate weight in kg (required for delivery vehicle routing)."));
      return;
    }

    const allImages = [...images];
    if (primaryImageUrlInput.trim() && !allImages.includes(primaryImageUrlInput.trim())) {
      allImages.unshift(primaryImageUrlInput.trim());
    }

    createMutation.mutate({
      name: name.trim(),
      categorySlug,
      categoryName,
      categoryId,
      unitOfSale,
      pricePerSqft: parseFloat(pricePerSqft) || 0,
      pricePerBox: parseFloat(pricePerBox) || 0,
      stockBoxes: parseInt(stockBoxes, 10) || 0,
      description: description.trim(),
      size,
      thickness,
      selectedColors: selectedColors.length > 0 ? selectedColors : undefined,
      colorImages: Object.keys(colorImages).length > 0 ? colorImages : undefined,
      finish,
      material,
      usage,
      look,
      weightKg: parsedWeight,
      isBulky,
      images: allImages,
      variants: hasVariants ? variants.map((v) => ({ ...v, thickness: v.thickness || thickness })) : undefined,
      // CPO Parity Fields
      brand: brand.trim(),
      gstRate: parseFloat(gstRate) || 0,
      hsnCode: hsnCode.trim(),
      piecesPerBox: parseInt(piecesPerBox, 10) || undefined,
      sqftPerBox: parseFloat(sqftPerBox) || undefined,
      lowStockAlert: parseInt(lowStockAlert, 10) || undefined,
      warrantyDuration: warrantyDuration.trim(),
      returnPolicyDays: parseInt(returnPolicyDays, 10) || undefined,
      videoUrl: videoUrl.trim() || undefined,
      // Extended CPO Engine Fields
      buyRate: pricingCheck.vendorRate,
      costPrice: pricingCheck.vendorRate,
      vendorRate: pricingCheck.vendorRate,
      mrp: pricingCheck.mrp,
      manufacturer: manufacturer.trim() || undefined,
      modelNumber: modelNumber.trim() || undefined,
      condition,
      countryOfOrigin,
      // Instant (non-bulky) items go out the same day; only bulky items carry a chosen dispatch time.
      dispatchLeadTime: isBulky ? dispatchLeadTime : "Same Day",
      warrantyType,
      isFragile,
      isBestseller,
      isTrending,
      isNewArrival,
      minOrderQuantity: parseFloat(minOrderQuantity) || 1,
      maxOrderQuantity: maxOrderQuantity ? parseFloat(maxOrderQuantity) : undefined,
      highlights: highlights.filter(Boolean),
      keywords: keywords.filter(Boolean),
    });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color="#052A51" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{tText("Add Product Listing")}</Text>
          <Text style={styles.headerSubtitle}>{tText("5 short steps")}</Text>
        </View>
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Upload Mode Status Banner */}
        <View style={[styles.modeBanner, isAutoPublish ? styles.modeBannerLive : styles.modeBannerPending]}>
          <Zap size={18} color={isAutoPublish ? "#16A34A" : "#D97706"} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.modeBannerTitle, { color: isAutoPublish ? "#166534" : "#92400E" }]}>
              {isAutoPublish ? tText("⚡ Auto-Upload Mode Active (Direct Live)") : tText("⏳ Admin Approval Required Mode")}
            </Text>
            <Text style={[styles.modeBannerSub, { color: isAutoPublish ? "#15803D" : "#78350F" }]}>
              {isAutoPublish
                ? tText("This product will go live immediately on Intrihub storefront upon submission.")
                : tText("This product will be reviewed and approved by Super Admin before appearing live.")}
            </Text>
          </View>
        </View>

        {/* CPO Completeness Progress Bar */}
        <View style={styles.completenessHeaderBar}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.completenessLabelText}>
              <Text style={{ color: "#F26522", fontWeight: "900" }}>{tText("Step")} {activeStep} {tText("of 5")}</Text>
            </Text>
            <Text style={styles.completenessScoreText}>{tText("Listing Score:")} {calculateCompleteness()}%</Text>
          </View>
          <View style={styles.completenessBarTrack}>
            <View style={[styles.completenessBarFill, { width: `${calculateCompleteness()}%` }]} />
          </View>
        </View>

        {/* 5-Step Stepper Navigation Bar */}
        <View style={styles.stepperContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepperScroll}>
            {[
              { step: 1, label: "Basic Info" },
              { step: 2, label: "Rate & Stock" },
              { step: 3, label: "Photos" },
              { step: 4, label: "Variants" },
              { step: 5, label: "Delivery & Returns" },
            ].map((st) => {
              const isCurr = activeStep === st.step;
              const isDone = activeStep > st.step;
              return (
                <TouchableOpacity
                  key={st.step}
                  style={[
                    styles.stepTab,
                    isCurr && styles.stepTabActive,
                    isDone && styles.stepTabDone,
                  ]}
                  onPress={() => goToStep(st.step)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.stepNumBubble, isCurr && styles.stepNumBubbleActive, isDone && styles.stepNumBubbleDone]}>
                    {isDone ? <Check size={10} color="#FFFFFF" /> : <Text style={[styles.stepNumText, isCurr && { color: "#FFFFFF" }]}>{st.step}</Text>}
                  </View>
                  <Text style={[styles.stepTabText, isCurr && styles.stepTabTextActive, isDone && styles.stepTabTextDone]}>
                    {st.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

        </View>

        {/* Step 1: Basic Info */}
        {activeStep === 1 && (
        <View style={styles.card}>
          <Text style={styles.stepSectionTitle}>{tText("Basic Info")}</Text>
          <Text style={styles.inputLabel}>{tText("Product Title *")}</Text>
          <TextInput
            style={styles.inputBox}
            value={name}
            onChangeText={setName}
            placeholder={tText("e.g. Royal Statuario Glazed Vitrified Tile")}
          />

          {/* Brand / Manufacturer (CPO Parity) */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Brand / Manufacturer")}</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <View style={[styles.inputBox, { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 0 }]}>
              <Tag size={16} color="#052A51" style={{ marginRight: 8 }} />
              <TextInput
                style={{ flex: 1, height: 42, fontSize: 13, color: "#0F172A", fontWeight: "600" }}
                value={brand}
                onChangeText={setBrand}
                placeholder={tText("e.g. Kajaria, Jaquar, Asian Paints")}
              />
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
            {["Kajaria", "Somany", "Jaquar", "Havells", "Asian Paints", "Hindware", "Cera", "UltraTech", "Finolex", "Generic / Unbranded"].map((b) => {
              const isSel = brand === b;
              return (
                <TouchableOpacity
                  key={b}
                  style={[styles.quickChip, isSel && styles.quickChipActive]}
                  onPress={() => setBrand(b)}
                >
                  <Text style={[styles.quickChipText, isSel && styles.quickChipTextActive]}>{b}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 1. Category Dropdown */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Category *")}</Text>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("category");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Layers size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{categoryName || "Select Category"}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* 2. Unit of Sale Dropdown */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Unit of Sale *")}</Text>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("unit");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Scale size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{unitOfSale.toUpperCase()}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* 3. Dimensions / Size Dropdown */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Dimensions / Size (feet, inch, mm, cm)")}</Text>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("size");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Ruler size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{size || "Select Dimension / Size"}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* Thickness Dropdown & Presets */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
            <Text style={styles.inputLabel}>{tText("Thickness *")}</Text>
            <Text style={{ fontSize: 10, color: "#94A3B8" }}>{tText("Depth / Gauge")}</Text>
          </View>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("thickness");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Ruler size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{thickness || "Select Thickness"}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* Quick Thickness Presets */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
            {["4 mm", "6 mm", "8 mm", "9 mm", "10 mm", "12 mm", "15 mm", "18 mm", "20 mm", "25 mm", "0.5 inch", "0.75 inch", "1.0 inch"].map((thk) => {
              const isSel = thickness === thk;
              return (
                <TouchableOpacity
                  key={thk}
                  style={[styles.quickChip, isSel && styles.quickChipActive]}
                  onPress={() => setThickness(thk)}
                >
                  <Text style={[styles.quickChipText, isSel && styles.quickChipTextActive]}>{thk}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Primary Colours (Multi-Select) */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
            <Text style={styles.inputLabel}>{tText("Product Colours (Multi-Select)")}</Text>
            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              onPress={() => {
                setIsPrimaryColorPicker(true);
                setColorPickerVariantIdx(null);
                setColorPickerOpen(true);
              }}
            >
              <Palette size={13} color="#F26522" />
              <Text style={{ fontSize: 11, fontWeight: "800", color: "#F26522" }}>{tText("Custom Palette")}</Text>
            </TouchableOpacity>
          </View>

          {/* Selected Colors with Per-Color Photo Attachment (CPO Parity) */}
          <View style={{ marginTop: 6, gap: 6 }}>
            {selectedColors.map((col) => {
              const hex = resolveColorHex(col);
              const colImg = colorImages[col];
              return (
                <View
                  key={col}
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: 10,
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderWidth: 1,
                    borderColor: colImg ? "#10B981" : "#E2E8F0",
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: hex, borderWidth: 1.5, borderColor: "#94A3B8" }} />
                    <View>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: "#0F172A" }}>{col}</Text>
                      {colImg ? (
                        <Text style={{ fontSize: 9.5, fontWeight: "700", color: "#10B981" }}>{tText("✓ Color Photo Attached")}</Text>
                      ) : (
                        <Text style={{ fontSize: 9.5, color: "#94A3B8" }}>{tText("No specific photo attached")}</Text>
                      )}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {colImg ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                        <Image
                          source={{ uri: colImg }}
                          style={{ width: 30, height: 30, borderRadius: 6, borderWidth: 1, borderColor: "#10B981" }}
                          contentFit="cover"
                        />
                        <TouchableOpacity
                          style={{ paddingVertical: 4, paddingHorizontal: 6, borderRadius: 6, backgroundColor: "#F1F5F9" }}
                          onPress={() => handlePickColorImage(col)}
                          disabled={uploading}
                        >
                          <Camera size={12} color="#052A51" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ padding: 4 }}
                          onPress={() => handleRemoveColorImage(col)}
                        >
                          <Trash2 size={12} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          paddingVertical: 4,
                          paddingHorizontal: 8,
                          borderRadius: 6,
                          backgroundColor: "#EFF6FF",
                          borderWidth: 1,
                          borderColor: "#BFDBFE",
                        }}
                        onPress={() => handlePickColorImage(col)}
                        disabled={uploading}
                      >
                        <Camera size={11} color="#1D4ED8" />
                        <Text style={{ fontSize: 10, fontWeight: "800", color: "#1D4ED8" }}>{tText("+ Color Photo")}</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={{ padding: 4, marginLeft: 2 }}
                      onPress={() => handleTogglePrimaryColor(col)}
                    >
                      <X size={13} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Quick Standard Colour Swatches */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
            {CATALOG_COLOURS.slice(0, 16).map((c) => {
              const isSelected = selectedColors.includes(c.name);
              return (
                <TouchableOpacity
                  key={c.name}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 5,
                    paddingHorizontal: 8,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: isSelected ? "#052A51" : "#E2E8F0",
                    backgroundColor: isSelected ? "#E2E8F0" : "#FFFFFF",
                    gap: 5,
                  }}
                  onPress={() => handleTogglePrimaryColor(c.name)}
                >
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.hexCode, borderWidth: 1, borderColor: "#CBD5E1" }} />
                  <Text style={{ fontSize: 10, fontWeight: isSelected ? "800" : "600", color: "#1E293B" }}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 4. Finish / Look Dropdown */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Finish / Look")}</Text>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("finish");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Layers size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{finish || "Select Finish / Look"}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* 5. Material Dropdown */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Material Composition")}</Text>
          <TouchableOpacity
            style={styles.dropdownSelectBox}
            onPress={() => {
              setDropdownType("material");
              setCustomOptionInput("");
              setDropdownSearch("");
            }}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Boxes size={16} color="#052A51" />
              <Text style={styles.dropdownSelectText}>{material || "Select Material"}</Text>
            </View>
            <ChevronDown size={18} color="#64748B" />
          </TouchableOpacity>

          {/* 6. Usage / Application & 7. Look / Pattern */}
          <View style={[styles.twoCol, { marginTop: 14 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Usage / Application")}</Text>
              <TouchableOpacity
                style={styles.dropdownSelectBox}
                onPress={() => {
                  setDropdownType("usage");
                  setCustomOptionInput("");
                  setDropdownSearch("");
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.dropdownSelectText, { flex: 1 }]} numberOfLines={1}>
                  {usage || "Select Usage"}
                </Text>
                <ChevronDown size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Look / Pattern")}</Text>
              <TouchableOpacity
                style={styles.dropdownSelectBox}
                onPress={() => {
                  setDropdownType("look");
                  setCustomOptionInput("");
                  setDropdownSearch("");
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.dropdownSelectText, { flex: 1 }]} numberOfLines={1}>
                  {look || "Select Look"}
                </Text>
                <ChevronDown size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>

          {/* More details (optional) */}
          <Text style={[styles.stepSectionTitle, { marginTop: 22 }]}>{tText("More details (optional)")}</Text>
          {/* Manufacturer & Model Number (CPO Parity) */}
          <View style={[styles.twoCol, { marginTop: 14 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Manufacturer")}</Text>
              <TextInput
                style={styles.inputBox}
                value={manufacturer}
                onChangeText={setManufacturer}
                placeholder={tText("e.g. Kajaria Ceramics Ltd")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Model / Part No.")}</Text>
              <TextInput
                style={styles.inputBox}
                value={modelNumber}
                onChangeText={setModelNumber}
                placeholder={tText("e.g. KJ-800-GLOSS")}
              />
            </View>
          </View>

          {/* Condition & Country of Origin (CPO Parity) */}
          <View style={{ marginTop: 12 }}>
            <Text style={styles.inputLabel}>{tText("Condition")}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              {Array.from(new Set(["New", "Refurbished", "Used", condition])).map((c) => {
                const isSel = condition === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.quickChip, isSel && styles.quickChipActive]}
                    onPress={() => setCondition(c)}
                  >
                    <Text style={[styles.quickChipText, isSel && styles.quickChipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.quickChip, customChipField === "condition" && styles.quickChipActive]}
                onPress={() => {
                  setCustomChipField(customChipField === "condition" ? null : "condition");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "condition" && styles.quickChipTextActive]}>{tText("+ Custom")}</Text>
              </TouchableOpacity>
            </View>
            {renderCustomChipEditor("condition", "e.g. Open Box, Made to Order...")}
          </View>

          <View style={{ marginTop: 12 }}>
            <Text style={styles.inputLabel}>{tText("Country of Origin")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4, marginBottom: 6 }} contentContainerStyle={{ gap: 6 }}>
              {["India", "Italy", "Spain", "China", "Germany"].map((cnt) => {
                const isSel = countryOfOrigin === cnt;
                return (
                  <TouchableOpacity
                    key={cnt}
                    style={[styles.quickChip, isSel && styles.quickChipActive]}
                    onPress={() => setCountryOfOrigin(cnt)}
                  >
                    <Text style={[styles.quickChipText, isSel && styles.quickChipTextActive]}>{cnt}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TextInput
              style={styles.inputBox}
              value={countryOfOrigin}
              onChangeText={setCountryOfOrigin}
              placeholder={tText("Type custom country (e.g. India)")}
            />
          </View>

          {/* Key Highlights Builder (CPO Parity) */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#F8FAFC", borderRadius: 12, borderWidth: 1, borderColor: "#E2E8F0" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Star size={15} color="#F26522" />
                <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }}>{tText("Key Product Highlights")}</Text>
              </View>
              <Text style={{ fontSize: 10, color: "#64748B" }}>{highlights.length} {tText("bullet points")}</Text>
            </View>

            {highlights.map((h, hIdx) => (
              <View key={hIdx} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, backgroundColor: "#FFFFFF", padding: 8, borderRadius: 8, borderWidth: 1, borderColor: "#E2E8F0" }}>
                <Text style={{ fontSize: 11, color: "#F26522", fontWeight: "900" }}>•</Text>
                <Text style={{ flex: 1, fontSize: 11, color: "#334155", fontWeight: "600" }}>{h}</Text>
                <TouchableOpacity onPress={() => handleRemoveHighlight(hIdx)}>
                  <Trash2 size={13} color="#DC2626" />
                </TouchableOpacity>
              </View>
            ))}

            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TextInput
                style={[styles.inputBox, { flex: 1, height: 38, fontSize: 11 }]}
                value={newHighlight}
                onChangeText={setNewHighlight}
                placeholder={tText("e.g. Stain resistant mirror glaze surface...")}
              />
              <TouchableOpacity
                style={{ backgroundColor: "#052A51", paddingHorizontal: 12, borderRadius: 8, alignItems: "center", justifyContent: "center" }}
                onPress={handleAddHighlight}
              >
                <Plus size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Search Keywords Tags (CPO Parity) */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#F8FAFC", borderRadius: 12, borderWidth: 1, borderColor: "#E2E8F0" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Tag size={15} color="#052A51" />
                <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }}>{tText("Search Keywords & Tags")}</Text>
              </View>
              <Text style={{ fontSize: 10, color: "#64748B" }}>{tText("Storefront Search Engine")}</Text>
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {keywords.map((kw) => (
                <View key={kw} style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE", paddingVertical: 4, paddingHorizontal: 8, borderRadius: 12 }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#1D4ED8" }}>#{kw}</Text>
                  <TouchableOpacity onPress={() => handleRemoveKeyword(kw)}>
                    <X size={11} color="#1D4ED8" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TextInput
                style={[styles.inputBox, { flex: 1, height: 38, fontSize: 11 }]}
                value={newKeyword}
                onChangeText={setNewKeyword}
                placeholder={tText("Add keyword e.g. anti-skid, heavy-traffic...")}
              />
              <TouchableOpacity
                style={{ backgroundColor: "#F26522", paddingHorizontal: 12, borderRadius: 8, alignItems: "center", justifyContent: "center" }}
                onPress={handleAddKeyword}
              >
                <Plus size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
        )}

        {/* Step 2: Rate & Stock */}
        {activeStep === 2 && (
        <View style={styles.card}>
          <Text style={styles.stepSectionTitle}>{tText("Rate & Stock")}</Text>
          {/* Live Profit Margin Banner (CPO Parity) */}
          <VendorPricingFields
            vendorRate={buyRate}
            mrp={mrp}
            marginPct={vendorMarginPct}
            unitLabel={unitOfSale}
            onChangeVendorRate={(val) => {
              setBuyRate(val);
              const check = validateVendorPricing({ vendorRate: val, mrp, marginPct: vendorMarginPct });
              if (check.sellingPrice > 0) {
                setPricePerBox(String(check.sellingPrice));
                setPricePerSqft(String(check.sellingPrice));
              }
            }}
            onChangeMrp={setMrp}
          />

          <View style={[styles.twoCol, { marginTop: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Stock Quantity (")}{unitOfSale}) *</Text>
              <TextInput
                style={styles.inputBox}
                value={stockBoxes}
                onChangeText={setStockBoxes}
                keyboardType="number-pad"
                placeholder="e.g. 50"
              />
            </View>
          </View>

          {/* Packaging & Coverage Specifications (CPO Parity) */}
          <View style={[styles.twoCol, { marginTop: 14 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Pieces per")} {unitOfSale.toUpperCase()}</Text>
              <TextInput
                style={styles.inputBox}
                value={piecesPerBox}
                onChangeText={setPiecesPerBox}
                keyboardType="number-pad"
                placeholder="e.g. 4"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>{tText("Coverage (")}{unitOfSale.toLowerCase() === "box" ? tText("Sq.ft") : tText("Units")})</Text>
              <TextInput
                style={styles.inputBox}
                value={sqftPerBox}
                onChangeText={(val) => {
                  setSqftPerBox(val);
                  const sqft = parseFloat(val);
                  const boxPrice = parseFloat(pricePerBox);
                  if (sqft > 0 && boxPrice > 0) {
                    setPricePerSqft((boxPrice / sqft).toFixed(2));
                  }
                }}
                keyboardType="decimal-pad"
                placeholder="e.g. 16"
              />
            </View>
          </View>

          {/* Low Stock Alert Threshold */}
          <View style={{ marginTop: 14 }}>
            <Text style={styles.inputLabel}>{tText("Low Stock Alert Threshold (")}{unitOfSale})</Text>
            <TextInput
              style={styles.inputBox}
              value={lowStockAlert}
              onChangeText={setLowStockAlert}
              keyboardType="number-pad"
              placeholder="e.g. 10"
            />
            <Text style={{ fontSize: 10, color: "#64748B", marginTop: 4 }}>
              {tText("App alerts you with a notification when stock falls at or below this count.")} </Text>
          </View>

          {/* Tax & GST Compliance (CPO Parity) */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#F0FDF4", borderRadius: 10, borderWidth: 1, borderColor: "#BBF7D0" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <BadgePercent size={16} color="#15803D" />
              <Text style={{ fontSize: 13, fontWeight: "800", color: "#166534" }}>{tText("Tax & GST Compliance *")}</Text>
            </View>
            
            <Text style={[styles.inputLabel, { marginTop: 8 }]}>{tText("GST Rate Slab (%)")}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              {Array.from(new Set(["0", "5", "12", "18", "28", gstRate].filter(Boolean))).map((rate) => {
                const isSel = gstRate === rate;
                return (
                  <TouchableOpacity
                    key={rate}
                    style={[
                      styles.quickChip,
                      { paddingHorizontal: 12 },
                      isSel && { backgroundColor: "#15803D", borderColor: "#15803D" },
                    ]}
                    onPress={() => setGstRate(rate)}
                  >
                    <Text style={[styles.quickChipText, isSel && { color: "#FFFFFF", fontWeight: "800" }]}>
                      {rate}% {rate === "0" ? tText("(Exempt)") : rate === "18" ? "(Standard)" : ""}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  { paddingHorizontal: 12 },
                  customChipField === "gst" && { backgroundColor: "#15803D", borderColor: "#15803D" },
                ]}
                onPress={() => {
                  setCustomChipField(customChipField === "gst" ? null : "gst");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "gst" && { color: "#FFFFFF", fontWeight: "800" }]}>
                  {tText("+ Custom %")} </Text>
              </TouchableOpacity>
            </View>
            {renderCustomChipEditor("gst", "Enter custom GST % (e.g. 3 or 14)", true)}

            <View style={{ marginTop: 10 }}>
              <Text style={styles.inputLabel}>{tText("HSN Code (Tax Invoice)")}</Text>
              <TextInput
                style={[styles.inputBox, { backgroundColor: "#FFFFFF" }]}
                value={hsnCode}
                onChangeText={setHsnCode}
                placeholder={tText("e.g. 6907 (Tiles), 8544 (Electrical), 7324 (Sanitary)")}
              />
            </View>
          </View>

        </View>
        )}

        {/* Step 5: Delivery & Returns */}
        {activeStep === 5 && (
        <View style={styles.card}>
          <Text style={styles.stepSectionTitle}>{tText("Delivery & Returns")}</Text>
          {/* F8: Weight & Bulkiness Section */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#F8FAFC", borderRadius: 10, borderWidth: 1, borderColor: "#E2E8F0" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <Scale size={16} color="#052A51" />
              <Text style={{ fontSize: 13, fontWeight: "800", color: "#052A51" }}>{tText("Weight & Cargo Sizing *")}</Text>
            </View>
            <Text style={{ fontSize: 11, color: "#64748B", marginBottom: 10 }}>
              {tText("Required to automatically route orders to the correct vehicle (Borzo Bike, Porter 3-Wheeler, or Tata Ace).")} </Text>

            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>{tText("Weight per")} {unitOfSale.toUpperCase()} {tText("(kg) *")}</Text>
                <TextInput
                  style={styles.inputBox}
                  value={weightKg}
                  onChangeText={setWeightKg}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 2.5"
                />
              </View>
            </View>

            {/* isBulky Checkbox Toggle */}
            <TouchableOpacity
              style={{
                marginTop: 10,
                padding: 10,
                backgroundColor: isBulky ? "#FEF3C7" : "#FFFFFF",
                borderRadius: 8,
                borderWidth: 1,
                borderColor: isBulky ? "#F59E0B" : "#CBD5E1",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
              onPress={() => setIsBulky(!isBulky)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "800", color: isBulky ? "#92400E" : "#1E293B" }}>
                  {tText("📦 Oversized / Bulky Item")} </Text>
                <Text style={{ fontSize: 10, color: "#64748B", marginTop: 2 }}>
                  {tText("Check this for plywood, PVC pipes, ceiling panels, or doors (routes directly to Tata Ace mini-truck).")} </Text>
              </View>
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: isBulky ? "#D97706" : "#94A3B8",
                  backgroundColor: isBulky ? "#D97706" : "#FFFFFF",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isBulky ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
            </TouchableOpacity>
          </View>

          {/* Dispatch Lead Time & Ordering Rules (CPO Parity) */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#F8FAFC", borderRadius: 10, borderWidth: 1, borderColor: "#E2E8F0" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <Truck size={16} color="#052A51" />
              <Text style={{ fontSize: 13, fontWeight: "800", color: "#052A51" }}>{tText("Dispatch Lead Time & Order Rules")}</Text>
            </View>

            {!isBulky ? (
              <View style={{ marginTop: 8, padding: 10, borderRadius: 8, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0" }}>
                <Text style={{ fontSize: 12, fontWeight: "800", color: "#065F46" }}>{tText("⚡ Instant Delivery: 60–90 mins")}</Text>
                <Text style={{ fontSize: 10, color: "#047857", marginTop: 2 }}>{tText("Tick Oversized / Bulky Item above to choose a custom dispatch time.")}</Text>
              </View>
            ) : (
            <>
            <Text style={[styles.inputLabel, { marginTop: 8 }]}>{tText("Dispatch SLA")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {Array.from(new Set(["Same Day", "24 Hours", "2-3 Days", "5-7 Days", dispatchLeadTime].filter(Boolean))).map((sla) => {
                const isSel = dispatchLeadTime === sla;
                return (
                  <TouchableOpacity
                    key={sla}
                    style={[styles.quickChip, isSel && styles.quickChipActive]}
                    onPress={() => setDispatchLeadTime(sla)}
                  >
                    <Text style={[styles.quickChipText, isSel && styles.quickChipTextActive]}>{sla}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.quickChip, customChipField === "dispatch" && styles.quickChipActive]}
                onPress={() => {
                  setCustomChipField(customChipField === "dispatch" ? null : "dispatch");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "dispatch" && styles.quickChipTextActive]}>{tText("+ Custom")}</Text>
              </TouchableOpacity>
            </ScrollView>
            {renderCustomChipEditor("dispatch", "e.g. 4 Hours, 10-15 Days...")}
            </>
            )}

            <View style={[styles.twoCol, { marginTop: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>{tText("Min Order Qty (MOQ)")}</Text>
                <TextInput
                  style={styles.inputBox}
                  value={minOrderQuantity}
                  onChangeText={setMinOrderQuantity}
                  keyboardType="numeric"
                  placeholder="1"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>{tText("Max Order Qty (Optional)")}</Text>
                <TextInput
                  style={styles.inputBox}
                  value={maxOrderQuantity}
                  onChangeText={setMaxOrderQuantity}
                  keyboardType="numeric"
                  placeholder={tText("Unlimited")}
                />
              </View>
            </View>

            {/* Promotional Badges (CPO Parity) */}
            <View style={{ marginTop: 12 }}>
              <Text style={styles.inputLabel}>{tText("Badges")}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                {/* "Bestseller" / "Trending" describe sales, so only IntriHub can award them. */}
                <TouchableOpacity
                  style={[styles.chip, isNewArrival && { backgroundColor: "#EFF6FF", borderColor: "#3B82F6" }]}
                  onPress={() => setIsNewArrival(!isNewArrival)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.chipText, isNewArrival && { color: "#2563EB", fontWeight: "800" }]}>
                    {tText("✨ New Arrival")} </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Fragile Switch */}
            <TouchableOpacity
              style={{
                marginTop: 10,
                padding: 10,
                backgroundColor: isFragile ? "#FFF1F2" : "#FFFFFF",
                borderRadius: 8,
                borderWidth: 1,
                borderColor: isFragile ? "#F43F5E" : "#CBD5E1",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
              onPress={() => setIsFragile(!isFragile)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "800", color: isFragile ? "#9F1239" : "#1E293B" }}>
                  {tText("⚠️ Fragile / Breakable Material")} </Text>
                <Text style={{ fontSize: 10, color: "#64748B", marginTop: 2 }}>
                  {tText("Tiles, mirrors, glass and sanitary wares are flagged with extra protective handling.")} </Text>
              </View>
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: isFragile ? "#E11D48" : "#94A3B8",
                  backgroundColor: isFragile ? "#E11D48" : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isFragile ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
            </TouchableOpacity>
          </View>

          {/* Warranty & Returns Policy (CPO Parity) */}
          <View style={{ marginTop: 14, padding: 12, backgroundColor: "#EFF6FF", borderRadius: 10, borderWidth: 1, borderColor: "#BFDBFE" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <ShieldCheck size={16} color="#1D4ED8" />
              <Text style={{ fontSize: 13, fontWeight: "800", color: "#1E40AF" }}>{tText("Warranty & Return Policy")}</Text>
            </View>

            <Text style={[styles.inputLabel, { marginTop: 8 }]}>{tText("Warranty Duration")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {Array.from(new Set(["No Warranty", "6 Months", "1 Year", "2 Years", "5 Years", "10 Years", warrantyDuration].filter(Boolean))).map((w) => {
                const isSel = warrantyDuration === w;
                return (
                  <TouchableOpacity
                    key={w}
                    style={[
                      styles.quickChip,
                      isSel && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                    ]}
                    onPress={() => setWarrantyDuration(w)}
                  >
                    <Text style={[styles.quickChipText, isSel && { color: "#FFFFFF", fontWeight: "800" }]}>{w}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  customChipField === "warranty" && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                ]}
                onPress={() => {
                  setCustomChipField(customChipField === "warranty" ? null : "warranty");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "warranty" && { color: "#FFFFFF", fontWeight: "800" }]}>
                  {tText("+ Custom")} </Text>
              </TouchableOpacity>
            </ScrollView>
            {renderCustomChipEditor("warranty", "e.g. 18 Months, Lifetime...")}

            <Text style={[styles.inputLabel, { marginTop: 12 }]}>{tText("Warranty Type")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }} contentContainerStyle={{ gap: 6 }}>
              {Array.from(new Set(["Manufacturer Warranty", "Seller Warranty", "Brand Replacement", "No Warranty", warrantyType].filter(Boolean))).map((wt) => {
                const isSel = warrantyType === wt;
                return (
                  <TouchableOpacity
                    key={wt}
                    style={[
                      styles.quickChip,
                      isSel && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                    ]}
                    onPress={() => setWarrantyType(wt)}
                  >
                    <Text style={[styles.quickChipText, isSel && { color: "#FFFFFF", fontWeight: "800" }]}>{wt}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  customChipField === "warrantyType" && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                ]}
                onPress={() => {
                  setCustomChipField(customChipField === "warrantyType" ? null : "warrantyType");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "warrantyType" && { color: "#FFFFFF", fontWeight: "800" }]}>
                  {tText("+ Custom")} </Text>
              </TouchableOpacity>
            </ScrollView>
            {renderCustomChipEditor("warrantyType", "e.g. On-Site Service Warranty...")}

            <Text style={[styles.inputLabel, { marginTop: 12 }]}>{tText("Return / Replacement Window")}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              {[
                { label: "7 Days Replacement", val: "7" },
                { label: "10 Days Return", val: "10" },
                { label: "Non-Returnable", val: "0" },
                ...(["7", "10", "0"].includes(returnPolicyDays)
                  ? []
                  : [{ label: `${returnPolicyDays} Days`, val: returnPolicyDays }]),
              ].map((r) => {
                const isSel = returnPolicyDays === r.val;
                return (
                  <TouchableOpacity
                    key={r.val}
                    style={[
                      styles.quickChip,
                      isSel && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                    ]}
                    onPress={() => setReturnPolicyDays(r.val)}
                  >
                    <Text style={[styles.quickChipText, isSel && { color: "#FFFFFF", fontWeight: "800" }]}>{r.label}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  customChipField === "returnDays" && { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
                ]}
                onPress={() => {
                  setCustomChipField(customChipField === "returnDays" ? null : "returnDays");
                  setCustomChipText("");
                }}
              >
                <Text style={[styles.quickChipText, customChipField === "returnDays" && { color: "#FFFFFF", fontWeight: "800" }]}>
                  {tText("+ Custom Days")} </Text>
              </TouchableOpacity>
            </View>
            {renderCustomChipEditor("returnDays", "Enter return days (e.g. 15 or 30)", true)}
          </View>

        </View>
        )}

        {/* Step 3: Photos */}
        {activeStep === 3 && (
        <View style={styles.card}>
          <Text style={styles.stepSectionTitle}>{tText("Photos & Description")}</Text>
          {/* Primary Images URL & Upload */}
          <Text style={[styles.inputLabel, { marginTop: 12 }]}>{tText("Primary Product Image")}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              style={[styles.inputBox, { flex: 1 }]}
              value={primaryImageUrlInput}
              onChangeText={(val) => {
                // Replace the link typed so far instead of adding every partial URL as a new image.
                const previous = primaryImageUrlInput.trim();
                setPrimaryImageUrlInput(val);
                setImages((prev) => {
                  const rest = prev.filter((img) => img !== previous);
                  return val.trim() ? Array.from(new Set([val.trim(), ...rest])) : rest;
                });
              }}
              placeholder="https://example.com/tile.jpg"
            />
            <TouchableOpacity
              style={styles.uploadMiniBtn}
              onPress={handlePickImage}
              disabled={uploading}
            >
              <Camera size={14} color="#052A51" />
              <Text style={styles.uploadMiniBtnText}>{tText("Upload")}</Text>
            </TouchableOpacity>
          </View>

          {/* Product Video Showcase URL (CPO Parity) */}
          <Text style={[styles.inputLabel, { marginTop: 14 }]}>{tText("Product Video Showcase URL (Optional)")}</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <View style={[styles.inputBox, { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 0 }]}>
              <Video size={16} color="#DC2626" style={{ marginRight: 8 }} />
              <TextInput
                style={{ flex: 1, height: 42, fontSize: 13, color: "#0F172A" }}
                value={videoUrl}
                onChangeText={setVideoUrl}
                placeholder="https://youtube.com/watch?v=... or demo video link"
              />
            </View>
          </View>

          {images.length > 0 ? (
            <View style={{ marginTop: 10, gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#DCFCE7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, gap: 4 }}>
                  <Check size={12} color="#16A34A" />
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#166534" }}>
                    {images.length} {tText("Image(s) Attached")} </Text>
                </View>

                <TouchableOpacity
                  style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#16A34A", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, gap: 4 }}
                  onPress={() => Alert.alert(tText("Confirmed 🎉"), tText("Image preview saved!"))}
                >
                  <Check size={12} color="#FFFFFF" />
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>{tText("Done")}</Text>
                </TouchableOpacity>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ gap: 8 }}>
                {images.map((imgUri, idx) => (
                  <View key={idx} style={{ position: "relative", width: 80, height: 80, borderRadius: 10, overflow: "hidden", borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F1F5F9", marginRight: 8 }}>
                    <Image source={{ uri: imgUri }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                    <TouchableOpacity
                      style={{ position: "absolute", top: 4, right: 4, backgroundColor: "#DC2626", width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" }}
                      onPress={() => setImages((prev) => prev.filter((img) => img !== imgUri))}
                    >
                      <Trash2 size={12} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <Text style={[styles.inputLabel, { marginTop: 12 }]}>{tText("Product Description")}</Text>
          <TextInput
            style={[styles.inputBox, { height: 70, paddingTop: 8 }]}
            value={description}
            onChangeText={setDescription}
            placeholder={tText("Detailed specifications, warranty, coverage info...")}
            multiline
          />
        </View>
        )}

        {/* Step 4: Variants */}
        {activeStep === 4 && (
        <View style={styles.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.variantSectionTitle}>{tText("Multi-Variant Options")}</Text>
              <Text style={styles.variantSectionSub}>
                {tText("Add different colors, dimensions, prices or finishes for this product")} </Text>
            </View>
            <TouchableOpacity
              style={[styles.toggleBtn, hasVariants && styles.toggleBtnActive]}
              onPress={() => setHasVariants(!hasVariants)}
            >
              <Text style={[styles.toggleBtnText, hasVariants && styles.toggleBtnTextActive]}>
                {hasVariants ? tText("ON") : tText("OFF")}
              </Text>
            </TouchableOpacity>
          </View>

          {hasVariants && (
            <View style={{ marginTop: 14 }}>
              {variants.map((v, idx) => {
                const activeHex = v.colorHex || resolveColorHex(v.color);
                return (
                  <View key={idx} style={styles.variantCard}>
                    <View style={styles.variantCardHeader}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={[styles.colorBubbleLive, { backgroundColor: activeHex }]} />
                        <Text style={styles.variantNum}>{tText("Variant #")}{idx + 1}</Text>
                      </View>
                      <TouchableOpacity onPress={() => handleRemoveVariant(idx)}>
                        <Trash2 size={14} color="#DC2626" />
                      </TouchableOpacity>
                    </View>

                    {/* Color Name with Real-Time Live Swatch Auto-Detection */}
                    <Text style={styles.variantLabel}>{tText("Color / Shade Name * (Auto Swatch)")}</Text>
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                      <View style={[styles.colorBubbleInput, { backgroundColor: activeHex }]} />
                      <TextInput
                        style={[styles.variantInput, { flex: 1 }]}
                        value={v.color}
                        onChangeText={(val) => handleUpdateVariant(idx, "color", val)}
                        placeholder={tText("e.g. Royal Blue, Teak, Charcoal, Alaska White...")}
                      />
                      <TouchableOpacity
                        style={styles.chooseSwatchBtn}
                        onPress={() => {
                          setColorPickerVariantIdx(idx);
                          setColorPickerOpen(true);
                        }}
                      >
                        <Palette size={13} color="#052A51" />
                        <Text style={styles.chooseSwatchBtnText}>{tText("Palette")}</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Dimensions, Thickness & Finish Dropdowns for Variant */}
                    <View style={[styles.twoCol, { marginTop: 8 }]}>
                      <View style={{ flex: 1.1 }}>
                        <Text style={styles.variantLabel}>{tText("Dimension")}</Text>
                        <TouchableOpacity
                          style={styles.variantDropdownBtn}
                          onPress={() => {
                            setDropdownType("variant_size");
                            setDropdownVariantIdx(idx);
                            setCustomOptionInput("");
                            setDropdownSearch("");
                          }}
                        >
                          <Text style={styles.variantDropdownText} numberOfLines={1}>
                            {v.size || "Select Size"}
                          </Text>
                          <ChevronDown size={14} color="#64748B" />
                        </TouchableOpacity>
                      </View>

                      <View style={{ flex: 0.9 }}>
                        <Text style={styles.variantLabel}>{tText("Thickness")}</Text>
                        <TouchableOpacity
                          style={styles.variantDropdownBtn}
                          onPress={() => {
                            setDropdownType("variant_thickness");
                            setDropdownVariantIdx(idx);
                            setCustomOptionInput("");
                            setDropdownSearch("");
                          }}
                        >
                          <Text style={styles.variantDropdownText} numberOfLines={1}>
                            {v.thickness || thickness || "Select"}
                          </Text>
                          <ChevronDown size={14} color="#64748B" />
                        </TouchableOpacity>
                      </View>

                      <View style={{ flex: 0.9 }}>
                        <Text style={styles.variantLabel}>{tText("Finish")}</Text>
                        <TouchableOpacity
                          style={styles.variantDropdownBtn}
                          onPress={() => {
                            setDropdownType("variant_finish");
                            setDropdownVariantIdx(idx);
                            setCustomOptionInput("");
                            setDropdownSearch("");
                          }}
                        >
                          <Text style={styles.variantDropdownText} numberOfLines={1}>
                            {v.finish || "Select Finish"}
                          </Text>
                          <ChevronDown size={14} color="#64748B" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Price & Stock */}
                    <View style={[styles.twoCol, { marginTop: 8 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.variantLabel}>{tText("Price /")} {unitOfSale.toUpperCase()} (₹)</Text>
                        <TextInput
                          style={styles.variantInput}
                          value={v.pricePerBox}
                          onChangeText={(val) => handleUpdateVariant(idx, "pricePerBox", val)}
                          keyboardType="decimal-pad"
                          placeholder="750"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.variantLabel}>{tText("Stock Quantity")}</Text>
                        <TextInput
                          style={styles.variantInput}
                          value={v.stockBoxes}
                          onChangeText={(val) => handleUpdateVariant(idx, "stockBoxes", val)}
                          keyboardType="number-pad"
                          placeholder="50"
                        />
                      </View>
                    </View>

                    {/* Variant Image Upload & URL */}
                    <Text style={[styles.variantLabel, { marginTop: 8 }]}>{tText("Variant Image URL / Upload")}</Text>
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                      <TextInput
                        style={[styles.variantInput, { flex: 1 }]}
                        value={v.image || ""}
                        onChangeText={(val) => handleUpdateVariant(idx, "image", val)}
                        placeholder="https://... (variant specific image)"
                      />
                      <TouchableOpacity
                        style={styles.uploadMiniBtn}
                        onPress={() => handlePickVariantImage(idx)}
                        disabled={uploading}
                      >
                        <Camera size={13} color="#052A51" />
                        <Text style={styles.uploadMiniBtnText}>{tText("Upload")}</Text>
                      </TouchableOpacity>
                    </View>
                    {v.image ? (
                      <View style={styles.variantImagePreview}>
                        <Image source={{ uri: v.image }} style={styles.variantImagePreviewImg} contentFit="cover" />
                      </View>
                    ) : null}
                  </View>
                );
              })}

              <TouchableOpacity style={styles.addVariantBtn} onPress={handleAddVariant}>
                <Plus size={14} color="#052A51" />
                <Text style={styles.addVariantBtnText}>{tText("+ Add Another Variant")}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        )}

        {/* Step navigation */}
        <View style={styles.stepNavRow}>
          <TouchableOpacity
            style={[styles.stepNavBack, activeStep === 1 && { opacity: 0.4 }]}
            onPress={() => goToStep(activeStep - 1)}
            disabled={activeStep === 1}
          >
            <ArrowLeft size={16} color="#052A51" />
            <Text style={styles.stepNavBackText}>{tText("Back")}</Text>
          </TouchableOpacity>
          {activeStep < 5 ? (
            <TouchableOpacity style={styles.stepNavNext} onPress={() => goToStep(activeStep + 1)}>
              <Text style={styles.submitBtnText}>{tText("Next")}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.stepNavNext, { backgroundColor: "#16A34A" }]}
              onPress={handleSubmit}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>{tText("Submit Product")}</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* UNIVERSAL REUSABLE DROPDOWN PICKER MODAL (WITH "+ ADD NEW" BUTTON) */}
      <Modal visible={dropdownType !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.dropdownModalBox}>
            <View style={styles.dropdownModalHeader}>
              <Text style={styles.dropdownModalTitle}>
                {dropdownType === "category"
                  ? tText("Select Category")
                  : dropdownType === "unit"
                  ? "Select Unit of Sale"
                  : dropdownType === "size" || dropdownType === "variant_size"
                  ? "Select Size / Dimension"
                  : dropdownType === "thickness" || dropdownType === "variant_thickness"
                  ? "Select Material Thickness"
                  : dropdownType === "finish" || dropdownType === "variant_finish"
                  ? "Select Surface Finish"
                  : dropdownType === "usage"
                  ? "Select Usage / Application"
                  : dropdownType === "look"
                  ? "Select Look / Pattern"
                  : "Select Material"}
              </Text>
              <TouchableOpacity onPress={() => setDropdownType(null)}>
                <X size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Inline Add New Option Box */}
            <View style={styles.addOptionInlineBox}>
              <TextInput
                style={styles.addOptionInput}
                value={customOptionInput}
                onChangeText={setCustomOptionInput}
                placeholder={`+ Add new ${dropdownType?.replace("variant_", "") || "item"}...`}
              />
              <TouchableOpacity style={styles.addOptionBtn} onPress={handleAddCustomOption}>
                <Plus size={14} color="#FFFFFF" />
                <Text style={styles.addOptionBtnText}>{tText("Add")}</Text>
              </TouchableOpacity>
            </View>

            {/* Search filter for long lists */}
            <View style={styles.dropdownSearchBox}>
              <Search size={14} color="#94A3B8" />
              <TextInput
                style={styles.dropdownSearchInput}
                value={dropdownSearch}
                onChangeText={setDropdownSearch}
                placeholder={tText("Type to filter...")}
              />
            </View>

            {/* Dimension Unit Filter Pills (feet, inch, mm, cm) */}
            {(dropdownType === "size" || dropdownType === "variant_size") && (
              <View style={{ flexDirection: "row", gap: 6, marginVertical: 6 }}>
                {(["all", "feet", "inch", "mm", "cm"] as const).map((unitTab) => {
                  const isSel = dimensionUnitFilter === unitTab;
                  return (
                    <TouchableOpacity
                      key={unitTab}
                      style={{
                        paddingVertical: 4,
                        paddingHorizontal: 9,
                        borderRadius: 8,
                        backgroundColor: isSel ? "#052A51" : "#F1F5F9",
                        borderWidth: 1,
                        borderColor: isSel ? "#052A51" : "#CBD5E1",
                      }}
                      onPress={() => setDimensionUnitFilter(unitTab)}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "800",
                          color: isSel ? "#FFFFFF" : "#475569",
                        }}
                      >
                        {unitTab === "all" ? tText("All Units") : unitTab}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* List of Options */}
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 4, paddingVertical: 4 }}>
              {dropdownType === "category" ? (
                categories
                  .filter((c: any) => c.name.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((cat: any) => {
                    const isSelected = categorySlug === cat.slug;
                    return (
                      <TouchableOpacity
                        key={cat.id || cat.slug}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          setCategorySlug(cat.slug);
                          setCategoryName(cat.name);
                          setCategoryId(cat.id);
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {cat.name}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "unit" ? (
                allUnits
                  .filter((u) => u.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((u) => {
                    const isSelected = unitOfSale === u;
                    return (
                      <TouchableOpacity
                        key={u}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          setUnitOfSale(u);
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {u.toUpperCase()}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "size" || dropdownType === "variant_size" ? (
                allSizes
                  .filter((s) => {
                    const matchesSearch = s.toLowerCase().includes(dropdownSearch.toLowerCase());
                    if (!matchesSearch) return false;
                    if (dimensionUnitFilter === "all") return true;
                    if (dimensionUnitFilter === "feet") return s.toLowerCase().includes("ft") || s.toLowerCase().includes("feet");
                    if (dimensionUnitFilter === "inch") return s.toLowerCase().includes("in") || s.toLowerCase().includes("inch");
                    if (dimensionUnitFilter === "mm") return s.toLowerCase().includes("mm");
                    if (dimensionUnitFilter === "cm") return s.toLowerCase().includes("cm");
                    return true;
                  })
                  .map((s) => {
                    const currentVal = dropdownType === "size" ? size : dropdownVariantIdx !== null ? variants[dropdownVariantIdx]?.size : "";
                    const isSelected = currentVal === s;
                    return (
                      <TouchableOpacity
                        key={s}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          if (dropdownType === "size") {
                            setSize(s);
                          } else if (dropdownVariantIdx !== null) {
                            handleUpdateVariant(dropdownVariantIdx, "size", s);
                          }
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {s}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "thickness" || dropdownType === "variant_thickness" ? (
                allThicknesses
                  .filter((thk) => thk.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((thk) => {
                    const currentVal = dropdownType === "thickness" ? thickness : dropdownVariantIdx !== null ? variants[dropdownVariantIdx]?.thickness : "";
                    const isSelected = currentVal === thk;
                    return (
                      <TouchableOpacity
                        key={thk}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          if (dropdownType === "thickness") {
                            setThickness(thk);
                          } else if (dropdownVariantIdx !== null) {
                            handleUpdateVariant(dropdownVariantIdx, "thickness", thk);
                          }
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {thk}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "finish" || dropdownType === "variant_finish" ? (
                allFinishes
                  .filter((f) => f.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((f) => {
                    const currentVal = dropdownType === "finish" ? finish : dropdownVariantIdx !== null ? variants[dropdownVariantIdx]?.finish : "";
                    const isSelected = currentVal === f;
                    return (
                      <TouchableOpacity
                        key={f}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          if (dropdownType === "finish") {
                            setFinish(f);
                          } else if (dropdownVariantIdx !== null) {
                            handleUpdateVariant(dropdownVariantIdx, "finish", f);
                          }
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {f}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "material" ? (
                allMaterials
                  .filter((m) => m.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((m) => {
                    const isSelected = material === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          setMaterial(m);
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {m}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "usage" ? (
                allUsages
                  .filter((u) => u.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((u) => {
                    const isSelected = usage === u;
                    return (
                      <TouchableOpacity
                        key={u}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          setUsage(u);
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {u}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : dropdownType === "look" ? (
                allLooks
                  .filter((l) => l.toLowerCase().includes(dropdownSearch.toLowerCase()))
                  .map((l) => {
                    const isSelected = look === l;
                    return (
                      <TouchableOpacity
                        key={l}
                        style={[styles.dropdownItemRow, isSelected && styles.dropdownItemRowSelected]}
                        onPress={() => {
                          setLook(l);
                          setDropdownType(null);
                        }}
                      >
                        <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                          {l}
                        </Text>
                        {isSelected && <Check size={16} color="#052A51" />}
                      </TouchableOpacity>
                    );
                  })
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Rich Color Palette Picker Modal (Solid, Dual Gradient & Spectrum Graph) */}
      <ColorPalettePickerModal
        visible={colorPickerOpen}
        onClose={() => {
          setColorPickerOpen(false);
          setColorPickerVariantIdx(null);
          setIsPrimaryColorPicker(false);
        }}
        onSelectColor={(colorName, colorHex) => {
          if (isPrimaryColorPicker) {
            handleTogglePrimaryColor(colorName);
          } else if (colorPickerVariantIdx !== null) {
            handleUpdateVariant(colorPickerVariantIdx, "color", colorName);
            handleUpdateVariant(colorPickerVariantIdx, "colorHex", colorHex);
          }
        }}
        currentColorName={
          isPrimaryColorPicker
            ? selectedColors[0] || ""
            : colorPickerVariantIdx !== null
            ? variants[colorPickerVariantIdx]?.color
            : ""
        }
        currentColorHex={
          isPrimaryColorPicker
            ? resolveColorHex(selectedColors[0] || "Alaska White")
            : colorPickerVariantIdx !== null
            ? variants[colorPickerVariantIdx]?.colorHex
            : "#F26522"
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stepSectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#052A51",
    marginBottom: 12,
  },
  stepNavRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    marginBottom: 24,
  },
  stepNavBack: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 18,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  stepNavBackText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#052A51",
  },
  stepNavNext: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#052A51",
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingTop: 50,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#052A51",
  },
  headerSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 60,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 6,
  },
  inputBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13,
    color: "#052A51",
  },
  dropdownSelectBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 44,
  },
  dropdownSelectText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#052A51",
  },
  twoCol: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  uploadMiniBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 4,
  },
  uploadMiniBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#052A51",
  },
  thumbWrapper: {
    position: "relative",
    marginRight: 10,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  thumbRemove: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#DC2626",
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  variantSectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#052A51",
  },
  variantSectionSub: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  toggleBtn: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  toggleBtnActive: {
    backgroundColor: "#16A34A",
  },
  toggleBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
  },
  toggleBtnTextActive: {
    color: "#FFFFFF",
  },
  variantCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 10,
    gap: 6,
  },
  variantCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  variantNum: {
    fontSize: 12,
    fontWeight: "800",
    color: "#052A51",
  },
  colorBubbleLive: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  colorBubbleInput: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
  },
  variantLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  variantInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    fontSize: 12,
    color: "#052A51",
  },
  chooseSwatchBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    gap: 4,
  },
  chooseSwatchBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#052A51",
  },
  variantDropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
  },
  variantDropdownText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#052A51",
    flex: 1,
  },
  variantImagePreview: {
    marginTop: 4,
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    height: 60,
    width: 90,
  },
  variantImagePreviewImg: {
    width: "100%",
    height: "100%",
  },
  addVariantBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
    marginTop: 4,
  },
  addVariantBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#052A51",
  },
  submitBtn: {
    backgroundColor: "#052A51",
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  dropdownModalBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    width: "100%",
    maxWidth: 400,
    ...SHADOWS.md,
    gap: 8,
  },
  dropdownModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 8,
  },
  dropdownModalTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#052A51",
  },
  addOptionInlineBox: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  addOptionInput: {
    flex: 1,
    fontSize: 12,
    paddingHorizontal: 8,
    color: "#052A51",
  },
  addOptionBtn: {
    backgroundColor: "#052A51",
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  addOptionBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  dropdownSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  dropdownSearchInput: {
    flex: 1,
    fontSize: 12,
    color: "#052A51",
  },
  dropdownItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  dropdownItemRowSelected: {
    backgroundColor: "#EFF6FF",
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  dropdownItemTextSelected: {
    fontWeight: "800",
    color: "#052A51",
  },
  colorCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  modeBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
    ...SHADOWS.sm,
  },
  modeBannerLive: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0",
  },
  modeBannerPending: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
  },
  modeBannerTitle: {
    fontSize: 12,
    fontWeight: "800",
  },
  modeBannerSub: {
    fontSize: 10.5,
    marginTop: 2,
    lineHeight: 14,
  },
  quickChip: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  quickChipActive: {
    backgroundColor: "#052A51",
    borderColor: "#052A51",
  },
  quickChipText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#475569",
  },
  quickChipTextActive: {
    color: "#FFFFFF",
  },
  completenessHeaderBar: {
    // Label row on top, progress track below it.
    flexDirection: "column",
    gap: 6,
    marginBottom: 6,
  },
  completenessLabelText: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "700",
  },
  completenessScoreText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#052A51",
  },
  completenessBarTrack: {
    height: 4,
    backgroundColor: "#E2E8F0",
    borderRadius: 2,
    overflow: "hidden",
  },
  completenessBarFill: {
    height: "100%",
    backgroundColor: "#F26522",
    borderRadius: 2,
  },
  stepperContainer: {
    marginTop: 10,
    marginBottom: 8,
  },
  stepperScroll: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  stepTab: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
  },
  stepTabActive: {
    backgroundColor: "#052A51",
    borderColor: "#052A51",
  },
  stepTabDone: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  stepNumBubble: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumBubbleActive: {
    backgroundColor: "#F26522",
  },
  stepNumBubbleDone: {
    backgroundColor: "#10B981",
  },
  stepNumText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#334155",
  },
  stepTabText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  stepTabTextActive: {
    color: "#FFFFFF",
  },
  stepTabTextDone: {
    color: "#1E3A8A",
  },
  marginBanner: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marginBannerGood: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  marginBannerLow: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  marginBannerText: {
    fontSize: 11,
    fontWeight: "800",
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  chipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
  },
});