"use client";

/**
 * The IntriHub login flow (website), shared by the customer login popup and /vendor/login.
 *
 * Mobile: number -> 6-digit OTP sent on WhatsApp -> "You're in".
 *   Fallback ("No code?", failed send, or too many tries): "Send us this" - the user sends a
 *   pre-typed WhatsApp message and we poll until the webhook confirms it.
 * Email: address -> 6-digit code by email -> "You're in" (send/verify come from the page).
 */
import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import {
  AUTH_COLORS,
  AuthTitle,
  CodeBoxes,
  EmailField,
  FieldHeader,
  GoogleButton,
  PhoneField,
  PrimaryButton,
  SentToLine,
  TruckProgress,
  YoureIn,
  fmtClock,
  fmtPhone,
} from "@/components/auth/login-kit";

export type EmailResult = { ok: true; data?: unknown } | { ok: false; error: string };

interface Started {
  requestId: string;
  secret: string;
  code: string;
  whatsappLink: string;
  whatsappNumber: string;
  expiresIn: number;
  otpSent?: boolean;
  resendIn?: number;
}

type Step = "enter" | "code" | "wa" | "done";

export default function LoginFlow({
  purpose,
  defaultMethod = "phone",
  allowPhone = true,
  email: emailAuth,
  onPhoneVerified,
  onEmailVerified,
  onGoogle,
  titleAside,
  footer,
  onStepChange,
}: {
  purpose: "customer" | "vendor";
  defaultMethod?: "phone" | "email";
  /** False hides mobile login (e.g. the CPO portal is email only). */
  allowPhone?: boolean;
  /** Email code login, supplied by the page (customer and vendor use different back ends). */
  email: {
    send: (email: string) => Promise<EmailResult>;
    verify: (email: string, code: string) => Promise<EmailResult>;
  };
  /** Server payload of a verified mobile login (cookies are already set). */
  onPhoneVerified: (data: unknown) => void | Promise<void>;
  onEmailVerified: (data: unknown) => void | Promise<void>;
  onGoogle?: () => void;
  /** Shown to the right of the "Log in" title (e.g. the Vendor / CPO switch). */
  titleAside?: React.ReactNode;
  /** Shown under the buttons on the first screen (terms, "New vendor? Apply"). */
  footer?: React.ReactNode;
  onStepChange?: (step: Step) => void;
}) {
  const [methodState, setMethod] = useState<"phone" | "email">(defaultMethod);
  const method = allowPhone ? methodState : "email";
  const [step, setStepState] = useState<Step>("enter");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState<Started | null>(null);
  const [resendLeft, setResendLeft] = useState(0);
  const [expiresLeft, setExpiresLeft] = useState(0);
  /** False once the OTP can no longer be used (too many tries), so "Enter code instead" hides. */
  const [otpUsable, setOtpUsable] = useState(true);
  const doneRef = useRef(false);
  const pollingRef = useRef(false);

  const digits = phone.replace(/\D/g, "");
  const phoneValid = /^[6-9]\d{9}$/.test(digits);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const setStep = (s: Step) => {
    setStepState(s);
    onStepChange?.(s);
  };

  const finish = async (data: unknown, via: "phone" | "email") => {
    doneRef.current = true;
    setStep("done");
    await new Promise((r) => setTimeout(r, 900));
    if (via === "phone") await onPhoneVerified(data);
    else await onEmailVerified(data);
  };

  // ── Mobile ──
  const startPhone = async () => {
    if (!phoneValid || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/phone-login/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: digits, purpose }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.success) {
        if (j.status === "cooldown" && j.retryAfter) setResendLeft(j.retryAfter);
        setError(j.error || "Could not send the code. Please try again.");
        return;
      }
      doneRef.current = false;
      setStarted(j);
      setOtpUsable(Boolean(j.otpSent));
      setCode("");
      setResendLeft(j.resendIn || 30);
      setExpiresLeft(j.expiresIn || 600);
      setStep(j.otpSent ? "code" : "wa");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyPhone = async (value: string) => {
    if (!started || loading || doneRef.current) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/phone-login/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: started.requestId, secret: started.secret, otp: value, client: "web" }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.success && j.status === "verified") return void (await finish(j, "phone"));
      setCode("");
      if (j.status === "wrong") {
        setError(`Wrong code. ${j.attemptsLeft} ${j.attemptsLeft === 1 ? "try" : "tries"} left.`);
      } else if (j.status === "locked" || j.status === "no_otp" || j.status === "rate_limited") {
        setError("");
        setOtpUsable(false);
        setStep("wa");
      } else if (j.status === "busy") {
        setError("Please try again.");
      } else {
        setError(j.error || "Login failed. Please try again.");
        if (j.status === "denied" || j.status === "expired" || j.status === "used" || j.status === "invalid") {
          setStarted(null);
          setStep("enter");
        }
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const poll = async () => {
    if (!started || doneRef.current || pollingRef.current) return;
    pollingRef.current = true;
    try {
      const res = await fetch("/api/auth/phone-login/status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: started.requestId, secret: started.secret, client: "web" }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.status === "pending") return;
      if (j.success && j.status === "verified") return void (await finish(j, "phone"));
      doneRef.current = true;
      setError(j.error || "Login failed. Please try again.");
      setStarted(null);
      setStep("enter");
    } catch {
      // keep polling
    } finally {
      pollingRef.current = false;
    }
  };

  useEffect(() => {
    if (step !== "wa" || !started) return;
    const id = setInterval(poll, 2000);
    const onBack = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, started?.requestId]);

  // ── Email ──
  const startEmail = async () => {
    if (!emailValid || loading) return;
    setLoading(true);
    setError("");
    try {
      const r = await emailAuth.send(email.trim().toLowerCase());
      if (!r.ok) return setError(r.error);
      setStarted(null);
      setCode("");
      setResendLeft(60);
      setStep("code");
    } finally {
      setLoading(false);
    }
  };

  const verifyEmail = async (value: string) => {
    if (loading || doneRef.current) return;
    setLoading(true);
    setError("");
    try {
      const r = await emailAuth.verify(email.trim().toLowerCase(), value);
      if (r.ok) return void (await finish(r.data, "email"));
      setCode("");
      setError(r.error);
    } finally {
      setLoading(false);
    }
  };

  // One clock: resend cooldown and request expiry.
  useEffect(() => {
    if (step === "done") return;
    const id = setInterval(() => {
      setResendLeft((s) => (s > 0 ? s - 1 : 0));
      setExpiresLeft((s) => {
        if (s === 1 && started && !doneRef.current) {
          setStarted(null);
          setStep("enter");
          setError("The code expired. Please try again.");
        }
        return s > 0 ? s - 1 : 0;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, started?.requestId]);

  const edit = () => {
    doneRef.current = true;
    setStarted(null);
    setCode("");
    setError("");
    setStep("enter");
  };

  const progress =
    step === "done" ? 100 : step === "wa" ? 55 : step === "code" ? 45 + code.length * 4 : (method === "phone" ? phoneValid : emailValid) ? 25 : 0;

  return (
    <div className="space-y-7">
      <TruckProgress value={progress} />

      {step === "done" ? (
        <YoureIn />
      ) : step === "enter" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (method === "phone") startPhone();
            else startEmail();
          }}
          className="space-y-5"
        >
          <div className="flex items-center justify-between gap-4 pb-2">
            <AuthTitle>Log in</AuthTitle>
            {titleAside}
          </div>
          <div>
            {method === "phone" ? (
              <>
                <FieldHeader label="Mobile number" action="Use email" onAction={() => { setMethod("email"); setError(""); }} />
                <PhoneField value={phone} onChange={setPhone} autoFocus />
              </>
            ) : (
              <>
                <FieldHeader
                  label="Email"
                  action={allowPhone ? "Use mobile" : undefined}
                  underline
                  onAction={() => { setMethod("phone"); setError(""); }}
                />
                <EmailField value={email} onChange={setEmail} autoFocus />
              </>
            )}
            {error ? <p className="mt-3 text-[15px] font-bold" style={{ color: AUTH_COLORS.error }}>{error}</p> : null}
          </div>
          <PrimaryButton loading={loading} disabled={(method === "phone" ? !phoneValid : !emailValid) || resendLeft > 0}>
            {method === "phone" ? "Get code on WhatsApp" : "Get code"}
            {resendLeft > 0 ? ` (${resendLeft}s)` : ""}
          </PrimaryButton>
          {onGoogle ? <GoogleButton onClick={onGoogle} /> : null}
          {footer}
        </form>
      ) : step === "code" ? (
        <div>
          <AuthTitle>Enter code</AuthTitle>
          <SentToLine
            label={method === "phone" ? "WhatsApp ·" : "Email ·"}
            value={method === "phone" ? fmtPhone(digits) : email.trim()}
            onEdit={edit}
          />
          <div className="mt-7">
            <CodeBoxes
              value={code}
              onChange={(v) => { setCode(v); if (error) setError(""); }}
              onComplete={(v) => (method === "phone" ? verifyPhone(v) : verifyEmail(v))}
              error={Boolean(error)}
              disabled={loading}
            />
          </div>
          {error ? <p className="mt-4 text-[16px] font-bold" style={{ color: AUTH_COLORS.error }}>{error}</p> : null}
          <div className="mt-8 flex items-center justify-between text-[16px]">
            {resendLeft > 0 ? (
              <span style={{ color: AUTH_COLORS.muted }}>Resend in {fmtClock(resendLeft)}</span>
            ) : (
              <button
                type="button"
                onClick={() => (method === "phone" ? startPhone() : startEmail())}
                className="font-bold hover:underline"
                style={{ color: AUTH_COLORS.ink }}
              >
                Resend code
              </button>
            )}
            {method === "phone" && started ? (
              <button type="button" onClick={() => { setError(""); setStep("wa"); }} className="font-bold hover:underline" style={{ color: AUTH_COLORS.green }}>
                No code?
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div>
          <AuthTitle>Send us this</AuthTitle>
          <SentToLine label="From" value={fmtPhone(digits)} onEdit={edit} />
          {error ? <p className="mt-4 text-[15px] font-bold" style={{ color: AUTH_COLORS.error }}>{error}</p> : null}
          <div className="mt-7 flex justify-end">
            <div className="rounded-2xl rounded-tr-md px-6 py-4 text-[18px] sm:text-[19px]" style={{ background: AUTH_COLORS.bubble, color: AUTH_COLORS.ink }}>
              IntriHub login code: <strong className="font-extrabold tracking-wide">{started?.code}</strong>
            </div>
          </div>
          <a
            href={started?.whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 w-full h-[60px] rounded-2xl text-white text-[18px] font-bold flex items-center justify-center gap-3 hover:opacity-95"
            style={{ background: AUTH_COLORS.green }}
          >
            <MessageCircle size={22} /> Open WhatsApp
          </a>
          <p className="mt-4 text-center text-[13px]" style={{ color: AUTH_COLORS.muted }}>
            Send it from {fmtPhone(digits)} · we log you in as soon as it arrives · {fmtClock(expiresLeft)}
          </p>
          {started?.otpSent && otpUsable ? (
            <button
              type="button"
              onClick={() => { setError(""); setCode(""); setStep("code"); }}
              className="mt-5 w-full text-center text-[16px] font-bold hover:underline"
              style={{ color: AUTH_COLORS.ink }}
            >
              Enter code instead
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
