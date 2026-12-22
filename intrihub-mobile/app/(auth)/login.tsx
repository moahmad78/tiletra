import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
} from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import Constants, { ExecutionEnvironment } from "expo-constants";
import Svg, { Path } from "react-native-svg";
import { ArrowLeft, ShieldCheck, Mail, ArrowRight, RotateCw, Lock, ChevronLeft, Eye, EyeOff, KeyRound } from "lucide-react-native";
import WhatsAppPhoneLogin from "../../src/components/WhatsAppPhoneLogin";
import { COLORS, SPACING, RADIUS, SHADOWS } from "../../src/constants/theme";
import { sendOtp, verifyOtp, checkAuthMethod, loginWithPassword } from "../../src/api/auth";
import { setStoredTokens } from "../../src/api/client";
import { useAuthStore } from "../../src/store/authStore";
import { registerCustomerPushToken } from "../../src/hooks/usePushNotifications";
import { useTranslation } from "../../src/store/i18nStore";

// maybeCompleteAuthSession is still needed to finalise any in-flight auth sessions
WebBrowser.maybeCompleteAuthSession();

function getOAuthRedirectUrl(): string {
  const expoGoHost =
    (Constants.expoGoConfig as { debuggerHost?: string } | null)?.debuggerHost ||
    Constants.expoConfig?.hostUri;
  const isExpoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Boolean(Constants.expoGoConfig);

  if (isExpoGo) {
    const made = AuthSession.makeRedirectUri({ path: "oauth" });
    if (made.startsWith("exp://")) return made;
    if (expoGoHost) return `exp://${expoGoHost}/--/oauth`;
  }

  return AuthSession.makeRedirectUri({ scheme: "intrihub", path: "oauth" });
}

function GoogleIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <Path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <Path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <Path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </Svg>
  );
}

