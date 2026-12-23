/**
 * Mobile-number login with WhatsApp (IntriHub login design). Same file in both apps.
 *
 * Main flow: "Log in" (number) -> "Enter code" (6-digit OTP sent on WhatsApp) -> "You're in".
 * No code: resend it. After too many tries a new code is needed.
 */
import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { startPhoneLogin, verifyPhoneOtp } from "../api/auth";
import { useTranslation } from "../store/i18nStore";
import {
  CodeBoxes,
  ErrorText,
  FieldHeader,
  PhoneInput,
  PrimaryButton,
  SentTo,
  Title,
  TruckProgress,
  YoureIn,
  fmtClock,
  fmtPhone,
  loginStyles,
} from "./login-kit";

type Started = {
  requestId: string;
  secret: string;
  expiresIn: number;
  resendIn?: number;
};

export type PhoneStep = "enter" | "code" | "done";

export default function WhatsAppPhoneLogin({
  onVerified,
  onDenied,
  header,
  switchLabel,
  onSwitch,
  footer,
  onStepChange,
}: {
  /** Tokens are already stored when this runs. */
  onVerified: (res: any) => void;
  /** Server refused after verification (e.g. vendor not approved). */
  onDenied?: (res: any) => void;
  /** Title row shown on the first screen ("Log in" and anything beside it). */
  header?: React.ReactNode;
  /** Link beside "Mobile number", e.g. "Use email". */
  switchLabel?: string;
  onSwitch?: () => void;
  /** Shown under the button on the first screen (Google, terms). */
  footer?: React.ReactNode;
  onStepChange?: (step: PhoneStep) => void;
}) {
  const { tText } = useTranslation();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [started, setStarted] = useState<Started | null>(null);
  const [step, setStepState] = useState<PhoneStep>("enter");
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [, setSecondsLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  /** Too many wrong codes: the boxes stay off until a new code is sent. */
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);
  const verifyingRef = useRef(false);

  const clean = phone.replace(/\D/g, "").slice(-10);
  const valid = /^[6-9]\d{9}$/.test(clean);

  const setStep = (st: PhoneStep) => {
    setStepState(st);
    onStepChange?.(st);
  };

  const finishOk = (res: any) => {
    doneRef.current = true;
    setStep("done");
    setTimeout(() => onVerified(res), 800);
  };

  const finishDenied = (res: any) => {
    doneRef.current = true;
    setStarted(null);
    setStep("enter");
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
      const st = res as Started;
      setStarted(st);
      setOtp("");
      setLocked(false);
      setSecondsLeft(st.expiresIn || 600);
      setResendLeft(st.resendIn || 30);
      setStep("code");
    } catch {
      setError(tText("Network error. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async (value: string) => {
    if (!started || doneRef.current || verifyingRef.current || value.length !== 6) return;
    verifyingRef.current = true;
    setVerifying(true);
    setError("");
    try {
      const res = await verifyPhoneOtp(started.requestId, started.secret, value);
      if (res.success && res.status === "verified") return finishOk(res);
      setOtp("");
      if (res.status === "wrong") {
        const left = typeof res.attemptsLeft === "number" ? res.attemptsLeft : undefined;
        setError(
          left !== undefined
            ? `${tText("Wrong code.")} ${left} ${left === 1 ? tText("try left.") : tText("tries left.")}`
            : res.error || tText("Wrong code.")
        );
      } else if (res.status === "busy") {
        setError(res.error || tText("Please try again."));
      } else if (res.status === "locked" || res.status === "rate_limited") {
        setLocked(true);
        setError(res.error || tText("Too many wrong codes. Please get a new code."));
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

  // One clock for expiry and the resend cooldown.
  useEffect(() => {
    if (!started) return;
    const id = setInterval(() => {
      setResendLeft((x) => (x > 0 ? x - 1 : 0));
      setSecondsLeft((x) => {
        if (x <= 1) {
          clearInterval(id);
          if (!doneRef.current) {
            doneRef.current = true;
            setStarted(null);
            setStep("enter");
            setError(tText("The login code expired. Please try again."));
          }
          return 0;
        }
        return x - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started?.requestId]);

  // Keep counting a "please wait" cooldown on the number screen.
  useEffect(() => {
    if (started || resendLeft <= 0) return;
    const id = setTimeout(() => setResendLeft((x) => (x > 0 ? x - 1 : 0)), 1000);
    return () => clearTimeout(id);
  }, [started, resendLeft]);

  const edit = () => {
    doneRef.current = true;
    setStarted(null);
    setOtp("");
    setError("");
    setStep("enter");
  };

  const progress = step === "done" ? 100 : step === "code" ? 45 + otp.length * 4 : valid ? 25 : 0;
  const hit = { top: 10, bottom: 10, left: 10, right: 10 };

  return (
    <View>
      <TruckProgress value={progress} />

      {step === "done" ? (
        <YoureIn title={tText("You're in")} />
      ) : step === "enter" ? (
        <View>
          {header}
          <View style={styles.block}>
            <FieldHeader label={tText("Mobile number")} action={switchLabel} onAction={onSwitch} />
            <PhoneInput
              value={phone}
              onChange={(v) => {
                setPhone(v);
                if (error) setError("");
              }}
              onSubmit={start}
            />
            <ErrorText>{error}</ErrorText>
          </View>
          <PrimaryButton
            whatsapp
            title={resendLeft > 0 ? `${tText("Get code on WhatsApp")} (${resendLeft}s)` : tText("Get code on WhatsApp")}
            onPress={start}
            loading={loading}
            disabled={!valid || resendLeft > 0}
          />
          {footer}
        </View>
      ) : (
        <View>
          <Title>{tText("Enter code")}</Title>
          <SentTo label="WhatsApp ·" value={fmtPhone(clean)} onEdit={edit} editLabel={tText("Edit")} />
          <CodeBoxes
            value={otp}
            onChange={(v) => {
              setOtp(v);
              if (error) setError("");
            }}
            onComplete={submitOtp}
            error={Boolean(error)}
            disabled={verifying || locked}
          />
          <ErrorText>{error}</ErrorText>
          <View style={[loginStyles.row, styles.codeFoot]}>
            {resendLeft > 0 ? (
              <Text style={loginStyles.muted}>
                {tText("Resend in")} {fmtClock(resendLeft)}
              </Text>
            ) : (
              <TouchableOpacity onPress={start} disabled={loading} hitSlop={hit}>
                <Text style={loginStyles.link}>{tText("Resend code")}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 22, marginBottom: 18 },
  codeFoot: { marginTop: 28 },
});
