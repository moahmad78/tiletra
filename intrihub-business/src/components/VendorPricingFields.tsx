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
  const [showReverseCalc, setShowReverseCalc] = useState(false);
  const [targetPrice, setTargetPrice] = useState("");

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

  const handleApplyTargetPrice = () => {
    const targetNum = Number(targetPrice);
    if (!Number.isFinite(targetNum) || targetNum <= 0) return;
    const computedRate = rateFromTargetPrice(targetNum, marginPct);
    if (computedRate > 0) {
      onChangeVendorRate(String(computedRate));
      setRateTouched(true);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{tText("Pricing Setup")}</Text>
        <TouchableOpacity onPress={() => setShowReverseCalc((v) => !v)}>
          <Text style={styles.calcToggle}>
            {showReverseCalc ? tText("Hide Calculator") : tText("Set target customer price")}
          </Text>
        </TouchableOpacity>
      </View>

      {showReverseCalc && (
        <View style={styles.reverseBox}>
          <Text style={styles.reverseLabel}>{tText("Target Customer Price (₹)")}</Text>
          <View style={styles.reverseRow}>
            <TextInput
              style={styles.reverseInput}
              value={targetPrice}
              onChangeText={setTargetPrice}
              keyboardType="number-pad"
              placeholder="e.g. 950"
            />
            <TouchableOpacity style={styles.reverseBtn} onPress={handleApplyTargetPrice}>
              <Text style={styles.reverseBtnText}>{tText("Calculate Rate")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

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

      {/* Input 2: Company MRP */}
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
  calcToggle: { fontSize: 11, fontWeight: "700", color: "#1D4ED8", textDecorationLine: "underline" },
  reverseBox: {
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  reverseLabel: { fontSize: 11, fontWeight: "700", color: "#1E3A8A", marginBottom: 6 },
  reverseRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  reverseInput: {
    flex: 1,
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  reverseBtn: { backgroundColor: "#1D4ED8", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  reverseBtnText: { color: "#FFF", fontSize: 11, fontWeight: "800" },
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