export default function LoginScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, setUser } = useAuthStore();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? 44 : 48
  );

  const [step, setStep] = useState<"input" | "otp" | "password">("input");
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  // Directly navigate to Account (Profile) tab upon successful login
    const navigateAfterLogin = useCallback(() => {
    registerCustomerPushToken().catch(() => {});
    router.replace("/(tabs)/profile" as any);
  }, [router]);

  // If already authenticated, redirect immediately to Account page
  useEffect(() => {
    if (isAuthenticated && user) {
      router.replace("/(tabs)/profile" as any);
    }
  }, [isAuthenticated, user, router]);

  // Countdown timer for OTP — starts fresh whenever `step` enters "otp".
  // Timer resets (setTimer/setCanResend) happen in the handlers that trigger
  // the OTP step, so the effect body only needs to start the interval.
  useEffect(() => {
    if (step !== "otp") return;
    const interval = setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          clearInterval(interval);
          setCanResend(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [step]);

  // Deep Link listener for web-bridge Google OAuth
  useEffect(() => {
    const handleDeepLink = async (event: { url: string }) => {
      const urlStr = event.url;
      if (urlStr.includes("intrihub://") && urlStr.includes("accessToken=")) {
        try {
          WebBrowser.dismissAuthSession();
          WebBrowser.dismissBrowser();
        } catch {}
        const queryIndex = urlStr.indexOf("?");
        if (queryIndex !== -1) {
          const queryString = urlStr.substring(queryIndex + 1);
          const params = new URLSearchParams(queryString);
          const accessToken = params.get("accessToken");
          const refreshToken = params.get("refreshToken");
          const userRaw = params.get("user");

          if (accessToken && refreshToken && userRaw) {
            try {
              const userObj = JSON.parse(decodeURIComponent(userRaw));
              await setStoredTokens(accessToken, refreshToken);
              setUser(userObj);
              navigateAfterLogin();
            } catch (e) {
              console.error("Deep link parse error:", e);
            }
          }
        }
      }
    };

    const sub = Linking.addEventListener("url", handleDeepLink);
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    return () => {
      sub.remove();
    };
  }, [navigateAfterLogin, setUser]); // include stable callback deps

  const handleEmailSubmit = async () => {
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address");
      return;
    }

    setLoading(true);
    try {
      // 1. Check if user account authenticates via password (e.g. Google Play Reviewer)
      const checkRes = await checkAuthMethod(cleanEmail, "customer");
      if (checkRes.success && checkRes.loginMethod === "password") {
        setStep("password");
        setLoading(false);
        return;
      }

      // 2. Normal customer flow: dynamic Email OTP
      const res = await sendOtp(cleanEmail);
      if (res.success) {
        setStep("otp");
        setTimer(60);
        setCanResend(false);
      } else {
        setError(res.error || "Failed to send verification code. Please try again.");
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      setError(e?.response?.data?.error || e?.message || "Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async () => {
    setError("");
    if (!password) {
      setError("Please enter your account password");
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithPassword(email.trim().toLowerCase(), password, "customer");
      if (res.success && res.user) {
        setUser(res.user);
        navigateAfterLogin();
      } else {
        setError(res.error || "Invalid password. Please check your credentials.");
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string; message?: string } }; message?: string };
      setError(e?.response?.data?.error || e?.response?.data?.message || e?.message || "Failed to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError("");
    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit verification code");
      return;
    }

    setLoading(true);
    try {
      const res = await verifyOtp({
        emailOrPhone: email.trim().toLowerCase(),
        otp: cleanOtp,
        name: name.trim() || undefined,
      });

      if (res.success && res.user) {
        setUser(res.user);
        navigateAfterLogin();
      } else {
        setError(res.error || "Invalid verification code. Please try again.");
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      setError(e?.response?.data?.error || e?.message || "Failed to verify code");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!canResend || loading) return;
    setError("");
    setLoading(true);
    try {
      const res = await sendOtp(email.trim().toLowerCase());
      if (res.success) {
        setTimer(60);
        setCanResend(false);
        setOtp("");
      } else {
        setError(res.error || "Failed to resend code");
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string; message?: string } }; message?: string };
      setError(e?.response?.data?.error || e?.response?.data?.message || e?.message || "Failed to resend verification code");
    } finally {
      setLoading(false);
    }
  };

  const handleGooglePress = async () => {
    setError("");
    setGoogleLoading(true);

    try {
      if (Platform.OS === "web") {
        if (typeof window !== "undefined") {
          window.location.href = "https://www.intrihub.com/api/auth/google";
        }
        return;
      }

      const redirectUrl = getOAuthRedirectUrl();
      const authUrl = `https://www.intrihub.com/api/auth/google?intent=mobile&redirect_to=${encodeURIComponent(
        redirectUrl
      )}`;

      // Log the exact URLs so they appear in crash logs / Metro for debugging
      console.log("[Google OAuth] authUrl:", authUrl);
      console.log("[Google OAuth] redirectUrl:", redirectUrl);

      let result;
      try {
        result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl, {
          preferEphemeralSession: false,
          showInRecents: true,
        });
      } catch (browserErr) {
        console.warn("[Google OAuth] openAuthSessionAsync failed, falling back to Linking:", browserErr);
        await Linking.openURL(authUrl);
        return;
      }

      if (result && result.type === "success" && result.url) {
        const urlStr = result.url;
        const queryIndex = urlStr.indexOf("?");
        if (queryIndex !== -1) {
          const queryString = urlStr.substring(queryIndex + 1);
          const params = new URLSearchParams(queryString);
          const accessToken = params.get("accessToken");
          const refreshToken = params.get("refreshToken");
          const userRaw = params.get("user");

          if (accessToken && refreshToken && userRaw) {
            // Guard JSON.parse independently — a bad payload must never cause
            // the outer catch to re-open the auth URL (infinite loop risk).
            let userObj: unknown;
            try {
              userObj = JSON.parse(decodeURIComponent(userRaw));
            } catch (parseErr) {
              console.error("[Google OAuth] Failed to parse user payload:", parseErr, "raw:", userRaw);
              setError("Sign-in succeeded but user data could not be read. Please try again.");
              return;
            }
            await setStoredTokens(accessToken, refreshToken);
            setUser(userObj as Parameters<typeof setUser>[0]);
            navigateAfterLogin();
            return;
          }
        }
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      console.error("Google login error:", e);
      // Final fallback to system browser
      try {
        const redirectUrl = getOAuthRedirectUrl();
        const authUrl = `https://www.intrihub.com/api/auth/google?intent=mobile&redirect_to=${encodeURIComponent(
          redirectUrl
        )}`;
        await Linking.openURL(authUrl);
      } catch {
        setError(e?.message || "Google Sign-In was cancelled or failed.");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleTermsOfUse = () => {
    router.push("/terms" as Parameters<typeof router.push>[0]);
  };

  const handlePrivacyPolicy = () => {
    router.push("/privacy" as Parameters<typeof router.push>[0]);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: topPadding }]} keyboardShouldPersistTaps="handled">
        {/* Top Header Row */}
        <View style={styles.topNav}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              if (step === "otp" || step === "password") {
                setStep("input");
                setOtp("");
                setPassword("");
                setError("");
              } else {
                router.back();
              }
            }}
          >
            {step === "otp" || step === "password" ? (
              <ChevronLeft size={20} color={COLORS.text} />
            ) : (
              <ArrowLeft size={20} color={COLORS.text} />
            )}
          </TouchableOpacity>

          <View style={styles.badgeRow}>
            <View style={styles.secureBadge}>
              <ShieldCheck size={13} color={COLORS.accentOrange} style={{ marginRight: 4 }} />
              <Text style={styles.secureBadgeText}>{tText("Secure Login")}</Text>
            </View>
          </View>
        </View>

        {/* Brand Banner */}
        <View style={styles.brandSection}>
          <View style={styles.logoRow}>
            <Image
              source={require("../../assets/intri-web-logo.png")} // eslint-disable-line @typescript-eslint/no-require-imports
              style={styles.brandLogo}
              contentFit="contain"
              transition={150}
              alt=""
            />
          </View>
          <Text style={styles.brandTitle}>
            {step === "input"
              ? tText("Welcome to Intrihub")
              : step === "password"
              ? "Account Sign In"
              : "Verify Your Email"}
          </Text>
          <Text style={styles.brandSubtitle}>
            {step === "input"
              ? tText("India's interior & construction supply marketplace")
              : step === "password"
              ? `Enter your account password for ${email}`
              : `We've sent a 6-digit verification code to ${email}`}
          </Text>
        </View>

        {/* Error Alert */}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {step === "input" ? (
          <View style={[styles.formCard, SHADOWS.sm]}>
            {/* 1. Continue with Google Button (Top Primary) */}
            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGooglePress}
              disabled={loading || googleLoading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <ActivityIndicator color={COLORS.primary} size="small" />
              ) : (
                <>
                  <View style={styles.googleLeft}>
                    <GoogleIcon />
                    <Text style={styles.googleButtonText}>{tText("Continue with Google")}</Text>
                  </View>
                  <View style={styles.fastestBadge}>
                    <Text style={styles.fastestText}>{tText("FASTEST")}</Text>
                  </View>
                </>
              )}
            </TouchableOpacity>

            {/* 2. Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{tText("OR")}</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Login method: email or mobile number */}
            <View style={styles.methodTabs}>
              {(["email", "phone"] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.methodTab, loginMethod === m && styles.methodTabActive]}
                  onPress={() => {
                    setLoginMethod(m);
                    setError("");
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.methodTabText, loginMethod === m && styles.methodTabTextActive]}>
                    {m === "email" ? tText("Email") : tText("Mobile number")}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {loginMethod === "phone" ? (
              <WhatsAppPhoneLogin
                onVerified={(res) => {
                  if (res.user) setUser(res.user);
                  navigateAfterLogin();
                }}
              />
            ) : (
            <>
            {/* 3. Email Input */}
            <Text style={styles.label}>{tText("Work or Personal Email *")}</Text>
            <View style={styles.inputWithIcon}>
              <Mail size={18} color={COLORS.textMuted} style={styles.fieldIcon} />
              <TextInput
                style={styles.inputIconText}
                placeholder="name@example.com"
                placeholderTextColor="#94a3b8"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoCorrect={false}
              />
            </View>

            {/* Optional Full Name Input */}
            <Text style={styles.label}>{tText("Full Name (Optional)")}</Text>
            <TextInput
              style={styles.input}
              placeholder={tText("e.g. IntriHub")}
              placeholderTextColor={COLORS.textTertiary}
              value={name}
              onChangeText={setName}
            />

            {/* 4. Continue with Email Button */}
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleEmailSubmit}
              disabled={loading || googleLoading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textWhite} size="small" />
              ) : (
                <View style={styles.btnRow}>
                  <Text style={styles.primaryButtonText}>{tText("Continue")}</Text>
                  <ArrowRight size={16} color={COLORS.textWhite} style={{ marginLeft: 8 }} />
                </View>
              )}
            </TouchableOpacity>
            </>
            )}
          </View>
        ) : step === "password" ? (
          /* Password Verification Step (Dedicated Reviewer / Password-enabled customer) */
          <View style={[styles.formCard, SHADOWS.sm]}>
            <View style={styles.otpHeaderIcon}>
              <KeyRound size={26} color={COLORS.primary} />
            </View>
            <Text style={styles.formHeading}>{tText("Enter Password")}</Text>
            <Text style={styles.formSub}>
              {tText("Account password for")} <Text style={styles.highlight}>{email}</Text>
            </Text>

            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder={tText("Enter account password")}
                placeholderTextColor={COLORS.textTertiary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoFocus
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                {showPassword ? (
                  <EyeOff size={20} color={COLORS.textTertiary} />
                ) : (
                  <Eye size={20} color={COLORS.textTertiary} />
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handlePasswordSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textWhite} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>{tText("Sign In")}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.changeBtn}
              onPress={() => {
                setStep("input");
                setPassword("");
                setError("");
              }}
              disabled={loading}
            >
              <Text style={styles.changeBtnText}>{tText("Back to Email Entry")}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* OTP Verification Step */
          <View style={[styles.formCard, SHADOWS.sm]}>
            <View style={styles.otpHeaderIcon}>
              <Lock size={26} color={COLORS.primary} />
            </View>
            <Text style={styles.formHeading}>{tText("Enter 6-Digit Code")}</Text>
            <Text style={styles.formSub}>
              {tText("Enter the code sent to")} <Text style={styles.highlight}>{email}</Text>
            </Text>

            <TextInput
              style={styles.otpInput}
              placeholder="••••••"
              placeholderTextColor="#94a3b8"
              value={otp}
              onChangeText={setOtp}
              keyboardType="numeric"
              maxLength={6}
              autoFocus
            />

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleVerifyOtp}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textWhite} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>{tText("Verify & Sign In")}</Text>
              )}
            </TouchableOpacity>

            {/* Resend Timer / Action */}
            <View style={styles.resendRow}>
              {canResend ? (
                <TouchableOpacity
                  onPress={handleResendOtp}
                  disabled={loading}
                  style={styles.resendBtn}
                >
                  <RotateCw size={14} color={COLORS.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.resendText}>{tText("Resend Code")}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.timerText}>
                  {tText("Resend code in")} <Text style={styles.timerCount}>{timer}s</Text>
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.changeBtn}
              onPress={() => {
                setStep("input");
                setOtp("");
                setError("");
              }}
              disabled={loading}
            >
              <Text style={styles.changeBtnText}>{tText("Back to Email Entry")}</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.termsText}>
          {tText("By continuing, you agree to Intrihub&apos;s")}{"\n"}
          <Text style={styles.termsLink} onPress={handleTermsOfUse}>
            {tText("Terms of Use")} </Text>{" "}
          {tText("and")}{" "}
          <Text style={styles.termsLink} onPress={handlePrivacyPolicy}>
            {tText("Privacy Policy")} </Text>
          .
        </Text>

        {/* Founder & Developer Credit Footer */}
        <View style={styles.creditSection}>
          <Text style={styles.creditText}>{tText("Developed by Sahil Sheikh")}</Text>
          <Text style={styles.creditText}>{tText("Founder & CEO — Sahil Sheikh")}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  methodTabs: { flexDirection: "row", backgroundColor: "#f1f5f9", borderRadius: 12, padding: 4, marginBottom: 14, gap: 4 },
  methodTab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: "center" },
  methodTabActive: { backgroundColor: "#ffffff", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  methodTabText: { fontSize: 13, fontWeight: "700", color: "#64748b" },
  methodTabTextActive: { color: COLORS.primary, fontWeight: "800" },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.xl,
    paddingTop: Platform.OS === "android" ? 44 : 20,
  },
  topNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  intriBadge: {
    backgroundColor: COLORS.accentOrange,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    marginRight: 8,
  },
  intriBadgeText: {
    color: COLORS.textWhite,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  secureBadge: {
    flexDirection: "row",
    alignItems: "center",
  },
  secureBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  brandSection: {
    marginBottom: 24,
  },
  logoRow: {
    alignItems: "flex-start",
    marginBottom: 14,
  },
  brandLogo: {
    width: 140,
    height: 38,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: COLORS.primary,
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  errorText: {
    backgroundColor: "#fee2e2",
    color: COLORS.error,
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 16,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  googleLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  googleButtonText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "800",
    marginLeft: 12,
  },
  fastestBadge: {
    backgroundColor: COLORS.accentOrange,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.sm,
  },
  fastestText: {
    color: COLORS.textWhite,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.textMuted,
    marginHorizontal: 12,
    letterSpacing: 0.8,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  inputWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  fieldIcon: {
    marginRight: 8,
  },
  inputIconText: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
  },
  input: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 18,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  btnRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: COLORS.textWhite,
    fontSize: 14,
    fontWeight: "800",
  },
  otpHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(5, 42, 81, 0.08)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
  },
  formHeading: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.text,
    textAlign: "center",
  },
  formSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 18,
    textAlign: "center",
  },
  highlight: {
    fontWeight: "700",
    color: COLORS.primary,
  },
  otpInput: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingVertical: 13,
    fontSize: 24,
    fontWeight: "800",
    color: COLORS.primary,
    textAlign: "center",
    letterSpacing: 8,
    marginBottom: 18,
  },
  resendRow: {
    alignItems: "center",
    marginTop: 14,
  },
  resendBtn: {
    flexDirection: "row",
    alignItems: "center",
  },
  resendText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  timerText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  timerCount: {
    fontWeight: "800",
    color: COLORS.primary,
  },
  changeBtn: {
    alignItems: "center",
    marginTop: 14,
  },
  changeBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  eyeBtn: {
    padding: 6,
  },
  termsText: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 16,
  },
  termsLink: {
    color: COLORS.primary,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  creditSection: {
    marginTop: 18,
    paddingBottom: 24,
    alignItems: "center",
  },
  creditText: {
    fontSize: 11,
    fontWeight: "500",
    color: COLORS.textMuted,
    lineHeight: 16,
  },
});

