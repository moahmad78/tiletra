import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import { Eye, EyeOff } from "lucide-react-native";
import WhatsAppPhoneLogin from "../../src/components/WhatsAppPhoneLogin";
import {
  LC,
  CodeBoxes,
  ErrorText,
  FieldHeader,
  GoogleButton,
  PrimaryButton,
  SentTo,
  TextField,
  Title,
  TruckProgress,
  YoureIn,
  fmtClock,
  loginStyles,
} from "../../src/components/login-kit";
import { loginWithGoogle, sendOtp, verifyOtp, checkAuthMethod, loginWithPassword, resetAuthLockout } from "../../src/api/auth";
import { apiClient, setStoredTokens, clearStoredTokens } from "../../src/api/client";
import { useAuthStore } from "../../src/store/authStore";
import { registerDevicePushToken } from "../../src/hooks/usePushNotifications";
import { useTranslation } from "../../src/store/i18nStore";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  "602084779648-k1gfeq3u4vein82tvt93d1iv5t43b8oh.apps.googleusercontent.com";
const GOOGLE_ANDROID_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
  "602084779648-bdifn2cbd0n0tp3qq1elju4iqh6hvb5a.apps.googleusercontent.com";
const GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "";

const isReviewerBypassEnabled =
  __DEV__ || process.env.EXPO_PUBLIC_ENABLE_REVIEWER_BYPASS === "true";

