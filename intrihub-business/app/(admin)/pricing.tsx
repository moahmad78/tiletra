import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Percent,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
} from "lucide-react-native";
import {
  fetchAdminPricingOverview,
  updateAdminCategoryMargin,
  resolveAdminPricingReview,
} from "../../src/api/admin";
import { MIN_MARGIN_PCT, getDiscountPercent } from "../../src/utils/pricing";
import { COLORS, SPACING, RADIUS } from "../../src/constants/theme";
import { useTranslation } from "../../src/store/i18nStore";

export default function AdminPricingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t , tText} = useTranslation();
  const [margins, setMargins] = useState<Record<string, string>>({});

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["admin-pricing-overview"],
    queryFn: async () => {
      const res = await fetchAdminPricingOverview();
      if (res.categories) {
        const init: Record<string, string> = {};
        res.categories.forEach((c) => {
          init[c.id] = String(c.marginPct ?? MIN_MARGIN_PCT);
        });
        setMargins((prev) => (Object.keys(prev).length === 0 ? init : prev));
      }
      return res;
    },
  });

  const marginMutation = useMutation({
    mutationFn: ({ categoryId, marginPct }: { categoryId: string; marginPct: number }) =>
      updateAdminCategoryMargin(categoryId, marginPct),
    onSuccess: (res) => {
      if (res.success) {
        Alert.alert(tText("Updated"), res.message || "Category margin updated.");
        queryClient.invalidateQueries({ queryKey: ["admin-pricing-overview"] });
      } else {
        Alert.alert(tText("Error"), res.error || "Update failed");
      }
    },
    onError: (err: any) => {
      Alert.alert(tText("Error"), err?.response?.data?.error || err.message || "Update failed");
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ productId, approve }: { productId: string; approve: boolean }) =>
      resolveAdminPricingReview(productId, approve),
    onSuccess: (res) => {
      if (res.success) {
        queryClient.invalidateQueries({ queryKey: ["admin-pricing-overview"] });
      } else {
        Alert.alert(tText("Error"), res.error || "Action failed");
      }
    },
  });

  const handleSaveMargin = (cat: any) => {
    const val = Number(margins[cat.id] ?? cat.marginPct);
    if (!Number.isFinite(val) || val < MIN_MARGIN_PCT) {
      Alert.alert(tText("Invalid Margin"), `Margin must be at least ${MIN_MARGIN_PCT}%.`);
      return;
    }
    Alert.alert(
      tText("Confirm Margin Change"),
      `Customer prices for ${cat.liveProductCount} live products will update. Past orders will remain unchanged. Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Update",
          onPress: () => marginMutation.mutate({ categoryId: cat.id, marginPct: val }),
        },
      ]
    );
  };

  const categories = data?.categories || [];
  const reviewQueue = data?.reviewQueue || [];
  const auditLogs = data?.auditLogs || [];
  const flaggedVendors = data?.flaggedVendors || [];

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{t("admin.autoPricingTitle") || "Auto-Pricing & Margins"}</Text>
          <Text style={styles.headerSub}>{tText("Hard floor")} {MIN_MARGIN_PCT}{tText("% · Review Queue & Audit")}</Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: SPACING.md, gap: 16, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        >
          {flaggedVendors.length > 0 && (
            <View style={styles.alertCard}>
              <View style={styles.rowGap}>
                <AlertTriangle size={18} color="#B45309" />
                <Text style={styles.alertTitle}>
                  {tText("Flagged Vendors (")}{flaggedVendors.length} {tText("with 5+ rate edits / 24h)")} </Text>
              </View>
              {flaggedVendors.map((v: any) => (
                <Text key={v.id} style={styles.alertItem}>
                  • {v.businessName}: {v.pricingFlagReason}
                </Text>
              ))}
            </View>
          )}

          {/* Category Margin Config */}
          <View style={styles.card}>
            <View style={styles.rowGap}>
              <Percent size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>{t("admin.categoryMarginTitle") || "Category-Wise Margin %"}</Text>
            </View>
            {categories.map((cat: any) => (
              <View key={cat.id} style={styles.catRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.catName}>{cat.name}</Text>
                  <Text style={styles.catMeta}>{cat.liveProductCount} {tText("live products")}</Text>
                </View>
                <TextInput
                  style={styles.marginInput}
                  keyboardType="decimal-pad"
                  value={margins[cat.id] ?? String(cat.marginPct ?? MIN_MARGIN_PCT)}
                  onChangeText={(txt) => setMargins((p) => ({ ...p, [cat.id]: txt }))}
                />
                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={() => handleSaveMargin(cat)}
                  disabled={marginMutation.isPending}
                >
                  <Text style={styles.saveBtnText}>{tText("Save")}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* Pricing Review Queue */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {t("admin.reviewQueueTitle") || "Pricing Review Queue"} ({reviewQueue.length})
            </Text>
            {reviewQueue.length === 0 ? (
              <Text style={styles.emptyText}>{tText("No products pending pricing review.")}</Text>
            ) : (
              reviewQueue.map((p: any) => {
                const disc =
                  p.mrp && p.sellingPrice ? getDiscountPercent(p.mrp, p.sellingPrice) : 0;
                return (
                  <View key={p.id} style={styles.reviewItem}>
                    <Text style={styles.itemName}>{p.name}</Text>
                    <Text style={styles.itemMeta}>
                      {tText("Vendor:")} {p.vendor?.businessName || "-"} {tText("· Rate: ₹")}{p.vendorRate ?? "-"} {tText("· Selling: ₹")}{p.sellingPrice ?? "-"} {tText("· MRP: ₹")}{p.mrp ?? "-"} ({disc}{tText("% OFF)")} </Text>
                    <Text style={styles.reasonText}>{p.reviewReason || "Pending review"}</Text>
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: "#16A34A" }]}
                        onPress={() => reviewMutation.mutate({ productId: p.id, approve: true })}
                      >
                        <CheckCircle2 size={14} color="#FFF" />
                        <Text style={styles.actionBtnText}>{tText("Approve")}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: "#DC2626" }]}
                        onPress={() => reviewMutation.mutate({ productId: p.id, approve: false })}
                      >
                        <XCircle size={14} color="#FFF" />
                        <Text style={styles.actionBtnText}>{tText("Reject")}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* Price Audit Logs */}
          <View style={styles.card}>
            <View style={styles.rowGap}>
              <History size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>
                {t("admin.auditLogsTitle") || "Recent Price Audit Logs"} ({auditLogs.length})
              </Text>
            </View>
            {auditLogs.slice(0, 20).map((l: any) => (
              <View key={l.id} style={styles.logRow}>
                <Text style={styles.logProduct}>
                  {l.product?.name || l.productId} ({l.changedByRole})
                </Text>
                <Text style={styles.logNumbers}>
                  {tText("Rate:")} {l.oldVendorRate ?? "-"} → {l.newVendorRate ?? "-"} {tText("| Selling:")}{" "}
                  {l.oldSellingPrice ?? "-"} → {l.newSellingPrice ?? "-"} {tText("| MRP:")}{" "}
                  {l.oldMrp ?? "-"} → {l.newMrp ?? "-"}
                </Text>
                {l.reason ? <Text style={styles.logReason}>{l.reason}</Text> : null}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  headerSub: { fontSize: 11, color: "#64748B" },
  card: {
    backgroundColor: "#FFF",
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  alertCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: RADIUS.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FCD34D",
    gap: 4,
  },
  alertTitle: { fontSize: 13, fontWeight: "800", color: "#92400E" },
  alertItem: { fontSize: 12, color: "#78350F" },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  catName: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  catMeta: { fontSize: 11, color: "#64748B" },
  marginInput: {
    width: 64,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveBtnText: { color: "#FFF", fontSize: 12, fontWeight: "700" },
  emptyText: { fontSize: 12, color: "#64748B" },
  reviewItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 4,
  },
  itemName: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  itemMeta: { fontSize: 11, color: "#475569" },
  reasonText: { fontSize: 11, fontWeight: "600", color: "#B45309" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionBtnText: { color: "#FFF", fontSize: 11, fontWeight: "700" },
  logRow: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  logProduct: { fontSize: 12, fontWeight: "700", color: "#0F172A" },
  logNumbers: { fontSize: 11, color: "#334155", marginTop: 2 },
  logReason: { fontSize: 10, color: "#64748B", marginTop: 1 },
});
