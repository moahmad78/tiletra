"use client";

/**
 * Building blocks of the IntriHub login design (website): logo, truck progress bar, 6-box code
 * input, buttons and small print. Used by LoginFlow, the customer login popup and /vendor/login.
 */
import { useEffect, useRef } from "react";

export const AUTH_COLORS = {
  navy: "#08264f",
  ink: "#0b2447",
  muted: "#5b6b82",
  line: "#d9e1ec",
  bg: "#f3f7fc",
  orange: "#f26522",
  cta: "#c2410c",
  error: "#c2410c",
};

export function AuthLogo({ className = "h-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo/intri-web-logo.png" alt="IntriHub - Every Material" className={`${className} w-auto object-contain`} />
  );
}

function TruckIcon() {
  return (
    <svg width="38" height="26" viewBox="0 0 38 26" aria-hidden="true">
      <rect x="1" y="2" width="24" height="16" rx="3" fill={AUTH_COLORS.navy} />
      <path d="M26 7h5.5c.8 0 1.5.4 1.9 1l2.8 4.3c.2.3.3.7.3 1.1V18H26z" fill={AUTH_COLORS.orange} />
      <rect x="28.5" y="9" width="3.6" height="3.4" rx=".6" fill="#fff" />
      <circle cx="7" cy="20.5" r="3.6" fill={AUTH_COLORS.navy} stroke="#fff" strokeWidth="1.6" />
      <circle cx="30" cy="20.5" r="3.6" fill={AUTH_COLORS.navy} stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}

/** Progress line with a delivery truck that drives along it (0-100). */
export function TruckProgress({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative h-9" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <div className="absolute left-0 right-0 bottom-0 h-[3px] rounded-full" style={{ background: AUTH_COLORS.line }} />
      <div
        className="absolute left-0 bottom-0 h-[3px] rounded-full transition-all duration-500 ease-out"
        style={{ width: `calc((100% - 38px) * ${v / 100})`, background: AUTH_COLORS.orange }}
      />
      <div
        className="absolute bottom-[1px] transition-all duration-500 ease-out"
        style={{ left: `calc((100% - 38px) * ${v / 100})` }}
      >
        <TruckIcon />
      </div>
    </div>
  );
}

export function AuthTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[32px] sm:text-[36px] leading-[1.1] font-extrabold tracking-[-0.03em]" style={{ color: AUTH_COLORS.ink }}>
      {children}
    </h2>
  );
}

/** "WhatsApp · 98765 43210   Edit" */
export function SentToLine({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <p className="mt-2 text-[16px]" style={{ color: AUTH_COLORS.muted }}>
      {label} {value}
      <button type="button" onClick={onEdit} className="ml-4 font-bold hover:underline" style={{ color: AUTH_COLORS.ink }}>
        Edit
      </button>
    </p>
  );
}

export function FieldHeader({ label, action, onAction, underline }: { label: string; action?: string; onAction?: () => void; underline?: boolean }) {
  return (
    <div className="flex items-center justify-between mb-2.5">
      <span className="text-[15px] font-medium" style={{ color: AUTH_COLORS.muted }}>
        {label}
      </span>
      {action ? (
        <button
          type="button"
          onClick={onAction}
          className={`text-[15px] font-bold ${underline ? "underline underline-offset-4 decoration-2" : "hover:underline underline-offset-4"}`}
          style={{ color: AUTH_COLORS.ink }}
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

const fieldClass =
  "w-full h-[60px] rounded-2xl bg-white border text-[18px] font-semibold outline-none transition-shadow " +
  "border-[#cfd8e5] focus-within:border-[#08264f] focus-within:shadow-[0_0_0_4px_#e3e9f2]";

export function PhoneField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className={`${fieldClass} flex items-center px-5 gap-4`}>
      <span className="font-extrabold" style={{ color: AUTH_COLORS.ink }}>+91</span>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        aria-label="Mobile number"
        placeholder="Enter mobile number"
        value={value}
        maxLength={11}
        autoFocus={autoFocus}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, "").slice(-10);
          onChange(d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d);
        }}
        className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-[#7d8aa0]"
        style={{ color: AUTH_COLORS.ink }}
      />
    </label>
  );
}

