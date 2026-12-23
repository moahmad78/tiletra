"use client";

/**
 * Mobile-number login with WhatsApp.
 *
 * Main flow: the user enters their number, we send a 6-digit OTP to their WhatsApp (authentication
 * template), they type it here and are signed in.
 * Fallback ("reverse" login): if the OTP could not be sent, or the user taps "Log in via WhatsApp",
 * they send a pre-typed message from their WhatsApp and we poll until the webhook confirms it.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Phone, RotateCw, ShieldCheck, KeyRound } from "lucide-react";
import { toast } from "sonner";

type Purpose = "customer" | "vendor";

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

const OTP_LEN = 6;
/** After this long on the OTP screen, the WhatsApp fallback is highlighted. */
const FALLBACK_HINT_SECONDS = 45;

export default function WhatsAppPhoneLogin({
  purpose,
  onVerified,
  accent = "#F26522",
}: {
  purpose: Purpose;
  /** Receives the server's success payload ({ user, role, ... }). Cookies are already set. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- same loose payload LoginModal/vendor login already pass on
  onVerified: (data: any) => void | Promise<void>;
  accent?: string;
}) {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState<Started | null>(null);
  const [mode, setMode] = useState<"otp" | "wa">("otp");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [otpAge, setOtpAge] = useState(0);
  const doneRef = useRef(false);
  const pollingRef = useRef(false);
  const otpInputRef = useRef<HTMLInputElement>(null);

  const cleanPhone = phone.replace(/\D/g, "").slice(-10);
  const validPhone = /^[6-9]\d{9}$/.test(cleanPhone);

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validPhone) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/phone-login/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, purpose }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.success) {
        if (j.status === "cooldown" && j.retryAfter) setResendLeft(j.retryAfter);
        toast.error(j.error || "Could not start mobile login");
        return;
      }
      doneRef.current = false;
      setStarted(j);
      setMode(j.otpSent ? "otp" : "wa");
      setOtp("");
      setOtpError("");
      setOtpAge(0);
      setSecondsLeft(j.expiresIn || 600);
      setResendLeft(j.resendIn || 30);
      if (j.otpSent) toast.success("OTP sent on WhatsApp");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (value: string) => {
    if (!started || verifying || doneRef.current || value.length !== OTP_LEN) return;
    setVerifying(true);
    setOtpError("");
    try {
      const res = await fetch("/api/auth/phone-login/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: started.requestId, secret: started.secret, otp: value, client: "web" }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.success && j.status === "verified") {
        doneRef.current = true;
        toast.success("Mobile number verified");
        await onVerified(j);
        return;
      }
      if (j.status === "wrong") {
        setOtpError(j.error || "Incorrect OTP");
        setOtp("");
        otpInputRef.current?.focus();
      } else if (j.status === "busy") {
        setOtpError(j.error || "Please try again.");
      } else if (j.status === "locked" || j.status === "no_otp" || j.status === "rate_limited") {
        setOtpError(j.error || "Please log in via WhatsApp");
        setMode("wa");
      } else if (j.status === "denied") {
        doneRef.current = true;
        toast.error(j.error || "Login not allowed for this number");
        setStarted(null);
      } else {
        toast.error(j.error || "Login failed. Please try again.");
        setStarted(null);
      }
    } catch {
      setOtpError("Network error. Please try again.");
    } finally {
      setVerifying(false);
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
      doneRef.current = true;
      if (j.success && j.status === "verified") {
        toast.success("Mobile number verified");
        await onVerified(j);
      } else {
        toast.error(j.error || "Login failed. Please try again.");
        setStarted(null);
      }
    } catch {
      // keep polling on network blips
    } finally {
      pollingRef.current = false;
    }
  };

  // Reverse flow only: poll every 2s, and right away when the user comes back from WhatsApp.
  useEffect(() => {
    if (!started || mode !== "wa") return;
    const id = setInterval(poll, 2000);
    const onBack = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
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
          toast.error("The login code expired. Please try again.");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [started?.requestId]);

  // Resend cooldown keeps ticking on the number screen after a "please wait" reply.
  useEffect(() => {
    if (started || resendLeft <= 0) return;
    const id = setTimeout(() => setResendLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearTimeout(id);
  }, [started, resendLeft]);

  useEffect(() => {
    if (started && mode === "otp") otpInputRef.current?.focus();
  }, [started?.requestId, mode]);

  if (!started) {
    return (
      <form onSubmit={start} className="space-y-4">
        <div>
          <label htmlFor="wa-login-phone" className="block text-xs font-bold text-[#052a51] uppercase tracking-wider mb-2">
            Mobile number
          </label>
          <div className="flex h-[52px] rounded-2xl border-2 border-gray-200 focus-within:border-[#25D366] overflow-hidden bg-white">
            <span className="flex items-center gap-1.5 px-3.5 bg-gray-50 border-r border-gray-200 text-sm font-bold text-[#052a51]">
              <Phone size={15} /> +91
            </span>
            <input
              id="wa-login-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d\s+]/g, ""))}
              placeholder="98765 43210"
              className="flex-1 min-w-0 px-3.5 text-[15px] font-semibold text-[#052a51] outline-none"
              autoFocus
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading || !validPhone || resendLeft > 0}
          className="w-full h-[52px] rounded-2xl bg-[#25D366] hover:bg-[#1fb257] disabled:opacity-50 text-white text-sm font-black flex items-center justify-center gap-2 transition-colors"
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <MessageCircle size={18} />}
          {resendLeft > 0 ? `Send OTP on WhatsApp (${resendLeft}s)` : "Send OTP on WhatsApp"}
        </button>
        <p className="text-[11px] text-gray-500 text-center leading-relaxed">
          We will send a 6-digit OTP to this number on WhatsApp.
        </p>
      </form>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  if (mode === "otp") {
    const showFallbackHint = otpAge >= FALLBACK_HINT_SECONDS;
    return (
      <div className="space-y-4" aria-live="polite">
        <div className="text-center">
          <p className="text-sm font-bold text-[#052a51]">Enter the OTP sent on WhatsApp</p>
          <p className="text-xs text-gray-500 mt-0.5">to +91 {cleanPhone}</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyOtp(otp);
          }}
          className="space-y-3"
        >
          <input
            ref={otpInputRef}
            id="wa-login-otp"
            aria-label="6-digit OTP"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={OTP_LEN}
            value={otp}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, OTP_LEN);
              setOtp(v);
              setOtpError("");
              if (v.length === OTP_LEN) verifyOtp(v);
            }}
            onPaste={(e) => {
              const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LEN);
              if (v) {
                e.preventDefault();
                setOtp(v);
                setOtpError("");
                if (v.length === OTP_LEN) verifyOtp(v);
              }
            }}
            placeholder="• • • • • •"
            className={`w-full h-[56px] rounded-2xl border-2 text-center text-2xl font-black tracking-[0.5em] text-[#052a51] outline-none bg-white ${
              otpError ? "border-red-400" : "border-gray-200 focus:border-[#25D366]"
            }`}
          />
          {otpError ? <p className="text-xs font-semibold text-red-600 text-center">{otpError}</p> : null}
          <button
            type="submit"
            disabled={verifying || otp.length !== OTP_LEN}
            className="w-full h-[52px] rounded-2xl text-white text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            style={{ backgroundColor: accent }}
          >
            {verifying ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}
            Verify OTP
          </button>
        </form>

        <div className="flex items-center justify-between text-xs">
          <button type="button" onClick={() => setStarted(null)} className="font-bold text-gray-500 hover:text-[#052a51]">
            Change number
          </button>
          <button
            type="button"
            onClick={() => start()}
            disabled={resendLeft > 0 || loading}
            className="font-bold text-[#052a51] flex items-center gap-1 hover:underline disabled:opacity-50 disabled:no-underline"
          >
            <RotateCw size={12} /> {resendLeft > 0 ? `Resend OTP in ${resendLeft}s` : "Resend OTP"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => { setOtpError(""); setMode("wa"); }}
          className={`w-full text-center text-xs font-semibold underline-offset-2 hover:underline ${
            showFallbackHint ? "text-[#128C4A] font-black" : "text-gray-500"
          }`}
        >
          Didn&apos;t get the OTP? Log in via WhatsApp instead
        </button>

        <p className="text-[10px] text-gray-400 text-center">Code valid for {mins}:{secs}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-live="polite">
      {otpError ? <p className="text-xs font-semibold text-red-600 text-center">{otpError}</p> : null}
      <ol className="space-y-2 text-[13px] text-gray-600">
        <li className="flex gap-2">
          <span className="w-5 h-5 shrink-0 rounded-full bg-[#25D366]/15 text-[#128C4A] text-[11px] font-black flex items-center justify-center">1</span>
          Tap <strong className="text-[#052a51]">Open WhatsApp</strong> below.
        </li>
        <li className="flex gap-2">
          <span className="w-5 h-5 shrink-0 rounded-full bg-[#25D366]/15 text-[#128C4A] text-[11px] font-black flex items-center justify-center">2</span>
          Press <strong className="text-[#052a51]">Send</strong> on the message that is already typed.
        </li>
        <li className="flex gap-2">
          <span className="w-5 h-5 shrink-0 rounded-full bg-[#25D366]/15 text-[#128C4A] text-[11px] font-black flex items-center justify-center">3</span>
          Come back here. You will be logged in automatically.
        </li>
      </ol>

      <a
        href={started.whatsappLink}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full h-[52px] rounded-2xl bg-[#25D366] hover:bg-[#1fb257] text-white text-sm font-black flex items-center justify-center gap-2 transition-colors"
      >
        <MessageCircle size={18} /> Open WhatsApp
      </a>

      <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-center">
        <p className="text-[11px] text-gray-500">Message to send from +91 {cleanPhone}</p>
        <p className="text-sm font-black tracking-wide" style={{ color: accent }}>
          IntriHub login code: {started.code}
        </p>
        <p className="text-[11px] text-gray-500 mt-0.5">to WhatsApp +{started.whatsappNumber}</p>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-gray-500">
        <Loader2 size={14} className="animate-spin text-[#25D366]" />
        Waiting for your WhatsApp message · {mins}:{secs}
      </div>

      <div className="flex items-center justify-between text-xs">
        <button type="button" onClick={() => setStarted(null)} className="font-bold text-gray-500 hover:text-[#052a51]">
          Change number
        </button>
        {started.otpSent ? (
          <button type="button" onClick={() => { setOtpError(""); setMode("otp"); }} className="font-bold text-[#052a51] flex items-center gap-1 hover:underline">
            <KeyRound size={12} /> Enter OTP instead
          </button>
        ) : (
          <button
            type="button"
            onClick={() => start()}
            disabled={resendLeft > 0 || loading}
            className="font-bold text-[#052a51] flex items-center gap-1 hover:underline disabled:opacity-50"
          >
            <RotateCw size={12} /> {resendLeft > 0 ? `New code in ${resendLeft}s` : "New code"}
          </button>
        )}
      </div>

      <p className="text-[10px] text-gray-400 text-center flex items-center justify-center gap-1">
        <ShieldCheck size={12} /> Only your WhatsApp number can complete this login.
      </p>
    </div>
  );
}
