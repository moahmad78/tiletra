import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Linking,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Headphones,
  PhoneCall,
  MessageSquare,
  Mail,
  Clock,
  ShieldCheck,
  Building2,
  ExternalLink,
  ChevronRight,
} from "lucide-react-native";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { ContactCard } from "../../src/components/ContactCard";
import { useTranslation } from "../../src/store/i18nStore";

export default function PartnerSupportScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <ArrowLeft size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tText("Help")}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <ContactCard hello="Hello IntriHub, I need help with the Business app." />

        {/* Apply Link Banner */}
        <View style={styles.applyBanner}>
          <Building2 size={24} color="#08264f" />
          <View style={{ flex: 1 }}>
            <Text style={styles.applyBannerTitle}>{tText("New here?")}</Text>
            <Text style={styles.applyBannerDesc}>{tText("Send your shop details to sell with us.")}</Text>
          </View>
          <TouchableOpacity
            style={styles.applyBannerBtn}
            onPress={() => router.push("/(auth)/apply-vendor" as any)}
            activeOpacity={0.85}
          >
            <Text style={styles.applyBannerBtnText}>{tText("Apply Now")}</Text>
          </TouchableOpacity>
        </View>

        {/* Security & Verification Assurance */}
        <View style={styles.securityNote}>
          <ShieldCheck size={18} color={COLORS.textSecondary} />
          <Text style={styles.securityNoteText}>
            {tText("Intrihub Business uses encrypted communication channels. Official representatives will never ask for your account password or banking PINs.")} </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: COLORS.primary,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
    alignItems: "center",
    marginBottom: 20,
    ...SHADOWS.card,
  },
  heroIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(234, 88, 12, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
  },
  heroSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 14,
  },
  timingBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 6,
  },
  timingBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0b7a4b",
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "700",
    color: "rgba(255, 255, 255, 0.7)",
    marginBottom: 10,
    marginLeft: 4,
  },
  channelCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    ...SHADOWS.card,
  },
  channelIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  channelInfo: {
    flex: 1,
  },
  channelTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  channelDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  channelContact: {
    fontSize: 13,
    fontWeight: "600",
    color: "#08264f",
    marginTop: 4,
  },
  applyBanner: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
    marginBottom: 16,
    ...SHADOWS.card,
  },
  applyBannerTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
  },
  applyBannerDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  applyBannerBtn: {
    backgroundColor: COLORS.button,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  applyBannerBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  securityNote: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    padding: 14,
    borderRadius: 16,
    gap: 10,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.8)",
    lineHeight: 16,
  },
});
