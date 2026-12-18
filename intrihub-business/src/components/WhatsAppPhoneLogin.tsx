/**
 * Mobile-number login with WhatsApp (free, no SMS): enter number -> Open WhatsApp -> press Send.
 * We poll the server every 2s, and at once when the app comes back to the foreground,
 * so the user is logged in the moment the message arrives.
 */
import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Linking, AppState } from "react-native";
import { MessageCircle, Phone, RotateCw } from "lucide-react-native";
import { startPhoneLogin, checkPhoneLogin } from "../api/auth";
import { useTranslation } from "../store/i18nStore";

const GREEN = "#25D366";
const NAVY = "#052A51";

type Started = { requestId: string; secret: string; code: string; whatsappLink: string; whatsappNumber: string; expiresIn: number };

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
  const [secondsLeft, setSecondsLeft] = useState(0);
  const doneRef = useRef(false);
  const busyRef = useRef(false);

  const clean = phone.replace(/\D/g, "").slice(-10);
  const valid = /^[6-9]\d{9}$/.test(clean);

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
        setError(res.error || tText("Could not start mobile login"));
        return;
      }
      doneRef.current = false;
      const s = res as Started;
      setStarted(s);
      setSecondsLeft(s.expiresIn || 600);
      Linking.openURL(s.whatsappLink).catch(() => {});
    } catch {
      setError(tText("Network error. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const poll = async () => {
    if (!started || doneRef.current || busyRef.current) return;
    busyRef.current = true;
    try {
      const res = await checkPhoneLogin(started.requestId, started.secret);
      if (res.status === "pending") return;
      doneRef.current = true;
      if (res.success && res.status === "verified") {
        onVerified(res);
      } else {
        setStarted(null);
        if (onDenied && res.status === "denied") onDenied(res);
        else setError(res.error || tText("Login failed. Please try again."));
      }
    } catch {
      // network blip: keep polling
    } finally {
      busyRef.current = false;
    }
  };

  useEffect(() => {
    if (!started) return;
    const id = setInterval(poll, 2000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") poll();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started?.requestId]);

  useEffect(() => {
    if (!started) return;
    const id = setInterval(() => {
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

  if (!started) {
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
        <TouchableOpacity
          style={[styles.greenBtn, (!valid || loading) && { opacity: 0.5 }]}
          disabled={!valid || loading}
          onPress={start}
          activeOpacity={0.85}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <MessageCircle size={18} color="#fff" />}
          <Text style={styles.greenBtnText}>{tText("Verify with WhatsApp")}</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>
          {tText("No OTP to wait for: send one WhatsApp message and you are logged in instantly. Free.")}
        </Text>
      </View>
    );
  }

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, "0");
  return (
    <View style={styles.wrap}>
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
        <TouchableOpacity onPress={() => { doneRef.current = true; setStarted(null); }}>
          <Text style={styles.link}>{tText("Change number")}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={start} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <RotateCw size={12} color={NAVY} />
          <Text style={[styles.link, { color: NAVY }]}>{tText("New code")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  label: { fontSize: 12, fontWeight: "800", color: NAVY, textTransform: "uppercase", letterSpacing: 0.5 },
  inputRow: { flexDirection: "row", height: 52, borderWidth: 1.5, borderColor: "#e2e8f0", borderRadius: 14, overflow: "hidden", backgroundColor: "#fff" },
  prefix: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, backgroundColor: "#f8fafc", borderRightWidth: 1, borderRightColor: "#e2e8f0" },
  prefixText: { fontSize: 15, fontWeight: "800", color: NAVY },
  input: { flex: 1, paddingHorizontal: 12, fontSize: 16, fontWeight: "600", color: NAVY },
  error: { color: "#D64545", fontSize: 13, fontWeight: "600" },
  greenBtn: { height: 52, borderRadius: 14, backgroundColor: GREEN, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  greenBtnText: { color: "#fff", fontSize: 15, fontWeight: "900" },
  hint: { fontSize: 12, color: "#64748b", textAlign: "center", lineHeight: 17 },
  step: { fontSize: 14, color: "#334155", lineHeight: 20 },
  codeBox: { borderWidth: 1, borderStyle: "dashed", borderColor: "#cbd5e1", backgroundColor: "#f8fafc", borderRadius: 14, padding: 12, alignItems: "center", gap: 2 },
  codeHint: { fontSize: 11, color: "#64748b" },
  code: { fontSize: 15, fontWeight: "900", color: "#F26522" },
  waitRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  waitText: { fontSize: 13, color: "#64748b", fontWeight: "600" },
  linksRow: { flexDirection: "row", justifyContent: "space-between" },
  link: { fontSize: 13, fontWeight: "800", color: "#64748b" },
});
