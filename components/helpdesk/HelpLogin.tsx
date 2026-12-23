"use client";

import { useEffect, useRef, useState } from "react";
import { api, ErrorLine, fieldClass, Label, PrimaryButton, Truck } from "./kit";

const title = "text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em] text-[#0b2447]";

/** Email, then code, then the name that is saved with every refund and message. */
export default function HelpLogin({ signedIn, onDone }: { signedIn: boolean; onDone: (name: string) => void }) {
  const [step, setStep] = useState<"email" | "code" | "name">(signedIn ? "name" : "email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), [step]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/auth/send-otp", "POST", { email });
    setLoading(false);
    if (!r.success) return setError(r.error || "Could not send the code.");
    setCode("");
    setWait(30);
    setStep("code");
  };

  const verify = async (otp: string) => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/auth/verify-otp", "POST", { email, otp });
    setLoading(false);
    if (r.success) return setStep("name");
    setCode("");
    setError(r.network || r.error?.startsWith("Too many") ? r.error! : "Wrong or expired code.");
  };

  return (
    <main className="min-h-dvh bg-[#f3f7fc] grid place-items-center p-5">
      <div className="w-full max-w-[440px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/intri-web-logo.png" alt="IntriHub" className="h-9 w-auto mb-10" />
        <Truck value={step === "email" ? (email.includes("@") ? 25 : 0) : step === "code" ? 45 + code.length * 4 : 85} />
        <form
          className="mt-8 space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (step === "email") send();
            else if (step === "code") verify(code);
            else onDone(name.trim());
          }}
        >
          {step === "email" ? (
            <>
              <h1 className={title}>Help desk</h1>
              <label className="block">
                <Label>Email</Label>
                <input ref={input} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className={`${fieldClass} h-[60px]`} />
              </label>
              <ErrorLine>{error}</ErrorLine>
              <PrimaryButton loading={loading} disabled={!email.includes("@")}>Get code</PrimaryButton>
            </>
          ) : step === "code" ? (
            <>
              <div>
                <h1 className={title}>Enter code</h1>
                <p className="mt-2 text-[16px] text-[#5b6b82] break-all">
                  {email}
                  <button type="button" onClick={() => { setStep("email"); setError(""); }} className="ml-4 font-bold text-[#0b2447] hover:underline cursor-pointer">
                    Edit
                  </button>
                </p>
              </div>
              {/* One real input under six boxes: paste and one-time-code autofill just work. */}
              <label className="relative grid grid-cols-6 gap-2 sm:gap-3">
                <input
                  ref={input}
                  aria-label="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  disabled={loading}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setCode(v);
                    setError("");
                    if (v.length === 6) verify(v);
                  }}
                  className="peer absolute inset-0 w-full h-full opacity-0 cursor-text"
                />
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className={`aspect-[4/5] rounded-2xl bg-white border-[1.5px] grid place-items-center text-[26px] font-extrabold text-[#0b2447] ${
                      i < code.length ? "border-[#08264f]" : i === code.length ? "border-[#cfd8e5] peer-focus:border-[#08264f] peer-focus:shadow-[0_0_0_4px_#e3e9f2]" : "border-[#cfd8e5]"
                    }`}
                  >
                    {code[i]}
                  </span>
                ))}
              </label>
              <ErrorLine>{error}</ErrorLine>
              {wait > 0 ? (
                <p className="text-[16px] text-[#5b6b82]">Resend in {wait}s</p>
              ) : (
                <button type="button" onClick={send} disabled={loading} className="text-[16px] font-bold text-[#0b2447] hover:underline cursor-pointer">
                  Resend code
                </button>
              )}
            </>
          ) : (
            <>
              <h1 className={title}>Your name?</h1>
              <label className="block">
                <Label>Saved with your refunds and messages</Label>
                <input ref={input} autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={`${fieldClass} h-[60px]`} />
              </label>
              <PrimaryButton disabled={name.trim().length < 2}>Start</PrimaryButton>
            </>
          )}
        </form>
      </div>
    </main>
  );
}
