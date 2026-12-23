import { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Platform,
  StatusBar,
  TextInput,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Headphones,
  MessageCircle,
  PhoneCall,
  Mail,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
  HelpCircle,
  Truck,
  CreditCard,
  RotateCcw,
  Send,
  Building2,
  LogOut,
  Trash2,
} from "lucide-react-native";
import { useAuthStore } from "../src/store/authStore";
import { getStoredAccessToken } from "../src/api/client";
import { ContactCard, WhatsAppLogo, openWhatsApp } from "../src/components/ContactCard";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../src/constants/theme";
import { useTranslation } from "../src/store/i18nStore";

interface FAQItem {
  id: string;
  category: string;
  icon: any;
  question: string;
  answer: string;
}

const FAQ_DATA: FAQItem[] = [
  {
    id: "1",
    category: "Delivery & Tracking",
    icon: Truck,
    question: "How do I track my order delivery in real time?",
    answer:
      "You can track your active orders by navigating to the 'Orders' tab. Each order displays live status updates (Confirmed, Processing, Dispatched, Out for Delivery, Delivered) along with courier tracking numbers.",
  },
  {
    id: "2",
    category: "Tiles & Packaging Info",
    icon: HelpCircle,
    question: "Where can I find coverage area and pieces per box?",
    answer:
      "On every product details page, refer to 'Packaging & Unit Details'. It shows the coverage in sq.ft per box, pieces per box, and weight per unit so you can easily determine your required quantity.",
  },
  {
    id: "3",
    category: "Payments & Invoices",
    icon: CreditCard,
    question: "What payment methods are supported on Intrihub?",
    answer:
      "We support all major payment options: UPI (Google Pay, PhonePe, Paytm, BHIM), Credit/Debit Cards (Visa, Mastercard, RuPay), Net Banking, and Cash on Delivery (COD) for eligible locations.",
  },
  {
    id: "4",
    category: "Returns & Replacements",
    icon: RotateCcw,
    question: "What is the return or replacement policy for damaged tiles?",
    answer:
      "If you receive any damaged, defective, or incorrect material, report it within 48 hours of delivery via WhatsApp support (+91 70901 20211) with photos of the damaged items. Our team will arrange a replacement or refund.",
  },
  {
    id: "5",
    category: "Bulk Site Orders",
    icon: Headphones,
    question: "Do you offer bulk project pricing for construction sites?",
    answer:
      "Yes! For architects, builders, contractors, and large residential projects, contact our dedicated B2B desk directly on WhatsApp or Call for volume discounts and specialized crane/forklift site unloading.",
  },
];

