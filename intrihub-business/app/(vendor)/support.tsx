import { sentence } from "../../src/utils/sentence";
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  TextInput,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Headphones,
  PhoneCall,
  MessageCircle,
  Mail,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
  Building2,
  Truck,
  CreditCard,
  Package,
  RotateCcw,
  Send,
  HelpCircle,
  FileText,
  MapPin,
  LogOut,
  Trash2,
} from "lucide-react-native";
import { useAuthStore } from "../../src/store/authStore";
import { apiClient } from "../../src/api/client";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { ContactCard, WhatsAppLogo, openWhatsApp } from "../../src/components/ContactCard";
import { useTranslation } from "../../src/store/i18nStore";

interface FAQItem {
  id: string;
  category: string;
  icon: any;
  question: string;
  answer: string;
}

const VENDOR_FAQS: FAQItem[] = [
  {
    id: "1",
    category: "Payouts & Settlements",
    icon: CreditCard,
    question: "How and when do I receive payment for delivered orders?",
    answer:
      "Payouts are calculated from your exact item rate (Your Payout) and transferred directly to your registered bank account / UPI ID based on your settlement schedule (1, 3, or 7 days post-delivery).",
  },
  {
    id: "2",
    category: "Catalog & Approvals",
    icon: Package,
    question: "How long does it take for my new product listings to go live?",
    answer:
      "If your store has '⚡ Direct Live (Auto-Upload)' mode activated by the Super Admin, your items go live immediately! Otherwise, listings enter the Moderation Queue and are reviewed by our quality team within 2-4 business hours.",
  },
  {
    id: "3",
    category: "Dispatch & Logistics",
    icon: Truck,
    question: "How does order pickup and courier delivery work?",
    answer:
      "When a new order split is assigned, prepare and pack the material in your warehouse. IntriHub logistics fleet will arrive for pickup, or you can assign your chosen courier with the tracking/AWB number directly in the Orders tab.",
  },
  {
    id: "4",
    category: "Damaged Material & Returns",
    icon: RotateCcw,
    question: "What is the procedure if a customer reports broken tiles on arrival?",
    answer:
      "Customer damage claims must be submitted within 48 hours with unloading photos. Our QC team verifies the transit condition. Transit insurance covers genuine breakage during transit so your store remains protected.",
  },
  {
    id: "5",
    category: "GST & Invoices",
    icon: FileText,
    question: "Where can I view monthly payout statements and GST invoices?",
    answer:
      "Digital tax invoices and payout statements are generated automatically for every settlement cycle and can be downloaded anytime from your Earnings statement or requested via our finance desk.",
  },
  {
    id: "6",
    category: "Store Profile & Stock",
    icon: Building2,
    question: "How do I update my warehouse location or change out-of-stock items?",
    answer:
      "Navigate to 'My Products' to toggle stock availability (In Stock / Out of Stock) or update box counts instantly. To update your warehouse pickup address or store logo, visit the 'Store Profile' tab.",
  },
];

