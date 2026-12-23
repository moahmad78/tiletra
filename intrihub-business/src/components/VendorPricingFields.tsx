import React, { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import {
  DEFAULT_MARGIN_PCT,
  rateFromTargetPrice,
  validateVendorPricing,
} from "../utils/pricing";
import { useTranslation } from "../store/i18nStore";

interface VendorPricingFieldsProps {
  vendorRate: string;
  mrp: string;
  marginPct?: number;
  unitLabel?: string;
  onChangeVendorRate: (val: string) => void;
  onChangeMrp: (val: string) => void;
  onValidityChange?: (isValid: boolean) => void;
}

export default function VendorPricingFields({
  vendorRate,
  mrp,
  marginPct = DEFAULT_MARGIN_PCT,
  unitLabel = "unit",
  onChangeVendorRate,
  onChangeMrp,
  onValidityChange,
}: VendorPricingFieldsProps) {
  const { tText } = useTranslation();
  const [rateTouched, setRateTouched] = useState(false);
  const [mrpTouched, setMrpTouched] = useState(false);
  // What the vendor is typing in Customer Price; null while they are not editing it.
  const [customerInput, setCustomerInput] = useState<string | null>(null);

  useEffect(() => {
    if (!vendorRate) return;
    const t = setTimeout(() => setRateTouched(true), 300);
    return () => clearTimeout(t);
  }, [vendorRate]);

  useEffect(() => {
    if (!mrp) return;
    const t = setTimeout(() => setMrpTouched(true), 300);
    return () => clearTimeout(t);
  }, [mrp]);

  const result = validateVendorPricing({ vendorRate, mrp, marginPct });

  useEffect(() => {
    onValidityChange?.(result.valid);
  }, [result.valid, onValidityChange]);

  const showRateRed = Boolean(rateTouched && result.rateError);
  const showMrpRed = Boolean(mrpTouched && result.mrpError);

  // Customer price typed: work the vendor rate back with the same commission %.
  const handleCustomerPriceChange = (val: string) => {
    setCustomerInput(val);
    const targetNum = Number(val);
    if (!val || !Number.isFinite(targetNum) || targetNum <= 0) {
      onChangeVendorRate("");
      return;
    }
    const computedRate = rateFromTargetPrice(targetNum, marginPct);
    onChangeVendorRate(computedRate > 0 ? String(computedRate) : "");
    setRateTouched(true);
  };

  const customerValue =
    customerInput !== null ? customerInput : result.sellingPrice > 0 ? String(result.sellingPrice) : "";

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{tText("Pricing Setup")}</Text>
        <Text style={styles.commissionChip}>
          {tText("IntriHub commission")}: {marginPct}%
        </Text>
      </View>
      <Text style={styles.subtitle}>
        {tText("Enter Your Rate or the Customer Price — the other fills in automatically.")}
      </Text>

      {/* Input 1: Your Rate */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{tText("Your Rate (₹) *")}</Text>
        <TextInput
          style={[
            styles.input,
            showRateRed ? styles.inputError : result.valid ? styles.inputValid : null,
          ]}
          value={vendorRate}
          onChangeText={onChangeVendorRate}
          onBlur={() => setRateTouched(true)}
          keyboardType="decimal-pad"
          placeholder="e.g. 900"
        />
        {showRateRed ? (
          <View style={styles.errorRow}>
            <Text style={styles.errorText}>{result.rateError}</Text>
            {result.maxVendorRate > 0 && result.vendorRate > result.maxVendorRate && (
              <TouchableOpacity
                style={styles.quickFixBtn}
                onPress={() => {
                  onChangeVendorRate(String(result.maxVendorRate));
                  setRateTouched(true);
                }}
              >
                <Text style={styles.quickFixText}>
                  {tText("Use ₹")}{result.maxVendorRate.toLocaleString("en-IN")}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : result.valid ? (
          <Text style={styles.validHint}>
            {tText("✓ Customer Price: ₹")}{result.sellingPrice.toLocaleString("en-IN")}
            {result.discountPercent > 0 ? ` (${result.discountPercent}% OFF)` : ""}
          </Text>
        ) : null}
      </View>

      {/* Input 2: Customer Price (two-way with Your Rate) */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{tText("Customer Price (₹)")}</Text>
        <TextInput
          style={styles.input}
          value={customerValue}
          onChangeText={handleCustomerPriceChange}
          onFocus={() => setCustomerInput(customerValue)}
          onBlur={() => setCustomerInput(null)}
          keyboardType="number-pad"
          placeholder="e.g. 1000"
        />
        <Text style={styles.subtitle}>
          {customerInput !== null && result.sellingPrice > 0 && Number(customerInput) !== result.sellingPrice
            ? `${tText("Rounded to ₹")}${result.sellingPrice.toLocaleString("en-IN")}`
            : tText("Price the customer pays.")}
        </Text>
      </View>

      {/* Input 3: Company MRP */}
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{tText("Company MRP (₹) *")}</Text>
        <TextInput
          style={[
            styles.input,
            showMrpRed ? styles.inputError : result.valid ? styles.inputValid : null,
          ]}
          value={mrp}
          onChangeText={onChangeMrp}
          onBlur={() => setMrpTouched(true)}
          keyboardType="decimal-pad"
          placeholder="e.g. 1200"
        />
        {showMrpRed && (
          <View style={styles.errorRow}>
            <Text style={styles.errorText}>{result.mrpError}</Text>
            {result.minMrp > 0 && result.mrp > 0 && result.mrp < result.minMrp && (
              <TouchableOpacity
                style={styles.quickFixBtn}
                onPress={() => {
                  onChangeMrp(String(result.minMrp));
                  setMrpTouched(true);
                }}
              >
                <Text style={styles.quickFixText}>
                  {tText("Use ₹")}{result.minMrp.toLocaleString("en-IN")}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {result.valid && result.softHint && (
        <View style={[styles.hintBanner, result.requiresAdminReview && styles.reviewBanner]}>
          <Text style={[styles.hintBannerText, result.requiresAdminReview && styles.reviewBannerText]}>
            {result.softHint}
          </Text>
        </View>
      )}

      {result.valid && (
        <View style={styles.summaryCard}>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tText("Customer Price")}</Text>
            <Text style={styles.summaryVal}>₹{result.sellingPrice.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tText("Discount")}</Text>
            <Text style={[styles.summaryVal, { color: "#15803D" }]}>
              {result.discountPercent > 0 ? `${result.discountPercent}% OFF` : "0%"}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tText("Your Payout")}</Text>
            <Text style={[styles.summaryVal, { color: "#1D4ED8" }]}>
              ₹{result.vendorRate.toLocaleString("en-IN")} / {unitLabel}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 13, fontWeight: "800", color: "#0F172A" },
  commissionChip: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  subtitle: { fontSize: 11, color: "#64748B", fontWeight: "600" },
  fieldGroup: { gap: 4 },
  label: { fontSize: 12, fontWeight: "700", color: "#1E293B" },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  inputError: { borderColor: "#DC2626", color: "#DC2626" },
  inputValid: { borderColor: "#10B981" },
  errorRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 2 },
  errorText: { fontSize: 11, fontWeight: "700", color: "#DC2626" },
  quickFixBtn: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  quickFixText: { fontSize: 11, fontWeight: "800", color: "#B91C1C" },
  validHint: { fontSize: 11, fontWeight: "700", color: "#15803D", marginTop: 2 },
  hintBanner: { backgroundColor: "#F1F5F9", borderRadius: 8, padding: 8 },
  reviewBanner: { backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FDE68A" },
  hintBannerText: { fontSize: 11, fontWeight: "600", color: "#334155" },
  reviewBannerText: { color: "#92400E" },
  summaryCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  summaryCol: { flex: 1, alignItems: "center" },
  summaryLabel: { fontSize: 10, color: "#64748B", fontWeight: "600" },
  summaryVal: { fontSize: 12, fontWeight: "900", color: "#0F172A", marginTop: 2 },
});