export function EmailField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className={`${fieldClass} flex items-center px-5`}>
      <input
        type="email"
        autoComplete="email"
        aria-label="Email"
        placeholder="Enter email"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-[#7d8aa0]"
        style={{ color: AUTH_COLORS.ink }}
      />
    </label>
  );
}

export function PrimaryButton({
  children,
  loading,
  disabled,
  type = "submit",
  onClick,
  whatsapp,
}: {
  children: React.ReactNode;
  /** Green, with the WhatsApp logo. */
  whatsapp?: boolean;
  loading?: boolean;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className="w-full h-[60px] rounded-2xl text-[18px] font-bold flex items-center justify-center gap-3 transition-opacity disabled:opacity-60 hover:opacity-95"
      style={whatsapp ? { background: "#25d366", color: "#06251a" } : { background: AUTH_COLORS.cta, color: "#fff" }}
    >
      {loading ? <span className="w-5 h-5 rounded-full border-2 border-current/40 border-t-current animate-spin" /> : whatsapp ? (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      ) : null}
      {children}
    </button>
  );
}

export function GoogleButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full h-[60px] rounded-2xl bg-white border border-[#cfd8e5] text-[18px] font-bold flex items-center justify-center gap-4 hover:bg-[#fafcff]"
      style={{ color: AUTH_COLORS.ink }}
    >
      <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      Continue with Google
    </button>
  );
}

/** Six code boxes with paste, backspace and auto-submit. */
export function CodeBoxes({
  value,
  onChange,
  onComplete,
  error,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
  error?: boolean;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const active = Math.min(value.length, 5);

  useEffect(() => {
    if (!disabled) refs.current[active]?.focus();
  }, [active, disabled]);

  const set = (next: string) => {
    const v = next.replace(/\D/g, "").slice(0, 6);
    onChange(v);
    if (v.length === 6) onComplete(v);
  };

  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-3" onPaste={(e) => { e.preventDefault(); set(e.clipboardData.getData("text")); }}>
      {Array.from({ length: 6 }, (_, i) => {
        const isActive = i === active && !disabled;
        const filled = Boolean(value[i]);
        const border = isActive ? AUTH_COLORS.navy : error ? AUTH_COLORS.error : filled ? AUTH_COLORS.navy : "#cfd8e5";
        return (
          <input
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            value={value[i] || ""}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            maxLength={6}
            disabled={disabled}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "");
              if (!typed) return;
              if (typed.length > 1) return set(value.slice(0, i) + typed);
              set((value.slice(0, i) + typed).slice(0, i + 1));
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace") {
                e.preventDefault();
                onChange(value.slice(0, Math.max(0, value[i] ? i : i - 1)));
              }
            }}
            className="w-full aspect-[4/5] rounded-2xl bg-white border-[1.5px] text-center text-[26px] font-extrabold outline-none transition-shadow disabled:opacity-60"
            style={{ borderColor: border, color: AUTH_COLORS.ink, boxShadow: isActive ? "0 0 0 4px #e3e9f2" : undefined }}
          />
        );
      })}
    </div>
  );
}

export function YoureIn() {
  return (
    <div className="flex items-center gap-6 py-2">
      <span className="w-16 h-16 rounded-full flex items-center justify-center shrink-0" style={{ background: AUTH_COLORS.orange }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <AuthTitle>You&apos;re in</AuthTitle>
    </div>
  );
}

export function TermsLine() {
  return (
    <p className="text-center text-[14px]" style={{ color: AUTH_COLORS.muted }}>
      By continuing, you accept our{" "}
      <a href="/terms" target="_blank" className="font-bold underline underline-offset-2" style={{ color: AUTH_COLORS.ink }}>
        Terms
      </a>{" "}
      &amp;{" "}
      <a href="/privacy-policy" target="_blank" className="font-bold underline underline-offset-2" style={{ color: AUTH_COLORS.ink }}>
        Privacy
      </a>
    </p>
  );
}

export function OfficialSiteNote() {
  return (
    <p className="text-center text-[14px]" style={{ color: AUTH_COLORS.muted }}>
      Only log in at <strong style={{ color: AUTH_COLORS.ink }}>www.intrihub.com</strong>
    </p>
  );
}

export function fmtClock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fmtPhone(d: string) {
  const x = d.replace(/\D/g, "");
  return x.length > 5 ? `${x.slice(0, 5)} ${x.slice(5)}` : x;
}
