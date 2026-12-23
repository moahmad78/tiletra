import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { X, Eye, EyeOff } from "lucide-react-native";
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

export default function LoginScreen() {
  const { tText } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, setUser } = useAuthStore();

  const topPadding = Math.max(
    insets.top + (Platform.OS === "android" ? 6 : 8),
    Platform.OS === "android" ? 44 : 48
  );

  const [step, setStep] = useState<"input" | "otp" | "password" | "done">("input");
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("phone");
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

  // Directly navigate to Account (Profile) tab upon successful login
    const navigateAfterLogin = useCallback(() => {
    registerCustomerPushToken().catch(() => {});
    router.replace("/(tabs)/profile" as any);
  }, [router]);

  /** Email and password logins: show "You're in", then leave. */
  const finishEmailLogin = (loggedIn: Parameters<typeof setUser>[0]) => {
    setStep("done");
    setTimeout(() => {
      setUser(loggedIn);
      navigateAfterLogin();
    }, 800);
  };

  const backToInput = () => {
    setStep("input");
    setOtp("");
    setPassword("");
    setError("");
  };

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
        finishEmailLogin(res.user);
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

  const handleVerifyOtp = async (code?: string) => {
    setError("");
    const cleanOtp = (code ?? otp).trim();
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
        finishEmailLogin(res.user);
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

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)" as any);
  };

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const progress =
    step === "done" ? 100 : step === "otp" || step === "password" ? 45 + otp.length * 4 : emailValid ? 25 : 0;

  const footer = (
    <View>
      <View style={loginStyles.gap} />
      <GoogleButton title={tText("Continue with Google")} onPress={handleGooglePress} loading={googleLoading} disabled={loading} />
      <Text style={[loginStyles.muted, loginStyles.center, styles.terms]}>
        {tText("By continuing, you accept our")}{" "}
        <Text style={styles.termsLink} onPress={handleTermsOfUse}>
          {tText("Terms")}
        </Text>{" "}
        &{" "}
        <Text style={styles.termsLink} onPress={handlePrivacyPolicy}>
          {tText("Privacy")}
        </Text>
      </Text>
    </View>
  );

  const loginTitle = <Title>{tText("Log in")}</Title>;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: topPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topNav}>
          <Image
            source={require("../../assets/intri-web-logo.png")} // eslint-disable-line @typescript-eslint/no-require-imports
            style={styles.brandLogo}
            contentFit="contain"
            alt="IntriHub"
          />
          <TouchableOpacity onPress={goBack} style={styles.closeBtn} accessibilityLabel={tText("Close")} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <X size={28} color={LC.ink} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {loginMethod === "phone" ? (
            <WhatsAppPhoneLogin
              header={loginTitle}
              switchLabel={tText("Use email")}
              onSwitch={() => {
                setLoginMethod("email");
                setError("");
              }}
              footer={footer}
              onVerified={(res) => {
                if (res.user) setUser(res.user);
                navigateAfterLogin();
              }}
            />
          ) : (
            <View>
              <TruckProgress value={progress} />
              {step === "done" ? (
                <YoureIn title={tText("You're in")} />
              ) : step === "input" ? (
                <View>
                  {loginTitle}
                  <View style={styles.block}>
                    <FieldHeader
                      label={tText("Email")}
                      action={tText("Use mobile")}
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
                      onSubmit={handleEmailSubmit}
                    />
                    <ErrorText>{error}</ErrorText>
                  </View>
                  <PrimaryButton title={tText("Get code")} onPress={handleEmailSubmit} loading={loading} disabled={!emailValid || googleLoading} />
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
                      onSubmit={handlePasswordSubmit}
                      right={
                        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                          {showPassword ? <EyeOff size={20} color={LC.muted} /> : <Eye size={20} color={LC.muted} />}
                        </TouchableOpacity>
                      }
                    />
                    <ErrorText>{error}</ErrorText>
                  </View>
                  <PrimaryButton title={tText("Log in")} onPress={handlePasswordSubmit} loading={loading} disabled={!password} />
                </View>
              ) : (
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
                    disabled={loading}
                  />
                  <ErrorText>{error}</ErrorText>
                  <View style={[loginStyles.row, styles.codeFoot]}>
                    {canResend ? (
                      <TouchableOpacity onPress={handleResendOtp} disabled={loading} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Text style={loginStyles.link}>{tText("Resend code")}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={loginStyles.muted}>
                        {tText("Resend in")} {fmtClock(timer)}
                      </Text>
                    )}
                  </View>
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
        <Text style={styles.creditText}>IntriHub Private Limited</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: LC.bg },
  scrollContent: { flexGrow: 1, paddingBottom: 24 },
  topNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, marginBottom: 22 },
  brandLogo: { width: 150, height: 44 },
  closeBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center", marginRight: -8 },
  body: { paddingHorizontal: 24 },
  block: { marginTop: 22, marginBottom: 18 },
  codeFoot: { marginTop: 28 },
  terms: { marginTop: 18, fontSize: 14 },
  termsLink: { fontWeight: "800", color: LC.ink, textDecorationLine: "underline" },
  warehouse: { width: "100%", height: 250, marginTop: "auto", paddingTop: 24, overflow: "hidden" },
  warehouseFade: { position: "absolute", left: 0, right: 0, top: 0, height: 90 },
  warehouseImg: { width: "170%", height: "100%", marginLeft: "-42%" },
  creditText: { textAlign: "center", fontSize: 12, color: LC.muted, marginTop: 10 },
});
