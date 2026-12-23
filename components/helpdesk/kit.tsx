"use client";

/** Look and building blocks of the help desk. Same family as the IntriHub login page. */
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export const C = {
  navy: "#08264f",
  ink: "#0b2447",
  muted: "#5b6b82",
  line: "#d9e1ec",
  bg: "#f3f7fc",
  orange: "#f26522",
  error: "#c2410c",
  ok: "#15803d",
};

export const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const fmtPhone = (p?: string | null) => {
  const d = String(p || "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p || "";
};

export function ago(date: string | Date) {
  const min = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}h`;
  if (min < 7 * 24 * 60) return `${Math.floor(min / 1440)}d`;
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export type ApiResult = { success: boolean; error?: string; network?: boolean; [key: string]: any };

/** Never throws. `network` means there was no clear answer from the server. */
export async function api(url: string, method = "GET", body?: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (res.status === 401) window.dispatchEvent(new Event("helpdesk:signed-out"));
    return { ...data, success: Boolean(data.success) };
  } catch {
    return { success: false, network: true, error: "No connection. Try again." };
  }
}

export function Spinner({ dark }: { dark?: boolean }) {
  return (
    <span
      className={`inline-block w-5 h-5 rounded-full border-2 animate-spin ${dark ? "border-[#d9e1ec] border-t-[#08264f]" : "border-white/40 border-t-white"}`}
    />
  );
}

export function PrimaryButton({ children, loading, disabled }: { children: React.ReactNode; loading?: boolean; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className="w-full h-[60px] rounded-2xl text-white text-[18px] font-bold flex items-center justify-center gap-3 transition disabled:opacity-50 enabled:hover:opacity-95 enabled:active:scale-[.99] cursor-pointer disabled:cursor-default"
      style={{ background: C.navy }}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export const fieldClass =
  "w-full rounded-2xl bg-white border border-[#cfd8e5] px-5 text-[17px] font-semibold text-[#0b2447] outline-none transition-shadow " +
  "placeholder:text-[#7d8aa0] placeholder:font-medium focus:border-[#08264f] focus:shadow-[0_0_0_4px_#e3e9f2]";

export function Label({ children }: { children: React.ReactNode }) {
  return <span className="block mb-2 text-[15px] font-medium text-[#5b6b82]">{children}</span>;
}

export function ErrorLine({ children }: { children?: React.ReactNode }) {
  return children ? (
    <p role="alert" className="text-[15px] font-bold" style={{ color: C.error }}>
      {children}
    </p>
  ) : null;
}

/** One choice out of a few. */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`h-11 px-4 rounded-full text-[15px] font-bold border transition cursor-pointer ${
            value === o.id ? "bg-[#08264f] border-[#08264f] text-white" : "bg-white border-[#cfd8e5] text-[#0b2447] hover:border-[#08264f]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const TONES: Record<string, string> = {
  good: "bg-[#e7f6ec] text-[#166534]",
  warn: "bg-[#fff1e8] text-[#b8430f]",
  bad: "bg-[#fdeaea] text-[#b42318]",
  calm: "bg-[#e9eff8] text-[#26426b]",
};

export function Tag({ children, tone = "calm" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`shrink-0 inline-flex items-center h-7 px-3 rounded-full text-[13px] font-bold ${TONES[tone] || TONES.calm}`}>{children}</span>;
}

export function statusTone(status: string) {
  const s = status.toLowerCase();
  if (["delivered", "processed", "refunded", "resolved", "completed", "read", "paid"].includes(s)) return "good";
  if (["cancelled", "failed", "rejected"].includes(s)) return "bad";
  if (["requested", "open", "pending", "unknown", "initiating"].includes(s)) return "warn";
  return "calm";
}

/** The login page's delivery truck, driving to where the order is now. */
export function Truck({ value }: { value: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setV(Math.max(0, Math.min(100, value))));
    return () => cancelAnimationFrame(id);
  }, [value]);
  const at = `calc((100% - 38px) * ${v / 100})`;
  const move = "transition-all duration-700 ease-out motion-reduce:transition-none";
  return (
    <div className="relative h-9" aria-hidden="true">
      <div className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#d9e1ec]" />
      <div className={`absolute left-0 bottom-0 h-[3px] rounded-full bg-[#f26522] ${move}`} style={{ width: at }} />
      <div className={`absolute bottom-[1px] ${move}`} style={{ left: at }}>
        <svg width="38" height="26" viewBox="0 0 38 26">
          <rect x="1" y="2" width="24" height="16" rx="3" fill={C.navy} />
          <path d="M26 7h5.5c.8 0 1.5.4 1.9 1l2.8 4.3c.2.3.3.7.3 1.1V18H26z" fill={C.orange} />
          <rect x="28.5" y="9" width="3.6" height="3.4" rx=".6" fill="#fff" />
          <circle cx="7" cy="20.5" r="3.6" fill={C.navy} stroke="#fff" strokeWidth="1.6" />
          <circle cx="30" cy="20.5" r="3.6" fill={C.navy} stroke="#fff" strokeWidth="1.6" />
        </svg>
      </div>
    </div>
  );
}

/** Slides in from the right on a computer and from the bottom on a phone. */
export function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="hd-sheet fixed m-0 p-0 border-0 bg-white max-w-none max-h-none inset-x-0 bottom-0 top-auto w-full max-sm:max-h-[92dvh] rounded-t-[28px] sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:h-dvh sm:w-[460px] sm:rounded-none sm:rounded-l-[28px] overflow-y-auto overscroll-contain"
    >
      <div className="p-6 sm:p-9">
        <div className="flex items-start justify-between gap-4 mb-7">
          <div className="min-w-0">
            <h2 className="text-[30px] leading-[1.1] font-extrabold tracking-[-0.03em] text-[#0b2447]">{title}</h2>
            {sub ? <p className="mt-2 text-[16px] text-[#5b6b82] truncate">{sub}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-1 rounded-full grid place-items-center text-[#5b6b82] hover:bg-[#f3f7fc] cursor-pointer">
            <X className="w-6 h-6" />
          </button>
        </div>
        {children}
      </div>
      <style>{`
        .hd-sheet::backdrop{background:rgba(8,38,79,.35);animation:hd-fade .2s}
        .hd-sheet[open]{animation:hd-up .28s cubic-bezier(.2,.8,.2,1)}
        @media(min-width:640px){.hd-sheet[open]{animation-name:hd-in}}
        @keyframes hd-fade{from{opacity:0}}
        @keyframes hd-up{from{transform:translateY(40px);opacity:0}}
        @keyframes hd-in{from{transform:translateX(48px);opacity:0}}
        @media(prefers-reduced-motion:reduce){.hd-sheet[open],.hd-sheet::backdrop{animation:none}}
      `}</style>
    </dialog>
  );
}
