/**
 * Mobile-number login with WhatsApp.
 *
 * Main flow: enter number -> we send a 6-digit OTP on WhatsApp -> type it here -> logged in.
 * Fallback: if the OTP could not be sent, or the user taps "Log in via WhatsApp", they send a
 * pre-typed message from WhatsApp and we poll the server every 2s (and when the app comes back
 * to the foreground) until it is confirmed.
 */
import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Linking, AppState } from "react-native";
import { MessageCircle, Phone, RotateCw, KeyRound } from "lucide-react-native";
import { startPhoneLogin, checkPhoneLogin, verifyPhoneOtp } from "../api/auth";
import { useTranslation } from "../store/i18nStore";

const GREEN = "#25D366";
const NAVY = "#052A51";
const ORANGE = "#F26522";
const OTP_LEN = 6;
/** After this long on the OTP screen, the WhatsApp fallback link is highlighted. */
const FALLBACK_HINT_SECONDS = 45;

type Started = {
  requestId: string;
  secret: string;
  code: string;
  whatsappLink: string;
  whatsappNumber: string;
  expiresIn: number;
  otpSent?: boolean;
  resendIn?: number;
};

export default function WhatsAppPhoneLogin({
  onVerified,
  onDenied,
}: {
  /** Tokens are already stored when this runs. */
  onVerified: (res: any) => void;
  /** Server refused after verification (e.g. vendor not approved). */
  onDenied?: (res: any) => void;
}) {
  const { tText } = useTranslation();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [started, setStarted] = useState<Started | null>(null);
  const [mode, setMode] = useState<"otp" | "wa">("otp");
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [otpAge, setOtpAge] = useState(0);
  const doneRef = useRef(false);
  const busyRef = useRef(false);
  const verifyingRef = useRef(false);

  const clean = phone.replace(/\D/g, "").slice(-10);
  const valid = /^[6-9]\d{9}$/.test(clean);

  const finishDenied = (res: any) => {
    doneRef.current = true;
    setStarted(null);
    if (onDenied && res.status === "denied") onDenied(res);
    else setError(res.error || tText("Login failed. Please try again."));
  };

  const start = async () => {
    setError("");
    if (!valid) {
      setError(tText("Enter a valid 10-digit mobile number"));
      return;
    }
    setLoading(true);
    try {
      const res = await startPhoneLogin(clean);
      if (!res.success || !res.requestId) {
        if (res.status === "cooldown" && res.retryAfter) setResendLeft(res.retryAfter);
        setError(res.error || tText("Could not start mobile login"));
        return;
      }
      doneRef.current = false;
      const s = res as Started;
      setStarted(s);
      setOtp("");
      setOtpAge(0);
      setSecondsLeft(s.expiresIn || 600);
      setResendLeft(s.resendIn || 30);
      if (s.otpSent) {
        setMode("otp");
      } else {
        // OTP could not be sent: go straight to the WhatsApp message flow.
        setMode("wa");
        Linking.openURL(s.whatsappLink).catch(() => {});
      }
    } catch {
      setError(tText("Network error. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async (value: string) => {
    if (!started || doneRef.current || verifyingRef.current || value.length !== OTP_LEN) return;
    verifyingRef.current = true;
    setVerifying(true);
    setError("");
    try {
      const res = await verifyPhoneOtp(started.requestId, started.secret, value);
      if (res.success && res.status === "verified") {
        doneRef.current = true;
        onVerified(res);
        return;
      }
      if (res.status === "wrong") {
        setOtp("");
        setError(res.error || tText("Incorrect OTP"));
      } else if (res.status === "busy") {
        setError(res.error || tText("Please try again."));
      } else if (res.status === "locked" || res.status === "no_otp" || res.status === "rate_limited") {
        setOtp("");
        setError(res.error || tText("Please log in via WhatsApp"));
        setMode("wa");
      } else {
        finishDenied(res);
      }
    } catch {
      setError(tText("Network error. Please try again."));
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  };

  const poll = async () => {
    if (!started || doneRef.current || busyRef.current) return;
    busyRef.current = true;
    try {
      const res = await checkPhoneLogin(started.requestId, started.secret);
      if (res.status === "pending") return;
      if (res.success && res.status === "verified") {
        doneRef.current = true;
        onVerified(res);
      } else {
        finishDenied(res);
      }
    } catch {
      // network blip: keep polling
    } finally {
      busyRef.current = false;
    }
  };

  // Poll only in the WhatsApp message flow.
  useEffect(() => {
    if (!started || mode !== "wa") return;
    const id = setInterval(poll, 2000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") poll();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started?.requestId, mode]);

  // One clock for expiry, resend cooldown and the fallback hint.
  useEffect(() => {
    if (!started) return;
    const id = setInterval(() => {
      setResendLeft((s) => (s > 0 ? s - 1 : 0));
      setOtpAge((s) => s + 1);
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          doneRef.current = true;
          setStarted(null);
          setError(tText("The login code expired. Please try again."));
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started?.requestId]);

  // Keep counting a "please wait" cooldown on the number screen.
  useEffect(() => {
    if (started || resendLeft <= 0) return;
    const id = setTimeout(() => setResendLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearTimeout(id);
  }, [started, resendLeft]);

  const changeNumber = () => {
    doneRef.current = true;
    setStarted(null);
    setError("");
  };

  if (!started) {
    const disabled = !valid || loading || resendLeft > 0;
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{tText("Mobile number")}</Text>
        <View style={styles.inputRow}>
          <View style={styles.prefix}>
            <Phone size={15} color={NAVY} />
            <Text style={styles.prefixText}>+91</Text>
          </View>
          <TextInput
            value={phone}
            onChangeText={(t) => setPhone(t.replace(/[^\d]/g, "").slice(0, 10))}
            placeholder="98765 43210"
            placeholderTextColor="#94a3b8"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={10}
            style={styles.input}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={[styles.greenBtn, disabled && { opacity: 0.5 }]} disabled={disabled} onPress={start} activeOpacity={0.85}>
          {loading ? <ActivityIndicator color="#fff" /> : <MessageCircle size={18} color="#fff" />}
          <Text style={styles.greenBtnText}>
            {tText("Send OTP on WhatsApp")}
            {resendLeft > 0 ? ` (${resendLeft}s)` : ""}
          </Text>
        </TouchableOpacity>
        <Text style={styles.hint}>{tText("We will send a 6-digit OTP to this number on WhatsApp.")}</Text>
      </View>
    );
  }

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, "0");

  if (mode === "otp") {
    const hint = otpAge >= FALLBACK_HINT_SECONDS;
    return (
      <View style={styles.wrap}>
        <View style={{ alignItems: "center", gap: 2 }}>
          <Text style={styles.title}>{tText("Enter the OTP sent on WhatsApp")}</Text>
          <Text style={styles.codeHint}>+91 {clean}</Text>
        </View>
        <TextInput
          value={otp}
          onChangeText={(t) => {
            const v = t.replace(/\D/g, "").slice(0, OTP_LEN);
            setOtp(v);
            setError("");
            if (v.length === OTP_LEN) submitOtp(v);
          }}
          placeholder="••••••"
          placeholderTextColor="#cbd5e1"
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={OTP_LEN}
          autoFocus
          accessibilityLabel={tText("6-digit OTP")}
          style={[styles.otpInput, error ? { borderColor: "#D64545" } : null]}
        />
        {error ? <Text style={[styles.error, { textAlign: "center" }]}>{error}</Text> : null}
        <TouchableOpacity
          style={[styles.orangeBtn, (otp.length !== OTP_LEN || verifying) && { opacity: 0.5 }]}
          disabled={otp.length !== OTP_LEN || verifying}
          onPress={() => submitOtp(otp)}
          activeOpacity={0.85}
        >
          {verifying ? <ActivityIndicator color="#fff" /> : <KeyRound size={18} color="#fff" />}
          <Text style={styles.greenBtnText}>{tText("Verify OTP")}</Text>
        </TouchableOpacity>
        <View style={styles.linksRow}>
          <TouchableOpacity onPress={changeNumber}>
            <Text style={styles.link}>{tText("Change number")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={start}
            disabled={resendLeft > 0 || loading}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, opacity: resendLeft > 0 ? 0.5 : 1 }}
          >
            <RotateCw size={12} color={NAVY} />
            <Text style={[styles.link, { color: NAVY }]}>
              {resendLeft > 0 ? `${tText("Resend OTP")} (${resendLeft}s)` : tText("Resend OTP")}
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => { setError(""); setMode("wa"); }}>
          <Text style={[styles.fallback, hint && styles.fallbackStrong]}>
            {tText("Didn't get the OTP? Log in via WhatsApp instead")}
          </Text>
        </TouchableOpacity>
        <Text style={styles.timer}>
          {tText("Code valid for")} {mm}:{ss}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {error ? <Text style={[styles.error, { textAlign: "center" }]}>{error}</Text> : null}
      <Text style={styles.step}>1. {tText("Tap Open WhatsApp")}</Text>
      <Text style={styles.step}>2. {tText("Press Send on the message that is already typed")}</Text>
      <Text style={styles.step}>3. {tText("Come back here. You will be logged in automatically.")}</Text>
      <TouchableOpacity style={styles.greenBtn} onPress={() => Linking.openURL(started.whatsappLink).catch(() => {})} activeOpacity={0.85}>
        <MessageCircle size={18} color="#fff" />
        <Text style={styles.greenBtnText}>{tText("Open WhatsApp")}</Text>
      </TouchableOpacity>
      <View style={styles.codeBox}>
        <Text style={styles.codeHint}>{tText("Message to send from")} +91 {clean}</Text>
        <Text style={styles.code}>IntriHub login code: {started.code}</Text>
        <Text style={styles.codeHint}>WhatsApp +{started.whatsappNumber}</Text>
      </View>
      <View style={styles.waitRow}>
        <ActivityIndicator size="small" color={GREEN} />
        <Text style={styles.waitText}>
          {tText("Waiting for your WhatsApp message")} · {mm}:{ss}
        </Text>
      </View>
      <View style={styles.linksRow}>
        <TouchableOpacity onPress={changeNumber}>
          <Text style={styles.link}>{tText("Change number")}</Text>
        </TouchableOpacity>
        {started.otpSent ? (
          <TouchableOpacity onPress={() => { setError(""); setMode("otp"); }} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <KeyRound size={12} color={NAVY} />
            <Text style={[styles.link, { color: NAVY }]}>{tText("Enter OTP instead")}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={start}
            disabled={resendLeft > 0 || loading}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, opacity: resendLeft > 0 ? 0.5 : 1 }}
          >
            <RotateCw size={12} color={NAVY} />
            <Text style={[styles.link, { color: NAVY }]}>
              {tText("New code")}
              {resendLeft > 0 ? ` (${resendLeft}s)` : ""}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  label: { fontSize: 12, fontWeight: "800", color: NAVY, textTransform: "uppercase", letterSpacing: 0.5 },
  title: { fontSize: 15, fontWeight: "800", color: NAVY, textAlign: "center" },
  inputRow: { flexDirection: "row", height: 52, borderWidth: 1.5, borderColor: "#e2e8f0", borderRadius: 14, overflow: "hidden", backgroundColor: "#fff" },
  prefix: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, backgroundColor: "#f8fafc", borderRightWidth: 1, borderRightColor: "#e2e8f0" },
  prefixText: { fontSize: 15, fontWeight: "800", color: NAVY },
  input: { flex: 1, paddingHorizontal: 12, fontSize: 16, fontWeight: "600", color: NAVY },
  otpInput: {
    height: 58,
    borderWidth: 1.5,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    backgroundColor: "#fff",
    textAlign: "center",
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 12,
    color: NAVY,
  },
  error: { color: "#D64545", fontSize: 13, fontWeight: "600" },
  greenBtn: { height: 52, borderRadius: 14, backgroundColor: GREEN, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  orangeBtn: { height: 52, borderRadius: 14, backgroundColor: ORANGE, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  greenBtnText: { color: "#fff", fontSize: 15, fontWeight: "900" },
  hint: { fontSize: 12, color: "#64748b", textAlign: "center", lineHeight: 17 },
  step: { fontSize: 14, color: "#334155", lineHeight: 20 },
  codeBox: { borderWidth: 1, borderStyle: "dashed", borderColor: "#cbd5e1", backgroundColor: "#f8fafc", borderRadius: 14, padding: 12, alignItems: "center", gap: 2 },
  codeHint: { fontSize: 11, color: "#64748b" },
  code: { fontSize: 15, fontWeight: "900", color: ORANGE },
  waitRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  waitText: { fontSize: 13, color: "#64748b", fontWeight: "600" },
  linksRow: { flexDirection: "row", justifyContent: "space-between" },
  link: { fontSize: 13, fontWeight: "800", color: "#64748b" },
  fallback: { fontSize: 12, color: "#64748b", textAlign: "center", textDecorationLine: "underline", fontWeight: "600" },
  fallbackStrong: { color: "#128C4A", fontWeight: "900" },
  timer: { fontSize: 11, color: "#94a3b8", textAlign: "center" },
});
