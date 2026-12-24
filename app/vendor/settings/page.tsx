"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useVendorAuth } from "@/lib/vendor-auth";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import {
  getVendorProfile,
  updateVendorProfile,
  updateVendorBankDetails,
  updateVendorKycDocuments,
  updateVendorDeliverySettings,
  changeVendorPassword,
  getVendorDeliverySlotsConfig,
  updateVendorDeliverySlotsConfig,
} from "@/lib/actions/vendor";
import {
  MASTER_DELIVERY_SLOTS,
  DEFAULT_DELIVERY_SLOTS,
  formatSlotLabel,
  sanitizeDeliverySlots,
  DeliverySlotDefinition,
} from "@/lib/delivery-slots";
import { getCategories } from "@/lib/actions/categories";
import type { Category } from "@/lib/data/categories";
import { Clock, LocateFixed, Lock, MapPin, Plus, RotateCcw, ShieldCheck, Upload, X } from "lucide-react";
import { toast } from "sonner";
import WebMapPickerModal, { WebPickedLocation } from "@/components/maps/WebMapPickerModal";

export default function VendorSettingsPage() {
  const { setVendor } = useVendorAuth();
  const { vendor, isWorkspace } = useEffectiveVendor();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "shop";

  const [activeTab, setActiveTab] = useState<"shop" | "kyc" | "bank" | "shipping" | "security">(
    (initialTab as any) || "shop"
  );

  // Links such as "Add bank account" open their own tab, also when this page is already open.
  const wantedTab = searchParams.get("tab");
  useEffect(() => {
    if (wantedTab) setActiveTab(wantedTab as typeof activeTab);
  }, [wantedTab]);

  const [loading, setLoading] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Shop Profile Data
  const [shopData, setShopData] = useState<{
    businessName: string;
    contactEmail: string;
    contactPhone: string;
    businessAddress: string;
    category: string;
    description: string;
    logo: string;
    shopPhotoUrl: string;
    latitude?: number | null;
    longitude?: number | null;
  }>({
    businessName: "",
    contactEmail: "",
    contactPhone: "",
    businessAddress: "",
    category: "General",
    description: "",
    logo: "",
    shopPhotoUrl: "",
    latitude: null,
    longitude: null,
  });

  // Map & Location Picker States
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);

  // Dynamic Catalog Categories & Pin Preference
  const [categories, setCategories] = useState<Category[]>([]);
  const [isCategoryPinnedThis, setIsCategoryPinnedThis] = useState<boolean>(false);

  // Delivery & Shipping Data
  const [shippingData, setShippingData] = useState<{
    deliveryMethod: "self" | "platform";
    deliveryFeeEnabled: boolean;
    customDeliveryFee: string;
    freeDeliveryThreshold: string;
  }>({
    deliveryMethod: "self",
    deliveryFeeEnabled: true,
    customDeliveryFee: "",
    freeDeliveryThreshold: "",
  });

  // KYC Legal Documents Data
  const [kycData, setKycData] = useState({
    panNumber: "",
    panDocUrl: "",
    aadharNumber: "",
    aadharDocUrl: "",
    gstNumber: "",
    gstDocUrl: "",
    chequeDocUrl: "",
    tradeLicenseDocUrl: "",
    kycStatus: "pending",
    kycNotes: "",
  });

  // Bank Data
  const [bankData, setBankData] = useState({
    bankAccountHolder: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfscCode: "",
    bankUpiId: "",
  });

  // Password Data
  const [passwordData, setPasswordData] = useState({
    newPassword: "",
    confirmPassword: "",
  });

  // Delivery Slots Data
  const [vendorSlots, setVendorSlots] = useState<DeliverySlotDefinition[]>(DEFAULT_DELIVERY_SLOTS);
  const [isCustomSlotsEnabled, setIsCustomSlotsEnabled] = useState(false);
  const [savingSlots, setSavingSlots] = useState(false);
  const [customStartHour, setCustomStartHour] = useState(10);
  const [customEndHour, setCustomEndHour] = useState(12);

  useEffect(() => {
    if (vendor?.id) {
      getVendorDeliverySlotsConfig(vendor.id).then((slotConfig) => {
        if (slotConfig) {
          setVendorSlots(slotConfig.activeSlots || DEFAULT_DELIVERY_SLOTS);
          setIsCustomSlotsEnabled(slotConfig.isCustom);
        }
      });
      getVendorProfile(vendor.id).then((v: any) => {
        if (v) {
          setShopData({
            businessName: v.businessName || "",
            contactEmail: v.contactEmail || "",
            contactPhone: v.contactPhone || "",
            businessAddress: v.businessAddress || "",
            category: v.category || "General",
            description: v.description || "",
            logo: v.logo || "",
            shopPhotoUrl: v.shopPhotoUrl || "",
            latitude: v.latitude != null ? Number(v.latitude) : null,
            longitude: v.longitude != null ? Number(v.longitude) : null,
          });
          setShippingData({
            deliveryMethod: (v.deliveryMethod === "platform" ? "platform" : "self") as "self" | "platform",
            deliveryFeeEnabled: v.deliveryFeeEnabled !== false,
            customDeliveryFee: v.customDeliveryFee != null ? String(v.customDeliveryFee) : "",
            freeDeliveryThreshold: v.freeDeliveryThreshold != null ? String(v.freeDeliveryThreshold) : "",
          });
          setKycData({
            panNumber: v.panNumber || "",
            panDocUrl: v.panDocUrl || "",
            aadharNumber: v.aadharNumber || "",
            aadharDocUrl: v.aadharDocUrl || "",
            gstNumber: v.gstNumber || "",
            gstDocUrl: v.gstDocUrl || "",
            chequeDocUrl: v.chequeDocUrl || "",
            tradeLicenseDocUrl: v.tradeLicenseDocUrl || "",
            kycStatus: v.kycStatus || "pending",
            kycNotes: v.kycNotes || "",
          });
          setBankData({
            bankAccountHolder: v.bankAccountHolder || "",
            bankName: v.bankName || "",
            bankAccountNumber: v.bankAccountNumber || "",
            bankIfscCode: v.bankIfscCode || "",
            bankUpiId: v.bankUpiId || "",
          });
        }
      });
    }
  }, [vendor?.id]);

  // Load master catalog categories
  useEffect(() => {
    getCategories().then((cats) => {
      if (cats && cats.length > 0) {
        setCategories(cats);
      }
    });
  }, []);

  // Sync Pinned Category Preference
  useEffect(() => {
    try {
      const pref =
        localStorage.getItem("intrihub_vendor_pinned_pref") ||
        localStorage.getItem("intrihub_vendor_upload_pref") ||
        (vendor?.id ? localStorage.getItem(`intrihub_pinned_category_${vendor.id}`) : null);
      if (pref) {
        const parsed = JSON.parse(pref);
        const currentCat = shopData.category || "General";
        if (
          parsed.categoryName?.toLowerCase() === currentCat.toLowerCase() ||
          parsed.categoryId === currentCat
        ) {
          setIsCategoryPinnedThis(true);
        } else {
          setIsCategoryPinnedThis(false);
        }
      } else {
        setIsCategoryPinnedThis(false);
      }
    } catch {}
  }, [shopData.category, vendor?.id]);

  const handleTogglePinVendorCategory = () => {
    const currentCatName = shopData.category || "General";
    const matchedCat = categories.find(
      (c) =>
        c.name.toLowerCase() === currentCatName.toLowerCase() ||
        c.id === currentCatName ||
        c.slug === currentCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
    );
    const catId = matchedCat?.id || currentCatName;
    const catSlug = matchedCat?.slug || currentCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    if (isCategoryPinnedThis) {
      localStorage.removeItem("intrihub_vendor_pinned_pref");
      localStorage.removeItem("intrihub_vendor_upload_pref");
      if (vendor?.id) {
        localStorage.removeItem(`intrihub_pinned_category_${vendor.id}`);
      }
      setIsCategoryPinnedThis(false);
      toast.success("New items will not start with a category");
    } else {
      const payload = {
        categoryId: catId,
        categoryName: matchedCat?.name || currentCatName,
        categorySlug: catSlug,
        vendorId: vendor?.id || "",
        pinnedAt: new Date().toISOString(),
      };
      localStorage.setItem("intrihub_vendor_pinned_pref", JSON.stringify(payload));
      localStorage.setItem("intrihub_vendor_upload_pref", JSON.stringify(payload));
      if (vendor?.id) {
        localStorage.setItem(`intrihub_pinned_category_${vendor.id}`, JSON.stringify(payload));
      }
      setIsCategoryPinnedThis(true);
      toast.success(`New items will start in ${matchedCat?.name || currentCatName}`);
    }
  };

  // Generic File Upload Handler
  const handleFileUpload = async (file: File, targetField: string) => {
    try {
      setUploadingField(targetField);
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (data.success && data.url) {
        if (targetField === "shopPhotoUrl" || targetField === "logo") {
          setShopData((prev) => ({ ...prev, [targetField]: data.url }));
        } else {
          setKycData((prev) => ({ ...prev, [targetField]: data.url }));
        }
        toast.success("Photo added. Press save to finish.");
      } else {
        toast.error(data.error || "Upload failed");
      }
    } catch (e: any) {
      console.error("Upload error:", e);
      toast.error("Failed to upload file");
    } finally {
      setUploadingField(null);
    }
  };

  // Auto-Detect Current GPS Coordinates (Browser Geolocation)
  const handleAutoDetectGPS = async () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      toast.error("Your browser cannot find your location. Choose it on the map.");
      return;
    }
    setIsDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`/api/geo/reverse-geocode?lat=${latitude}&lng=${longitude}`);
          const data = await res.json();
          const address = data?.address || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
          setShopData((prev) => ({
            ...prev,
            businessAddress: address,
            latitude,
            longitude,
          }));
          toast.success("Location found. Press save to finish.");
        } catch {
          setShopData((prev) => ({
            ...prev,
            latitude,
            longitude,
          }));
          toast.success("Location found. Press save to finish.");
        } finally {
          setIsDetectingLocation(false);
        }
      },
      (err) => {
        setIsDetectingLocation(false);
        console.warn("Geolocation error:", err);
        toast.error("Allow location in your browser, or choose it on the map.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Confirm Location from Interactive WebMapPickerModal
  const handleLocationPicked = (loc: WebPickedLocation) => {
    setShopData((prev) => ({
      ...prev,
      businessAddress: loc.formattedAddress || prev.businessAddress,
      latitude: loc.latitude,
      longitude: loc.longitude,
    }));
    setIsMapModalOpen(false);
    toast.success("Location set. Press save to finish.");
  };

  // 1. Submit Shop Profile
  const handleShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.id) return;

    setLoading(true);
    const res = await updateVendorProfile(vendor.id, shopData);
    setLoading(false);

    if (res.success && res.vendor) {
      toast.success("Saved");
      if (isCategoryPinnedThis) {
        const currentCatName = shopData.category || "General";
        const matchedCat = categories.find(
          (c) => c.name.toLowerCase() === currentCatName.toLowerCase() || c.id === currentCatName
        );
        const payload = {
          categoryId: matchedCat?.id || currentCatName,
          categoryName: matchedCat?.name || currentCatName,
          categorySlug: matchedCat?.slug || currentCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          vendorId: vendor.id,
          pinnedAt: new Date().toISOString(),
        };
        localStorage.setItem("intrihub_vendor_pinned_pref", JSON.stringify(payload));
        localStorage.setItem("intrihub_vendor_upload_pref", JSON.stringify(payload));
        localStorage.setItem(`intrihub_pinned_category_${vendor.id}`, JSON.stringify(payload));
      }
      if (vendor?.id && setVendor) {
        setVendor({
          ...(vendor as any),
          id: vendor.id,
          businessName: res.vendor.businessName,
          contactEmail: res.vendor.contactEmail,
          contactPhone: res.vendor.contactPhone,
          category: (res.vendor as any).category,
        });
      }
    } else {
      toast.error(res.error || "Failed to update shop details");
    }
  };

  // 2. Submit KYC Legal Documents
  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.id) return;

    if (!kycData.panNumber && !kycData.panDocUrl) {
      toast.error("Add your PAN number or its photo");
      return;
    }
    if (!kycData.aadharNumber && !kycData.aadharDocUrl) {
      toast.error("Add your Aadhaar number or its photo");
      return;
    }

    setLoading(true);
    const res = await updateVendorKycDocuments(vendor.id, kycData);
    setLoading(false);

    if (res.success) {
      toast.success("Papers sent. We will check them soon.");
      setKycData((prev) => ({ ...prev, kycStatus: "submitted" }));
    } else {
      toast.error(res.error || "Failed to submit KYC documents");
    }
  };

  // 3. Submit Bank Details
  const handleBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.id) return;

    if (bankData.bankAccountNumber && bankData.bankAccountNumber.length < 6) {
      toast.error("Check the account number");
      return;
    }
    if (bankData.bankIfscCode && bankData.bankIfscCode.length < 5) {
      toast.error("Check the IFSC code");
      return;
    }

    setLoading(true);
    const res = await updateVendorBankDetails(vendor.id, bankData);
    setLoading(false);

    if (res.success) {
      toast.success("Saved");
    } else {
      toast.error(res.error || "Failed to update bank details");
    }
  };

  // 3b. Submit Delivery & Shipping Settings
  const handleShippingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.id) return;

    setLoading(true);
    const res = await updateVendorDeliverySettings(vendor.id, {
      deliveryMethod: shippingData.deliveryMethod,
      deliveryFeeEnabled: shippingData.deliveryFeeEnabled,
      customDeliveryFee: shippingData.customDeliveryFee !== "" ? Number(shippingData.customDeliveryFee) : null,
      freeDeliveryThreshold: shippingData.freeDeliveryThreshold !== "" ? Number(shippingData.freeDeliveryThreshold) : null,
    });
    setLoading(false);

    if (res.success) {
      toast.success("Saved");
    } else {
      toast.error(res.error || "Failed to update delivery settings");
    }
  };

  // 3c. Vendor Delivery Time Slots Handlers
  const handleToggleVendorSlot = (slot: DeliverySlotDefinition) => {
    if (!isCustomSlotsEnabled) {
      setIsCustomSlotsEnabled(true);
    }
    const exists = vendorSlots.some((s) => s.id === slot.id);
    if (exists) {
      if (vendorSlots.length <= 1) {
        toast.error("Keep at least one delivery time");
        return;
      }
      setVendorSlots(vendorSlots.filter((s) => s.id !== slot.id));
    } else {
      setVendorSlots([...vendorSlots, slot].sort((a, b) => a.startHour - b.startHour));
    }
  };

  const handleAddCustomVendorSlot = () => {
    if (customStartHour >= customEndHour) {
      toast.error("The end time must be after the start time");
      return;
    }
    if (!isCustomSlotsEnabled) {
      setIsCustomSlotsEnabled(true);
    }
    const pad = (n: number) => (n < 10 ? "0" + n : String(n));
    const slotId = `${pad(customStartHour)}-${pad(customEndHour)}`;
    if (vendorSlots.some((s) => s.id === slotId)) {
      toast.error("This time is already added");
      return;
    }
    const label = formatSlotLabel(customStartHour, customEndHour);
    const newSlot: DeliverySlotDefinition = {
      id: slotId,
      startHour: customStartHour,
      endHour: customEndHour,
      label,
    };
    setVendorSlots([...vendorSlots, newSlot].sort((a, b) => a.startHour - b.startHour));
    void label;
  };

  const handleRemoveVendorSlot = (slotId: string) => {
    if (vendorSlots.length <= 1) {
      toast.error("Keep at least one delivery time");
      return;
    }
    setVendorSlots(vendorSlots.filter((s) => s.id !== slotId));
  };

  const handleResetVendorSlots = async () => {
    if (!vendor?.id) return;
    setSavingSlots(true);
    const res = await updateVendorDeliverySlotsConfig(vendor.id, null);
    setSavingSlots(false);
    if (res.success) {
      setIsCustomSlotsEnabled(false);
      setVendorSlots(res.slots || DEFAULT_DELIVERY_SLOTS);
      toast.success("Back to the usual times");
    } else {
      toast.error(res.error || "Failed to reset delivery slots");
    }
  };

  const handleSaveVendorSlots = async () => {
    if (!vendor?.id) return;
    if (vendorSlots.length === 0) {
      toast.error("Keep at least one delivery time");
      return;
    }
    setSavingSlots(true);
    const res = await updateVendorDeliverySlotsConfig(vendor.id, isCustomSlotsEnabled ? vendorSlots : null);
    setSavingSlots(false);
    if (res.success) {
      toast.success("Saved");
    } else {
      toast.error(res.error || "Failed to save delivery slots");
    }
  };

  // 4. Submit Password Change
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor?.ownerId) return;

    if (passwordData.newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    const res = await changeVendorPassword(vendor.ownerId, passwordData.newPassword);
    setLoading(false);

    if (res.success) {
      toast.success(res.message);
      setPasswordData({ newPassword: "", confirmPassword: "" });
    } else {
      toast.error(res.error || "Failed to change password");
    }
  };

  const papers = kycData.kycStatus === "verified" ? { tone: "ok", text: "Papers checked" }
    : kycData.kycStatus === "submitted" ? { tone: "", text: "Papers being checked" }
    : kycData.kycStatus === "rejected" ? { tone: "bad", text: "Send papers again" }
    : { tone: "wait", text: "Papers needed" };
  const saving = loading ? "Saving" : null;
  const locked = isWorkspace ? <p className="v-note"><Lock size={18} /> Only the shop owner can change this.</p> : null;
  const paper = (field: "panDocUrl" | "aadharDocUrl" | "gstDocUrl" | "chequeDocUrl" | "tradeLicenseDocUrl", label: string) => (
    <div className="v-file">
      <span>{label}</span>
      {kycData[field] && <a className="v-link" href={kycData[field]} target="_blank" rel="noreferrer">View</a>}
      <label className="v-btn small">
        <Upload size={16} /> {uploadingField === field ? "Adding" : kycData[field] ? "Change" : "Add photo"}
        <input type="file" accept="image/*,.pdf" className="sr-only" disabled={uploadingField !== null || isWorkspace} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) void handleFileUpload(x, field); }} />
      </label>
    </div>
  );
  const hour = (h: number) => formatSlotLabel(h, h + 1).split(/\s*[-–]\s*/)[0];

  return (
    <div className="v-gap">
      <div className="v-top"><h1>Shop</h1><span className={`v-pill ${papers.tone}`}>{papers.tone === "ok" ? <ShieldCheck size={16} /> : <Clock size={16} />}{papers.text}</span></div>
      <div className="v-chips">
        {([["shop", "Shop details"], ["shipping", "Delivery"], ["kyc", "Papers"], ["bank", "Bank account"], ["security", "Password"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={activeTab === id} onClick={() => setActiveTab(id)}>{label}</button>
        ))}
      </div>

      {activeTab === "shop" && (
        <form onSubmit={handleShopSubmit} className="v-card v-pad v-gap">
          {locked}
          <div className="v-form">
            <div className="v-photo">
              {shopData.shopPhotoUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={shopData.shopPhotoUrl} alt="Your shop" />
                : <span>{(shopData.businessName || "S").charAt(0).toUpperCase()}</span>}
              <div>
                <b>Shop photo</b>
                <div className="v-row">
                  <label className="v-btn small">
                    <Upload size={16} /> {uploadingField === "shopPhotoUrl" ? "Adding" : shopData.shopPhotoUrl ? "Change" : "Add photo"}
                    <input type="file" accept="image/*" className="sr-only" disabled={uploadingField !== null || isWorkspace} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) void handleFileUpload(x, "shopPhotoUrl"); }} />
                  </label>
                  {shopData.shopPhotoUrl && !isWorkspace && <button type="button" className="v-btn small red" onClick={() => setShopData((p) => ({ ...p, shopPhotoUrl: "" }))}>Remove</button>}
                </div>
              </div>
            </div>
            <label className="v-field">Shop name<input required disabled={isWorkspace} value={shopData.businessName} onChange={(e) => setShopData({ ...shopData, businessName: e.target.value })} /></label>
            <div>
              <label className="v-field">What you mostly sell
                <select disabled={isWorkspace} value={shopData.category} onChange={(e) => setShopData({ ...shopData, category: e.target.value })}>
                  <option value="General">Many categories</option>
                  {shopData.category !== "General" && !categories.some((c) => c.name === shopData.category) && <option value={shopData.category}>{shopData.category}</option>}
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </label>
              {shopData.category !== "General" && <label className="v-check"><input type="checkbox" checked={isCategoryPinnedThis} onChange={handleTogglePinVendorCategory} /> Start new items in this category</label>}
            </div>
            <label className="v-field">Mobile number<input readOnly value={shopData.contactPhone} /><small>You log in with this. To change it, call IntriHub.</small></label>
            <label className="v-field">Email<input readOnly value={shopData.contactEmail} /><small>You log in with this. To change it, call IntriHub.</small></label>
            <div className="wide">
              <label className="v-field">Shop address<textarea rows={2} disabled={isWorkspace} value={shopData.businessAddress} onChange={(e) => setShopData({ ...shopData, businessAddress: e.target.value })} /></label>
              {!isWorkspace && (
                <div className="v-row mt-3">
                  <button type="button" className="v-btn small" onClick={handleAutoDetectGPS} disabled={isDetectingLocation}><LocateFixed size={16} /> {isDetectingLocation ? "Finding" : "I am at the shop now"}</button>
                  <button type="button" className="v-btn small" onClick={() => setIsMapModalOpen(true)}><MapPin size={16} /> Choose on map</button>
                  {shopData.latitude != null && shopData.longitude != null && <span className="v-pill ok">Location set</span>}
                </div>
              )}
            </div>
            <label className="v-field wide">About your shop<textarea rows={3} disabled={isWorkspace} value={shopData.description} onChange={(e) => setShopData({ ...shopData, description: e.target.value })} /></label>
          </div>
          {!isWorkspace && <button type="submit" className="v-btn main" disabled={loading || uploadingField !== null}>{saving || "Save"}</button>}
        </form>
      )}

      {activeTab === "shipping" && (
        <>
          <form onSubmit={handleShippingSubmit} className="v-card v-pad v-gap">
            <h2>Who delivers</h2>
            <div className="v-pick">
              {([["self", "We deliver", "Your shop takes the order to the customer."], ["platform", "IntriHub delivers", "We collect it from your shop."]] as const).map(([id, name, text]) => (
                <label key={id}><input type="radio" name="deliveryMethod" checked={shippingData.deliveryMethod === id} onChange={() => setShippingData((p) => ({ ...p, deliveryMethod: id }))} /><span><b>{name}</b>{text}</span></label>
              ))}
            </div>
            <label className="v-check"><input type="checkbox" checked={shippingData.deliveryFeeEnabled} onChange={(e) => setShippingData((p) => ({ ...p, deliveryFeeEnabled: e.target.checked }))} /> Customers pay for delivery</label>
            {shippingData.deliveryFeeEnabled && (
              <div className="v-form">
                <label className="v-field">Delivery charge (₹)<input type="number" min="0" step="1" value={shippingData.customDeliveryFee} onChange={(e) => setShippingData((p) => ({ ...p, customDeliveryFee: e.target.value }))} /><small>Leave empty for IntriHub's usual charge.</small></label>
                <label className="v-field">Free for orders above (₹)<input type="number" min="0" step="1" value={shippingData.freeDeliveryThreshold} onChange={(e) => setShippingData((p) => ({ ...p, freeDeliveryThreshold: e.target.value }))} /><small>Leave empty for IntriHub's usual limit.</small></label>
              </div>
            )}
            <button type="submit" className="v-btn main" disabled={loading}>{saving || "Save"}</button>
          </form>

          <section className="v-card v-pad v-gap">
            <h2>Delivery times</h2>
            <label className="v-check"><input type="checkbox" checked={isCustomSlotsEnabled} onChange={(e) => setIsCustomSlotsEnabled(e.target.checked)} /> Choose my own times</label>
            {isCustomSlotsEnabled ? (
              <>
                <div className="v-chips wrap">
                  {[...MASTER_DELIVERY_SLOTS, ...vendorSlots.filter((x) => !MASTER_DELIVERY_SLOTS.some((m) => m.id === x.id))].map((slot) => {
                    const on = vendorSlots.some((x) => x.id === slot.id);
                    return <button key={slot.id} type="button" aria-pressed={on} onClick={() => handleToggleVendorSlot(slot)}>{slot.label}</button>;
                  })}
                </div>
                <div className="v-row">
                  <label className="v-field">From<select value={customStartHour} onChange={(e) => { const h = Number(e.target.value); setCustomStartHour(h); if (customEndHour <= h) setCustomEndHour(Math.min(24, h + 2)); }}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{hour(i)}</option>)}</select></label>
                  <label className="v-field">To<select value={customEndHour} onChange={(e) => setCustomEndHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, i) => i + 1).map((h) => <option key={h} value={h} disabled={h <= customStartHour}>{hour(h)}</option>)}</select></label>
                  <button type="button" className="v-btn self-end" onClick={handleAddCustomVendorSlot}><Plus size={17} /> Add time</button>
                </div>
              </>
            ) : <p className="text-[#5b6b82]">Customers see the usual times, 10 am to 10 pm.</p>}
            <div className="v-row">
              <button type="button" className="v-btn main" disabled={savingSlots} onClick={handleSaveVendorSlots}>{savingSlots ? "Saving" : "Save times"}</button>
              {isCustomSlotsEnabled && <button type="button" className="v-btn" disabled={savingSlots} onClick={handleResetVendorSlots}><RotateCcw size={16} /> Usual times</button>}
            </div>
          </section>
        </>
      )}

      {activeTab === "kyc" && (
        <form onSubmit={handleKycSubmit} className="v-card v-pad v-gap">
          {locked}
          {kycData.kycStatus === "rejected" && kycData.kycNotes && <p className="v-note"><X size={18} /> {kycData.kycNotes}</p>}
          <p className="text-[#5b6b82]">We check these before your first payout. PAN and Aadhaar are needed, the rest is optional.</p>
          <div className="v-form">
            <div><label className="v-field">PAN number<input maxLength={10} disabled={isWorkspace} value={kycData.panNumber} onChange={(e) => setKycData({ ...kycData, panNumber: e.target.value.toUpperCase() })} /></label>{paper("panDocUrl", "PAN photo")}</div>
            <div><label className="v-field">Aadhaar number<input inputMode="numeric" maxLength={14} disabled={isWorkspace} value={kycData.aadharNumber} onChange={(e) => setKycData({ ...kycData, aadharNumber: e.target.value })} /></label>{paper("aadharDocUrl", "Aadhaar photo")}</div>
            <div><label className="v-field">GST number<input maxLength={15} disabled={isWorkspace} value={kycData.gstNumber} onChange={(e) => setKycData({ ...kycData, gstNumber: e.target.value.toUpperCase() })} /></label>{paper("gstDocUrl", "GST certificate")}</div>
            <div className="self-end">{paper("chequeDocUrl", "Cancelled cheque")}{paper("tradeLicenseDocUrl", "Trade licence")}</div>
          </div>
          {!isWorkspace && <button type="submit" className="v-btn main" disabled={loading || uploadingField !== null}>{loading ? "Sending" : "Send for checking"}</button>}
        </form>
      )}

      {activeTab === "bank" && (
        <form onSubmit={handleBankSubmit} className="v-card v-pad v-gap">
          {locked}
          <p className="text-[#5b6b82]">Your payouts are sent here.</p>
          <div className="v-form">
            {([["bankAccountHolder", "Name on the account"], ["bankName", "Bank"], ["bankAccountNumber", "Account number"], ["bankIfscCode", "IFSC code"], ["bankUpiId", "UPI ID (optional)"]] as const).map(([key, label]) => (
              <label key={key} className="v-field">{label}<input disabled={isWorkspace} autoComplete="off" inputMode={key === "bankAccountNumber" ? "numeric" : undefined} maxLength={key === "bankIfscCode" ? 11 : undefined} value={bankData[key]} onChange={(e) => setBankData({ ...bankData, [key]: key === "bankIfscCode" ? e.target.value.toUpperCase() : e.target.value })} /></label>
            ))}
          </div>
          {!isWorkspace && <button type="submit" className="v-btn main" disabled={loading}>{saving || "Save"}</button>}
        </form>
      )}

      {activeTab === "security" && (
        <form onSubmit={handlePasswordSubmit} className="v-card v-pad v-gap max-w-[520px]">
          {locked}
          <label className="v-field">New password<input type="password" autoComplete="new-password" required disabled={isWorkspace} value={passwordData.newPassword} onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })} /></label>
          <label className="v-field">Type it again<input type="password" autoComplete="new-password" required disabled={isWorkspace} value={passwordData.confirmPassword} onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })} /></label>
          {!isWorkspace && <button type="submit" className="v-btn main" disabled={loading}>{saving || "Change password"}</button>}
        </form>
      )}

      <WebMapPickerModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        initialLat={shopData.latitude || 12.9716}
        initialLng={shopData.longitude || 77.5946}
        onConfirmLocation={handleLocationPicked}
      />
    </div>
  );
}