export default function VendorPartnerSupportScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>("1");
  const [queryCategory, setQueryCategory] = useState("General Support");
  const [queryMessage, setQueryMessage] = useState("");

  const handleLogout = () => {
    Alert.alert(
      tText("Log Out"),
      tText("Are you sure you want to log out of Intrihub Business?"),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: async () => {
            await logout();
            router.replace("/(auth)/login" as any);
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      tText("Delete Vendor Account"),
      tText("Are you sure you want to permanently delete your vendor account and data? This action cannot be undone."),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete My Account",
          style: "destructive",
          onPress: async () => {
            try {
              await apiClient.delete("/api/mobile/auth/me");
              await logout();
              Alert.alert(tText("Account Deleted"), tText("Your account has been deleted."));
              router.replace("/(auth)/login" as any);
            } catch (err: any) {
              Alert.alert(tText("Error"), err?.response?.data?.error || "Failed to delete account. Please contact support.");
            }
          },
        },
      ]
    );
  };

  // Opens WhatsApp with the message typed in: it really reaches the team.
  const handleSendTicket = () => {
    const text = queryMessage.trim();
    if (!text) {
      Alert.alert(tText("Message Required"), tText("Please describe your query or operational issue."));
      return;
    }
    openWhatsApp(`${queryCategory}: ${text}`);
    setQueryMessage("");
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqId(expandedFaqId === id ? null : id);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
          <ArrowLeft size={20} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.headerTitle}>{tText("Help")}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ContactCard hello="Hello IntriHub, I am a vendor and need help." />

        {/* Direct Ticket Submission Form */}
        <View style={styles.ticketCard}>
          <View style={styles.ticketHeader}>
            <HelpCircle size={20} color={COLORS.accentOrange} />
            <Text style={styles.ticketTitle}>{tText("Write to us")}</Text>
          </View>

          {/* Category Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
            {["General Support", "Order Dispatch", "Payouts & Bank", "Product Approval", "Damage / Returns"].map(
              (cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryChip, queryCategory === cat && styles.categoryChipActive]}
                  onPress={() => setQueryCategory(cat)}
                >
                  <Text style={[styles.categoryChipText, queryCategory === cat && styles.categoryChipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              )
            )}
          </ScrollView>

          <TextInput
            style={styles.queryInput}
            multiline
            numberOfLines={4}
            value={queryMessage}
            onChangeText={setQueryMessage}
            placeholder={tText("Type your message")}
            placeholderTextColor={COLORS.textTertiary}
          />

          <TouchableOpacity
            style={styles.sendTicketBtn}
            onPress={handleSendTicket}
            activeOpacity={0.85}
          >
            <WhatsAppLogo size={18} color="#06251a" />
                <Text style={styles.sendTicketBtnText}>{tText("Send on WhatsApp")}</Text>
          </TouchableOpacity>
        </View>

        {/* Vendor Partner FAQs Accordion */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>{tText("Common questions")}</Text>
        <View style={styles.faqList}>
          {VENDOR_FAQS.map((faq) => {
            const isExpanded = expandedFaqId === faq.id;
            const IconComponent = faq.icon;
            return (
              <View key={faq.id} style={[styles.faqCard, isExpanded && styles.faqCardExpanded]}>
                <TouchableOpacity
                  style={styles.faqHeader}
                  onPress={() => toggleFaq(faq.id)}
                  activeOpacity={0.8}
                >
                  <View style={styles.faqIconBox}>
                    <IconComponent size={18} color={COLORS.accentOrange} />
                  </View>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.faqCategory}>{sentence(faq.category)}</Text>
                    <Text style={styles.faqQuestion}>{faq.question}</Text>
                  </View>
                  {isExpanded ? (
                    <ChevronUp size={20} color={COLORS.accentOrange} />
                  ) : (
                    <ChevronDown size={20} color={COLORS.textTertiary} />
                  )}
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.faqBody}>
                    <Text style={styles.faqAnswer}>{faq.answer}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Headquarters & Escrow Guarantee Footer */}
        <View style={styles.footerCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Building2 size={18} color="#08264f" />
            <Text style={styles.footerTitle}>{tText("IntriHub Commercial Operations HQ")}</Text>
          </View>
          <Text style={styles.footerAddress}>
            {tText("Kumari Elite, Beguru, Landmark: Bommanahalli, Bengaluru, Karnataka - 560068")} </Text>
          <View style={styles.footerDivider} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={16} color="#0b7a4b" />
            <Text style={styles.footerShieldText}>
              {tText("Official 100% Verified Merchant Escrow & Transit Insurance Protected")} </Text>
          </View>
        </View>

        {/* Account & Data Management (Logout & Delete Account) at the very end */}
        <View style={styles.accountActionSection}>
          <Text style={styles.accountSectionTitle}>{tText("Account & data privacy")}</Text>

          {/* Log Out Button */}
          <TouchableOpacity
            style={styles.actionRowBtn}
            onPress={handleLogout}
            activeOpacity={0.8}
          >
            <View style={styles.actionRowLeft}>
              <View style={[styles.actionIconBox, { backgroundColor: "#FEE2E2" }]}>
                <LogOut size={18} color={COLORS.error} />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.actionRowTitle}>{tText("Sign Out from Vendor Portal")}</Text>
                <Text style={styles.actionRowSub}>{tText("Safely end your active merchant session")}</Text>
              </View>
            </View>
            <Text style={styles.actionLogoutText}>{tText("Sign Out")}</Text>
          </TouchableOpacity>

          {/* Delete Vendor Account Button */}
          <TouchableOpacity
            style={[styles.actionRowBtn, { marginTop: 10, borderColor: "#FEE2E2" }]}
            onPress={handleDeleteAccount}
            activeOpacity={0.8}
          >
            <View style={styles.actionRowLeft}>
              <View style={[styles.actionIconBox, { backgroundColor: "#FEF2F2" }]}>
                <Trash2 size={18} color="#DC2626" />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={[styles.actionRowTitle, { color: "#DC2626" }]}>{tText("Delete Vendor Account")}</Text>
                <Text style={styles.actionRowSub}>{tText("Permanently delete vendor account and data")}</Text>
              </View>
            </View>
            <Text style={styles.actionDeleteText}>{tText("Delete")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f3f7fc",
  },
  header: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.primary,
    fontFamily: "PlusJakartaSans_600SemiBold",
  },
  headerSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroBanner: {
    backgroundColor: "#08264f",
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    ...SHADOWS.md,
  },
  badge247: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(249, 115, 22, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(249, 115, 22, 0.4)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: "flex-start",
    gap: 6,
    marginBottom: 10,
  },
  badge247Text: {
    color: "#F97316",
    fontSize: 10,
    fontWeight: "700",
  },
  heroHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 24,
    marginBottom: 8,
  },
  heroSubText: {
    fontSize: 12,
    color: "#cfd8e5",
    lineHeight: 18,
    marginBottom: 14,
  },
  timingBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
    alignSelf: "flex-start",
  },
  timingBadgeText: {
    fontSize: 11,
    color: "#A7F3D0",
    fontWeight: "600",
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#5b6b82",
    marginBottom: 12,
  },
  channelGrid: {
    gap: 12,
    marginBottom: 20,
  },
  channelCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e3e9f2",
    ...SHADOWS.sm,
  },
  channelIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  channelName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#08264f",
    marginBottom: 4,
  },
  channelDesc: {
    fontSize: 12,
    color: "#5b6b82",
    marginBottom: 12,
  },
  channelActionBtn: {
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  channelActionBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  ticketCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e3e9f2",
    ...SHADOWS.sm,
  },
  ticketHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  ticketTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#08264f",
  },
  ticketSub: {
    fontSize: 12,
    color: "#5b6b82",
    lineHeight: 17,
    marginBottom: 12,
  },
  categoryScroll: {
    flexDirection: "row",
    marginBottom: 12,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#eef3f9",
    borderWidth: 1,
    borderColor: "#cfd8e5",
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: "#FFF7ED",
    borderColor: "#F97316",
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#5b6b82",
  },
  categoryChipTextActive: {
    color: "#C2410C",
    fontWeight: "700",
  },
  queryInput: {
    backgroundColor: "#f3f7fc",
    borderWidth: 1,
    borderColor: "#cfd8e5",
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: "#0b2447",
    textAlignVertical: "top",
    minHeight: 80,
    marginBottom: 12,
  },
  sendTicketBtn: {
    backgroundColor: "#25d366",
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  sendTicketBtnText: {
    color: "#06251a",
    fontSize: 13,
    fontWeight: "700",
  },
  faqList: {
    gap: 10,
    marginBottom: 20,
  },
  faqCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e3e9f2",
    overflow: "hidden",
    ...SHADOWS.sm,
  },
  faqCardExpanded: {
    borderColor: "#FED7AA",
  },
  faqHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
  },
  faqIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#FFF7ED",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  faqCategory: {
    fontSize: 9,
    fontWeight: "700",
    color: "#c2410c",
    marginBottom: 2,
  },
  faqQuestion: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0b2447",
    lineHeight: 18,
  },
  faqBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 0,
    borderTopWidth: 1,
    borderTopColor: "#eef3f9",
  },
  faqAnswer: {
    fontSize: 12,
    color: "#5b6b82",
    lineHeight: 18,
    marginTop: 8,
  },
  footerCard: {
    backgroundColor: "#eef3f9",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e3e9f2",
  },
  footerTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#08264f",
  },
  footerAddress: {
    fontSize: 11,
    color: "#5b6b82",
    lineHeight: 16,
    marginBottom: 8,
  },
  footerDivider: {
    height: 1,
    backgroundColor: "#cfd8e5",
    marginVertical: 6,
  },
  footerShieldText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#166534",
    flex: 1,
  },
  accountActionSection: {
    marginTop: 22,
    marginBottom: 10,
  },
  accountSectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#74829a",
    marginBottom: 10,
    marginLeft: 4,
  },
  actionRowBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#e3e9f2",
    ...SHADOWS.sm,
  },
  actionRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },
  actionIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRowTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#0b2447",
  },
  actionRowSub: {
    fontSize: 11,
    color: "#5b6b82",
    marginTop: 2,
  },
  actionLogoutText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.error,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionDeleteText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#DC2626",
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