export default function BusinessLoginScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const searchParams = useLocalSearchParams<{ error?: string }>();
  const insets = useSafeAreaInsets();
  const { setUser } = useAuthStore();

  const [step, setStep] = useState<"input" | "otp" | "password" | "unapproved" | "done">("input");
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("phone");
  const [portalMode, setPortalMode] = useState<"vendor" | "cpo">("vendor");
  const [email, setEmail] = useState("");
  const [name] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  // Display error redirected from oauth.tsx or deep link guards
  useEffect(() => {
    if (searchParams?.error) {
      setError(String(searchParams.error));
    }
  }, [searchParams?.error]);

  // Dedicated Unapproved / Not Found state
  const [unapprovedDetails, setUnapprovedDetails] = useState<{
    reason: "NOT_FOUND" | "PENDING_APPROVAL" | "SUSPENDED" | "REJECTED" | "UNAPPROVED";
    message: string;
    vendorName?: string;
    attemptedEmail: string;
  }>({
    reason: "NOT_FOUND",
    message: "",
    attemptedEmail: "",
  });

  // Brute-force IP Lockout countdown state
  const [isLocked, setIsLocked] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [resettingLockout, setResettingLockout] = useState(false);

  const handleAdminResetLockout = async () => {
    setResettingLockout(true);
    try {
      await resetAuthLockout(email.trim());
    } catch (e) {
      console.warn("Reset lockout network notice:", e);
    } finally {
      setIsLocked(false);
      setLockoutSeconds(0);
      setError("");
      setResettingLockout(false);
    }
  };

  // Countdown timer for OTP
  useEffect(() => {
    if (step !== "otp") return;
    if (timer <= 0) {
      setCanResend(true);
      return;
    }
    const interval = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(interval);
  }, [step, timer]);

  // Countdown timer for IP Lockout
  useEffect(() => {
    if (!isLocked || lockoutSeconds <= 0) {
      if (isLocked && lockoutSeconds <= 0) {
        setIsLocked(false);
        setError("");
      }
      return;
    }
    const interval = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          setIsLocked(false);
          setError("");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isLocked, lockoutSeconds]);

  const handleLockoutResponse = (errData: any) => {
    if (isReviewerBypassEnabled && email.trim().toLowerCase() === "bizreview@intrihub.com") {
      setIsLocked(false);
      setLockoutSeconds(0);
      return;
    }
    if (errData?.locked === true) {
      const seconds = errData.retryAfterSeconds || 900;
      setIsLocked(true);
      setLockoutSeconds(seconds);
    }
  };

  const formatLockoutTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  /** Email and password logins: show "You're in", then route. */
  const finishEmailLogin = (user: any) => {
    if (user?.role === "vendor" || user?.role === "admin" || user?.role === "superadmin" || user?.role === "cpo") {
      setStep("done");
      setTimeout(() => handleRoleRouting(user), 800);
    } else {
      handleRoleRouting(user);
    }
  };

  const handleRoleRouting = (user: any) => {
    registerDevicePushToken().catch(() => {});
    if (user.role === "vendor") {
      setUser(user);
      router.replace("/(vendor)/dashboard" as any);
    } else if (user.role === "admin" || user.role === "superadmin" || user.role === "cpo") {
      setUser(user);
      router.replace("/(admin)/dashboard" as any);
    } else {
      // User is not a registered vendor or admin:
      // Return immediately to login page with an error banner - NO website redirect, NO delay!
      clearStoredTokens();
      setError("This email does not exist as an approved vendor, CPO or admin account. Please sign in with your registered vendor email.");
      setStep("input");
    }
  };

  // Note: All app-wide deep linking is handled centrally in oauth.tsx
  // No duplicate Linking.addEventListener is kept here to eliminate race conditions.

  const handleGoogleLogin = async () => {
    if (isLocked) return;
    setGoogleLoading(true);
    setError("");

    try {
      if (Platform.OS === "web") {
        if (typeof window !== "undefined") {
          window.location.href = "https://www.intrihub.com/api/auth/google?intent=business";
        }
        return;
      }

      // Automatically generates exp:// in Expo Go and intrihub-biz:// in standalone builds
      const redirectUrl = AuthSession.makeRedirectUri({
        path: "oauth",
      });

      const authUrl = `https://www.intrihub.com/api/auth/google?intent=business&redirect_to=${encodeURIComponent(
        redirectUrl
      )}`;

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
        // Hand off directly to oauth.tsx so there is strictly ONE handler
        const queryIndex = result.url.indexOf("?");
        if (queryIndex !== -1) {
          const qs = result.url.substring(queryIndex + 1);
          const sp = new URLSearchParams(qs);
          const accessToken = sp.get("accessToken") || undefined;
          const refreshToken = sp.get("refreshToken") || undefined;
          const user = sp.get("user") || undefined;
          if (accessToken && refreshToken && user) {
            router.replace({
              pathname: "/oauth",
              params: { accessToken, refreshToken, user },
            } as any);
            return;
          }
        }
      }
    } catch (err: any) {
      console.error("[Google OAuth] Login error:", err);
      setError(err?.message || "Google Sign-In was cancelled or failed.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendOtp = async () => {
    if (loading) return;
    if (isLocked) return;
    if (!email.trim()) {
      setError("Please enter your business email");
      return;
    }

    // Google Play Console Reviewer Direct Password Route (enabled in dev, preview, or with EXPO_PUBLIC_ENABLE_REVIEWER_BYPASS)
    if (isReviewerBypassEnabled && email.trim().toLowerCase() === "bizreview@intrihub.com") {
      setStep("password");
      setPassword("");
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // 1. Dynamic pre-auth method lookup
      const methodCheck = await checkAuthMethod(email.trim());

      if (!methodCheck.success) {
        handleLockoutResponse(methodCheck);
        if (methodCheck.reason) {
          setUnapprovedDetails({
            reason: methodCheck.reason,
            message: methodCheck.error || "This email is not registered as an approved vendor.",
            vendorName: methodCheck.vendorName,
            attemptedEmail: email.trim(),
          });
          setStep("unapproved");
        } else {
          setError(methodCheck.error || "Failed to verify vendor account");
        }
        return;
      }

      // 2. Send OTP (Primary authentication method per requirements)
      const res = await sendOtp(email.trim());
      if (res.success) {
        setStep("otp");
        setTimer(60);
        setCanResend(false);
      } else {
        handleLockoutResponse(res);
        if (res.reason) {
          setUnapprovedDetails({
            reason: res.reason,
            message: res.error || "This email is not registered as an approved vendor.",
            vendorName: res.vendorName,
            attemptedEmail: email.trim(),
          });
          setStep("unapproved");
        } else {
          setError(res.error || "Failed to send OTP code.");
        }
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      handleLockoutResponse(errData);
      if (errData?.reason) {
        setUnapprovedDetails({
          reason: errData.reason,
          message: errData.error || "This email is not registered as an approved vendor.",
          vendorName: errData.vendorName,
          attemptedEmail: email.trim(),
        });
        setStep("unapproved");
      } else {
        setError(errData?.error || err.message || "Network error. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    if (isLocked) return;
    if (!password) {
      setError("Please enter your vendor password");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await loginWithPassword({
        email: email.trim(),
        password,
      });

      if (res.success && res.user) {
        finishEmailLogin(res.user);
      } else {
        handleLockoutResponse(res);
        setError(res.error || "Invalid password. Please try again.");
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      handleLockoutResponse(errData);
      setError(errData?.error || err.message || "Password login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (code?: string) => {
    if (isLocked) return;
    const value = (code ?? otp).trim();
    if (value.length < 6) {
      setError("Please enter the 6-digit OTP code");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await verifyOtp({
        emailOrPhone: email.trim(),
        otp: value,
        name: name.trim() || undefined,
      });

      if (res.success && res.user) {
        finishEmailLogin(res.user);
      } else {
        handleLockoutResponse(res);
        setError(res.error || "Invalid verification code");
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      handleLockoutResponse(errData);
      setError(errData?.error || err.message || "OTP verification failed");
    } finally {
      setLoading(false);
    }
  };

  const hit = { top: 10, bottom: 10, left: 10, right: 10 };
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const phoneAllowed = portalMode === "vendor";
  const useEmail = !phoneAllowed || loginMethod === "email";
  const progress =
    step === "done" ? 100 : step === "otp" || step === "password" ? 45 + otp.length * 4 : step === "unapproved" ? 25 : emailValid ? 25 : 0;

  const backToInput = () => {
    setStep("input");
    setOtp("");
    setPassword("");
    setError("");
  };

  const titleRow = (
    <View style={styles.titleRow}>
      <Title>{tText("Log in")}</Title>
      <View style={styles.segment}>
        {(["vendor", "cpo"] as const).map((m) => (
          <TouchableOpacity
            key={m}
            onPress={() => {
              setPortalMode(m);
              setError("");
            }}
            style={[styles.segmentBtn, portalMode === m && styles.segmentBtnOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: portalMode === m }}
          >
            <Text style={styles.segmentText}>{m === "vendor" ? tText("Vendor") : "CPO"}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const lockBanner = isLocked ? (
    <View style={styles.lockBox}>
      <Text style={styles.lockTitle}>{tText("Too many attempts")}</Text>
      <Text style={styles.lockText}>
        {tText("Try again in")} {formatLockoutTime(lockoutSeconds)}
      </Text>
      {__DEV__ ? (
        <TouchableOpacity onPress={handleAdminResetLockout} disabled={resettingLockout} style={styles.lockReset}>
          <Text style={styles.lockResetText}>{resettingLockout ? "…" : "Tester: clear lockout"}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  ) : null;

  const footer = (
    <View>
      <View style={loginStyles.gap} />
      <GoogleButton title={tText("Continue with Google")} onPress={handleGoogleLogin} loading={googleLoading} disabled={isLocked || loading} />
      <View style={styles.applyRow}>
        <Text style={loginStyles.muted}>{tText("New vendor?")} </Text>
        <TouchableOpacity onPress={() => router.push("/(auth)/apply-vendor" as any)} hitSlop={hit}>
          <Text style={styles.applyLink}>{tText("Apply")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const unapprovedTitle =
    unapprovedDetails.reason === "PENDING_APPROVAL"
      ? tText("Application under review")
      : unapprovedDetails.reason === "SUSPENDED"
      ? tText("Account suspended")
      : unapprovedDetails.reason === "REJECTED"
      ? tText("Application not approved")
      : tText("Email not registered");

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topNav}>
          <Image
            source={require("../../assets/intri-web-logo.png")} // eslint-disable-line @typescript-eslint/no-require-imports
            style={styles.brandLogo}
            contentFit="contain"
            alt="IntriHub"
          />
          <TouchableOpacity onPress={() => router.push("/(auth)/support" as any)} hitSlop={hit}>
            <Text style={styles.help}>{tText("Help")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {lockBanner}
          {!useEmail ? (
            <WhatsAppPhoneLogin
              header={titleRow}
              switchLabel={tText("Use email")}
              onSwitch={() => {
                setLoginMethod("email");
                setError("");
              }}
              footer={footer}
              onVerified={(res) => res.user && handleRoleRouting(res.user)}
            />
          ) : (
            <View>
              <TruckProgress value={progress} />
              {step === "done" ? (
                <YoureIn title={tText("You're in")} />
              ) : step === "input" ? (
                <View>
                  {titleRow}
                  <View style={styles.block}>
                    <FieldHeader
                      label={tText("Email")}
                      action={phoneAllowed ? tText("Use mobile") : undefined}
                      underline
                      onAction={() => {
                        setLoginMethod("phone");
                        setError("");
                      }}
                    />
                    <TextField
                      label={tText("Email")}
                      value={email}
                      onChange={(v) => {
                        setEmail(v);
                        if (error) setError("");
                      }}
                      placeholder="name@company.com"
                      keyboardType="email-address"
                      onSubmit={handleSendOtp}
                    />
                    <ErrorText>{isLocked ? "" : error}</ErrorText>
                  </View>
                  <PrimaryButton title={tText("Get code")} onPress={handleSendOtp} loading={loading} disabled={!emailValid || isLocked || googleLoading} />
                  {footer}
                </View>
              ) : step === "password" ? (
                <View>
                  <Title>{tText("Enter password")}</Title>
                  <SentTo label={tText("Email") + " ·"} value={email.trim()} onEdit={backToInput} editLabel={tText("Edit")} />
                  <View style={styles.block}>
                    <TextField
                      label={tText("Password")}
                      value={password}
                      onChange={setPassword}
                      placeholder={tText("Account password")}
                      secure={!showPassword}
                      autoFocus
                      onSubmit={handlePasswordLogin}
                      right={
                        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={hit}>
                          {showPassword ? <EyeOff size={20} color={LC.muted} /> : <Eye size={20} color={LC.muted} />}
                        </TouchableOpacity>
                      }
                    />
                    <ErrorText>{isLocked ? "" : error}</ErrorText>
                  </View>
                  <PrimaryButton title={tText("Log in")} onPress={handlePasswordLogin} loading={loading} disabled={!password || isLocked} />
                </View>
              ) : step === "otp" ? (
                <View>
                  <Title>{tText("Enter code")}</Title>
                  <SentTo label={tText("Email") + " ·"} value={email.trim()} onEdit={backToInput} editLabel={tText("Edit")} />
                  <CodeBoxes
                    value={otp}
                    onChange={(v) => {
                      setOtp(v);
                      if (error) setError("");
                    }}
                    onComplete={handleVerifyOtp}
                    error={Boolean(error)}
                    disabled={loading || isLocked}
                  />
                  <ErrorText>{isLocked ? "" : error}</ErrorText>
                  <View style={[loginStyles.row, styles.codeFoot]}>
                    {canResend ? (
                      <TouchableOpacity
                        onPress={() => {
                          setOtp("");
                          handleSendOtp();
                        }}
                        disabled={loading || isLocked}
                        hitSlop={hit}
                      >
                        <Text style={loginStyles.link}>{tText("Resend code")}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={loginStyles.muted}>
                        {tText("Resend in")} {fmtClock(timer)}
                      </Text>
                    )}
                  </View>
                </View>
              ) : (
                <View>
                  <Title>{unapprovedTitle}</Title>
                  <SentTo label="" value={unapprovedDetails.attemptedEmail} onEdit={backToInput} editLabel={tText("Edit")} />
                  <Text style={styles.unapprovedText}>{unapprovedDetails.message}</Text>
                  <Text style={[loginStyles.muted, styles.unapprovedInfo]}>
                    {unapprovedDetails.reason === "PENDING_APPROVAL"
                      ? tText("We check GST and trade documents within 24–48 hours and notify you as soon as your store is approved.")
                      : unapprovedDetails.reason === "SUSPENDED" || unapprovedDetails.reason === "REJECTED"
                      ? tText("Please contact partner support for help or to send clarification documents.")
                      : tText("Only approved vendors can use IntriHub Business. Apply now to start selling.")}
                  </Text>
                  {unapprovedDetails.reason === "NOT_FOUND" || unapprovedDetails.reason === "REJECTED" ? (
                    <PrimaryButton title={tText("Apply as a vendor")} onPress={() => router.push("/(auth)/apply-vendor" as any)} />
                  ) : (
                    <PrimaryButton title={tText("Contact partner support")} onPress={() => router.push("/(auth)/support" as any)} />
                  )}
                  <TouchableOpacity onPress={backToInput} style={styles.altLink}>
                    <Text style={[loginStyles.link, loginStyles.center]}>{tText("Try a different email")}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>

        <View style={styles.warehouse}>
          <Image
            source={require("../../assets/login-warehouse.webp")} // eslint-disable-line @typescript-eslint/no-require-imports
            style={styles.warehouseImg}
            contentFit="cover"
            contentPosition={{ left: "58%", bottom: 0 }}
            alt=""
          />
          <LinearGradient colors={[LC.bg, "rgba(243,247,252,0)"]} style={styles.warehouseFade} pointerEvents="none" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: LC.bg },
  scrollContent: { flexGrow: 1 },
  topNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, marginBottom: 22 },
  brandLogo: { width: 150, height: 44 },
  help: { fontSize: 16, fontWeight: "800", color: LC.ink },
  body: { paddingHorizontal: 24 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  segment: { flexDirection: "row", backgroundColor: "#E6EDF5", borderRadius: 16, padding: 5 },
  segmentBtn: { paddingHorizontal: 16, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segmentBtnOn: { backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { fontSize: 15, fontWeight: "800", color: LC.ink },
  block: { marginTop: 22, marginBottom: 18 },
  codeFoot: { marginTop: 28 },
  applyRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 18 },
  applyLink: { fontSize: 15, fontWeight: "800", color: "#B4400F" },
  lockBox: { backgroundColor: "#FFF1EB", borderRadius: 16, padding: 14, marginBottom: 16 },
  lockTitle: { fontSize: 15, fontWeight: "800", color: LC.error },
  lockText: { fontSize: 14, color: LC.error, marginTop: 4 },
  lockReset: { marginTop: 8 },
  lockResetText: { fontSize: 13, fontWeight: "700", color: LC.error, textDecorationLine: "underline" },
  unapprovedText: { fontSize: 16, color: LC.ink, marginTop: 18, lineHeight: 23 },
  unapprovedInfo: { marginTop: 10, marginBottom: 22, lineHeight: 21 },
  altLink: { marginTop: 18, paddingVertical: 6 },
  warehouse: { width: "100%", height: 250, marginTop: "auto", paddingTop: 24, overflow: "hidden" },
  warehouseFade: { position: "absolute", left: 0, right: 0, top: 0, height: 90 },
  warehouseImg: { width: "170%", height: "100%", marginLeft: "-42%" },
});