export default function CustomerSupportScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, logout } = useAuthStore();
  // Show Sign Out whenever a session exists, even if the profile has not loaded yet.
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => {
    getStoredAccessToken().then((tok) => setHasSession(Boolean(tok))).catch(() => {});
  }, [isAuthenticated]);
  const canSignOut = isAuthenticated || Boolean(user) || hasSession;
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>("1");
  const [queryText, setQueryText] = useState("");

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 8 : 48
  );

  const handleLogout = () => {
    Alert.alert(tText("Sign Out"), tText("Are you sure you want to sign out of IntriHub?"), [
      { text: tText("Cancel"), style: "cancel" },
      {
        text: tText("Sign Out"),
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/(tabs)/profile" as any);
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      tText("Delete Account & Data"),
      tText("Are you sure you want to delete your account? All your personal information, saved addresses, and active sessions will be permanently purged in accordance with data privacy regulations.\n\nYou can proceed via our verified web deletion portal."),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Request Deletion",
          style: "destructive",
          onPress: () => {
            Linking.openURL("https://www.intrihub.com/delete-account");
          },
        },
      ]
    );
  };

  // Opens WhatsApp with the message typed in: it really reaches the team.
  const handleSendQuery = () => {
    const text = queryText.trim();
    if (!text) {
      Alert.alert(tText("Message Required"), tText("Please describe your question or issue."));
      return;
    }
    openWhatsApp(text);
    setQueryText("");
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqId(expandedFaqId === id ? null : id);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle}>{tText("Help")}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ContactCard hello="Hello IntriHub, I need help with my order." />

        {/* FAQ / Q&A Section */}
        <View style={styles.faqSectionHeader}>
          <HelpCircle size={18} color={COLORS.primary} />
          <Text style={styles.sectionHeadingNoMargin}>{tText("Common questions")}</Text>
        </View>

        <View style={styles.faqList}>
          {FAQ_DATA.map((item) => {
            const isExpanded = expandedFaqId === item.id;
            const IconComp = item.icon;

            return (
              <View key={item.id} style={styles.faqItemCard}>
                <TouchableOpacity
                  style={styles.faqQuestionRow}
                  onPress={() => toggleFaq(item.id)}
                  activeOpacity={0.8}
                >
                  <View style={styles.faqIconBox}>
                    <IconComp size={16} color={COLORS.primary} />
                  </View>
                  <Text style={styles.faqQuestionText}>{item.question}</Text>
                  {isExpanded ? (
                    <ChevronUp size={18} color={COLORS.accentOrange} />
                  ) : (
                    <ChevronDown size={18} color={COLORS.textMuted} />
                  )}
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.faqAnswerBox}>
                    <Text style={styles.faqAnswerText}>{item.answer}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Quick Message Submission Box */}
        <View style={styles.queryCard}>
          <Text style={styles.queryCardTitle}>{tText("Write to us")}</Text>
          <TextInput
            style={styles.queryInput}
            placeholder={tText("Type your message")}
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            value={queryText}
            onChangeText={setQueryText}
          />
          <TouchableOpacity
            style={styles.querySubmitBtn}
            onPress={handleSendQuery}
            activeOpacity={0.85}
          >
            <WhatsAppLogo size={18} color="#06251a" />
            <Text style={styles.querySubmitText}>{tText("Send on WhatsApp")}</Text>
          </TouchableOpacity>
        </View>

        {/* Account & Data Management (Logout & Delete Account) */}
        <View style={styles.accountActionSection}>
          <Text style={styles.accountSectionTitle}>{tText("Your account")}</Text>

          {canSignOut && (
            <TouchableOpacity
              style={styles.actionRowBtn}
              onPress={handleLogout}
              activeOpacity={0.8}
            >
              <View style={styles.actionRowLeft}>
                <View style={[styles.actionIconBox, { backgroundColor: "#fee2e2" }]}>
                  <LogOut size={18} color={COLORS.error} />
                </View>
                <View style={{ marginLeft: 12 }}>
                  <Text style={styles.actionRowTitle}>{tText("Sign Out from IntriHub")}</Text>
                  <Text style={styles.actionRowSub}>{tText("Safely end your active customer session")}</Text>
                </View>
              </View>
              <Text style={styles.actionLogoutText}>{tText("Sign Out")}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.actionRowBtn, { marginTop: canSignOut ? 10 : 0 }]}
            onPress={handleDeleteAccount}
            activeOpacity={0.8}
          >
            <View style={styles.actionRowLeft}>
              <View style={[styles.actionIconBox, { backgroundColor: "#fef2f2" }]}>
                <Trash2 size={18} color="#dc2626" />
              </View>
              <View style={{ marginLeft: 12 }}>
                <Text style={[styles.actionRowTitle, { color: "#dc2626" }]}>{tText("Delete Account & Data")}</Text>
                <Text style={styles.actionRowSub}>{tText("Request permanent removal of your account")}</Text>
              </View>
            </View>
            <Text style={styles.actionDeleteText}>{tText("Request")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.appFooterInfo}>
          <Text style={styles.footerVersion}>{tText("IntriHub Customer Support • Every Material. Every Space.")}</Text>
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
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.md,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleCol: {
    flex: 1,
    marginLeft: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.primary,
  },
  headerSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 50,
  },
  heroBanner: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    ...SHADOWS.md,
  },
  heroLeft: {
    flex: 1,
  },
  badge247: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff7ed",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    alignSelf: "flex-start",
    gap: 4,
    marginBottom: 8,
  },
  badge247Text: {
    fontSize: 10,
    fontWeight: "700",
    color: "#c2410c",
  },
  heroHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.textWhite,
    marginBottom: 6,
  },
  heroSub: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.8)",
    lineHeight: 17,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  sectionHeadingNoMargin: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginLeft: 6,
  },
  contactGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  contactCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    ...SHADOWS.sm,
  },
  contactCardWhatsApp: {
    borderColor: "#bbf7d0",
  },
  contactCardCall: {
    borderColor: "#cfd8e5",
  },
  channelIconWrapper: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  contactCardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
  },
  contactCardSub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
    marginBottom: 8,
    textAlign: "center",
  },
  contactActionBadge: {
    backgroundColor: COLORS.surfaceSecondary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  contactActionTextGreen: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0b7a4b",
  },
  contactActionTextBlue: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accentBlue,
  },
  emailCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: "#fed7aa",
    marginBottom: SPACING.xl,
    ...SHADOWS.sm,
  },
  emailCardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  emailCardSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  emailActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.accentOrange,
  },
  faqSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.md,
  },
  faqList: {
    gap: 10,
    marginBottom: SPACING.xl,
  },
  faqItemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    ...SHADOWS.sm,
  },
  faqQuestionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: SPACING.md,
  },
  faqIconBox: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  faqQuestionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    lineHeight: 18,
    paddingRight: 6,
  },
  faqAnswerBox: {
    backgroundColor: COLORS.surfaceSecondary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
  },
  faqAnswerText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  queryCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  queryCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  queryCardSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    marginBottom: SPACING.md,
  },
  queryInput: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: 13,
    color: COLORS.text,
    minHeight: 70,
    marginBottom: SPACING.md,
  },
  querySubmitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.whatsapp,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    gap: 6,
  },
  querySubmitText: {
    color: "#06251a",
    fontSize: 13,
    fontWeight: "700",
  },
  accountActionSection: {
    marginTop: SPACING.xl,
    marginBottom: SPACING.sm,
  },
  accountSectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.textMuted,
    marginBottom: SPACING.sm,
    marginLeft: 4,
  },
  actionRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  actionRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  actionIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRowTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
  },
  actionRowSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionLogoutText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.error,
  },
  actionDeleteText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#dc2626",
  },
  appFooterInfo: {
    alignItems: "center",
    paddingVertical: SPACING.lg,
  },
  footerVersion: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: "600",
  },
});
