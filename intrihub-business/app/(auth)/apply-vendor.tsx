import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  Tag,
  FileText,
  ArrowLeft,
  CheckCircle2,
  Store,
  MessageCircle,
  HelpCircle,
} from "lucide-react-native";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { apiClient } from "../../src/api/client";
import { useTranslation } from "../../src/store/i18nStore";

const CATEGORIES = [
  "Electrical",
  "Hardware & Fittings",
  "Plywood",
  "Paint",
  "Tiles",
  "POP",
  "Other",
];

export default function ApplyVendorScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [gstin, setGstin] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [appRefNumber, setAppRefNumber] = useState("");

  const handleSubmit = async () => {
    if (!businessName.trim() || !ownerName.trim() || !phone.trim() || !email.trim() || !city.trim()) {
      Alert.alert(
        tText("Please fill in the form"),
        tText("Shop name, your name, WhatsApp number, email and area are needed.")
      );
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      Alert.alert(tText("Check the number"), tText("Please enter a valid 10-digit mobile number."));
      return;
    }

    setLoading(true);

    try {
      const { data } = await apiClient.post("/api/mobile/vendor-apply", {
        businessName,
        ownerName,
        phone: phone.trim(),
        email: email.trim(),
        address: city,
        category,
        gstin,
      });
      if (!data?.success) throw new Error(data?.error || "");
      setAppRefNumber(String(data.applicationId || "").slice(-6).toUpperCase());
      setSubmitted(true);
    } catch (e: any) {
      Alert.alert(tText("Not sent"), e?.response?.data?.error || e?.message || tText("Please try again, or message us on WhatsApp."));
    } finally {
      setLoading(false);
    }
  };

  const openWhatsAppSupport = () => {
    const text = encodeURIComponent(
      `Hello Intrihub Team, I submitted vendor application ${appRefNumber || ""} for ${businessName || "my business"}. Please assist me with onboarding.`
    );
    Linking.openURL(`https://wa.me/917090120211?text=${text}`).catch(() => {
      Alert.alert(tText("WhatsApp"), tText("Please reach out to support@intrihub.com"));
    });
  };

  const handleEmailSupport = () => {
    Linking.openURL(
      `mailto:support@intrihub.com?subject=Vendor%20Application%20Inquiry%20-%20${encodeURIComponent(appRefNumber || businessName || "")}`
    ).catch(() => {
      Alert.alert(tText("Email Support"), tText("Email us at support@intrihub.com"));
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[styles.container, { paddingTop: insets.top }]}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <ArrowLeft size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tText("Become a vendor")}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
      >
        {submitted ? (
          <View style={styles.successCard}>
            <View style={styles.successIconCircle}>
              <CheckCircle2 size={48} color="#0b7a4b" />
            </View>

            <Text style={styles.successTitle}>{tText("Sent")}</Text>
            <Text style={styles.successSubtitle}>
              {tText("Our team will check your details and call you.")} </Text>

            <View style={styles.refBox}>
              <Text style={styles.refLabel}>{tText("Your reference")}</Text>
              <Text style={styles.refCode}>{appRefNumber}</Text>
            </View>

            <TouchableOpacity
              style={styles.whatsappBtn}
              onPress={openWhatsAppSupport}
              activeOpacity={0.85}
            >
              <MessageCircle size={20} color="#FFFFFF" />
              <Text style={styles.whatsappBtnText}>{tText("Message us on WhatsApp")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.emailBtn}
              onPress={handleEmailSupport}
              activeOpacity={0.85}
            >
              <Mail size={18} color="#08264f" />
              <Text style={styles.emailBtnText}>{tText("Email us")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.returnBtn}
              onPress={() => router.replace("/(auth)/login" as any)}
              activeOpacity={0.85}
            >
              <Text style={styles.returnBtnText}>{tText("Back to log in")}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formCard}>

            <Text style={styles.formHeading}>{tText("Sell on IntriHub")}</Text>
            <Text style={styles.formSubtitle}>
              {tText("Tell us about your shop. We will call you back.")} </Text>

            {/* Business Name */}
            <Text style={styles.inputLabel}>{tText("Shop name *")}</Text>
            <View style={styles.inputWrapper}>
              <Building2 size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={tText("Enter shop name")}
                placeholderTextColor={COLORS.textTertiary}
                value={businessName}
                onChangeText={setBusinessName}
              />
            </View>

            {/* Owner / Contact Name */}
            <Text style={styles.inputLabel}>{tText("Your name *")}</Text>
            <View style={styles.inputWrapper}>
              <User size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={tText("Enter your name")}
                placeholderTextColor={COLORS.textTertiary}
                value={ownerName}
                onChangeText={setOwnerName}
              />
            </View>

            {/* Phone Number */}
            <Text style={styles.inputLabel}>{tText("WhatsApp number *")}</Text>
            <View style={styles.inputWrapper}>
              <Phone size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={tText("Enter mobile number")}
                placeholderTextColor={COLORS.textTertiary}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>

            {/* Email Address */}
            <Text style={styles.inputLabel}>{tText("Email *")}</Text>
            <View style={styles.inputWrapper}>
              <Mail size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter email"
                placeholderTextColor={COLORS.textTertiary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {/* City / Area */}
            <Text style={styles.inputLabel}>{tText("Area and city *")}</Text>
            <View style={styles.inputWrapper}>
              <MapPin size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={tText("Enter area and city")}
                placeholderTextColor={COLORS.textTertiary}
                value={city}
                onChangeText={setCity}
              />
            </View>

            {/* Category */}
            <Text style={styles.inputLabel}>{tText("What do you sell?")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
              {CATEGORIES.map((cat) => {
                const isSelected = category === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catPill, isSelected && styles.catPillSelected]}
                    onPress={() => setCategory(cat)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.catPillText, isSelected && styles.catPillTextSelected]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* GSTIN / Trade License */}
            <Text style={styles.inputLabel}>{tText("GSTIN (optional)")}</Text>
            <View style={styles.inputWrapper}>
              <FileText size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={tText("Enter GSTIN")}
                placeholderTextColor={COLORS.textTertiary}
                value={gstin}
                onChangeText={setGstin}
                autoCapitalize="characters"
              />
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>{tText("Send")}</Text>
              )}
            </TouchableOpacity>

            {/* Help / Executive Link */}
            <TouchableOpacity
              style={styles.helpLink}
              onPress={() => router.push("/(auth)/support" as any)}
              activeOpacity={0.8}
            >
              <HelpCircle size={16} color={COLORS.primary} />
              <Text style={styles.helpLinkText}>{tText("Need help?")}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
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
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
    ...SHADOWS.card,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(234, 88, 12, 0.1)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
    marginBottom: 10,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accentOrange,
  },
  formHeading: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
    letterSpacing: -0.5,
  },
  formSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 20,
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 10,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f3f7fc",
    borderWidth: 1,
    borderColor: "#e3e9f2",
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.text,
  },
  catScroll: {
    flexDirection: "row",
    marginVertical: 6,
  },
  catPill: {
    backgroundColor: "#eef3f9",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "#e3e9f2",
  },
  catPillSelected: {
    backgroundColor: "rgba(8, 38, 79, 0.08)",
    borderColor: "#08264f",
  },
  catPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  catPillTextSelected: {
    color: "#08264f",
    fontWeight: "600",
  },
  submitBtn: {
    backgroundColor: COLORS.button,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
    ...SHADOWS.button,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  helpLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
    paddingVertical: 8,
  },
  helpLinkText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.primary,
  },
  successCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    ...SHADOWS.card,
    marginTop: 20,
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
  },
  successSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 20,
  },
  refBox: {
    backgroundColor: "#f3f7fc",
    borderWidth: 1,
    borderColor: "#e3e9f2",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    width: "100%",
    marginBottom: 20,
  },
  refLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textTertiary,
  },
  refCode: {
    fontSize: 20,
    fontWeight: "700",
    color: "#08264f",
    marginTop: 4,
  },
  whatsappBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0b7a4b",
    height: 50,
    borderRadius: 16,
    width: "100%",
    gap: 8,
    marginBottom: 12,
  },
  whatsappBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  emailBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f7fc",
    borderWidth: 1,
    borderColor: "#cfd8e5",
    height: 50,
    borderRadius: 16,
    width: "100%",
    gap: 8,
    marginBottom: 12,
  },
  emailBtnText: {
    color: "#08264f",
    fontSize: 14,
    fontWeight: "600",
  },
  returnBtn: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  returnBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
});
