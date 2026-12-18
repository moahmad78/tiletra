"use client";

/**
 * Mobile-number login with WhatsApp: the user enters their number, taps "Open WhatsApp" and sends
 * the pre-typed code. We poll the server and sign in the moment the message arrives, so there is
 * no OTP to wait for or type.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Phone, RotateCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

type Purpose = "customer" | "vendor";

interface Started {
  requestId: string;
  secret: string;
  code: string;
  whatsappLink: string;
  whatsappNumber: string;
  expiresIn: number;
}

export default function WhatsAppPhoneLogin({
  purpose,
  onVerified,
  accent = "#F26522",
}: {
  purpose: Purpose;
  /** Receives the server's success payload ({ user, role, ... }). Cookies are already set. */
  onVerified: (data: any) => void | Promise<void>;
  accent?: string;
}) {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState<Started | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const doneRef = useRef(false);
  const pollingRef = useRef(false);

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
        toast.error(j.error || "Could not start mobile login");
        return;
      }
      doneRef.current = false;
      setStarted(j);
      setSecondsLeft(j.expiresIn || 600);
    } catch {
      toast.error("Network error. Please try again.");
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

  // Poll every 2s, and right away when the user comes back from WhatsApp.
  useEffect(() => {
    if (!started) return;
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
  }, [started?.requestId]);

  useEffect(() => {
    if (!started) return;
    const id = setInterval(() => {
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
          disabled={loading || !validPhone}
          className="w-full h-[52px] rounded-2xl bg-[#25D366] hover:bg-[#1fb257] disabled:opacity-50 text-white text-sm font-black flex items-center justify-center gap-2 transition-colors"
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <MessageCircle size={18} />}
          Verify with WhatsApp
        </button>
        <p className="text-[11px] text-gray-500 text-center leading-relaxed">
          No OTP to wait for: you send one message from your WhatsApp and you are logged in instantly. Free.
        </p>
      </form>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="space-y-4" aria-live="polite">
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
        <button type="button" onClick={() => start()} className="font-bold text-[#052a51] flex items-center gap-1 hover:underline">
          <RotateCw size={12} /> New code
        </button>
      </div>

      <p className="text-[10px] text-gray-400 text-center flex items-center justify-center gap-1">
        <ShieldCheck size={12} /> Only your WhatsApp number can complete this login.
      </p>
    </div>
  );
}
