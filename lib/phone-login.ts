/**
 * Mobile-number login with a 6-digit OTP sent on WhatsApp.
 *
 * `startPhoneLogin` sends the OTP to the number through the approved authentication template. The
 * OTP is never returned to the client and is stored only as a hash; `verifyPhoneOtp` checks it
 * (max OTP_MAX_ATTEMPTS tries). If it does not arrive, the user asks for a new one (resend).
 *
 * There is deliberately no login by sending *us* a WhatsApp message: someone could start a login
 * for another person's number and talk them into sending that message, and get into their account.
 *
 * Storage: rows live in the existing EmailOtpToken table (no schema change), with
 * `email = "wa-login:<random id>"` and the request details as JSON in `otp`.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export type PhoneLoginPurpose = "customer" | "vendor";

const KEY_PREFIX = "wa-login:";
const EXPIRY_MINUTES = 10;

interface StoredRequest {
  phone: string; // 10 digits
  purpose: PhoneLoginPurpose;
  secretHash: string;
  status: "pending" | "verified";
  verifiedAt?: string;
  /** sha256 of "<otp>:<secretHash>" for the WhatsApp OTP, when one was sent. */
  otpHash?: string;
  otpAttempts?: number;
  /** True once the OTP send was reserved against the global cap (cleared again if the send fails). */
  otpSent?: boolean;
}

export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 30;
/** OTP checks per phone number across all its requests (stops "new request = 5 fresh guesses"). */
export const OTP_PHONE_VERIFY_LIMIT = 10;
export const OTP_PHONE_VERIFY_WINDOW_MS = 60 * 60 * 1000;

/** Each template OTP costs money: global caps, env-configurable. Over the cap nothing is sent. */
function otpSendCaps() {
  const num = (v: string | undefined, d: number) => {
    const n = parseInt(String(v ?? ""), 10);
    return Number.isFinite(n) && n >= 0 ? n : d;
  };
  return {
    perHour: num(process.env.WHATSAPP_OTP_MAX_PER_HOUR, 50),
    perDay: num(process.env.WHATSAPP_OTP_MAX_PER_DAY, 200),
  };
}

const SENT_MARK = '"otpSent":true';

/**
 * Compare-and-swap on the stored JSON: writes `next` only if the row still holds exactly
 * `prevOtp` and is not used up. Returns false when another request changed it first.
 */
async function casRequest(id: string, prevOtp: string, next: StoredRequest, extra: { used?: boolean } = {}) {
  const res = await prisma.emailOtpToken.updateMany({
    where: { id, used: false, otp: prevOtp },
    data: { otp: JSON.stringify(next), ...extra },
  });
  return res.count === 1;
}

/** Sending OTPs through the WhatsApp template can be switched off with WHATSAPP_OTP_ENABLED=false. */
export function whatsappOtpEnabled() {
  if ((process.env.WHATSAPP_OTP_ENABLED || "").trim().toLowerCase() === "false") return false;
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.PHONE_NUMBER_ID);
}

function otpHashFor(otp: string, secretHash: string) {
  return crypto.createHash("sha256").update(`${otp}:${secretHash}`).digest("hex");
}

export type OtpSendResult = { ok: true } | { ok: false; reason: string };

/**
 * Sends the login OTP with the authentication template (body {{1}} + copy-code button).
 * Never logs the code or the token. Returns a short reason on failure.
 */
export async function sendLoginOtpOnWhatsApp(phone: string, otp: string): Promise<OtpSendResult> {
  if (!whatsappOtpEnabled()) return { ok: false, reason: "disabled" };
  const template = (process.env.WHATSAPP_OTP_TEMPLATE || "intrihub_login_otp").trim();
  const lang = (process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en").trim();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${process.env.PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: `91${phone}`,
        type: "template",
        template: {
          name: template,
          language: { code: lang },
          components: [
            { type: "body", parameters: [{ type: "text", text: otp }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
          ],
        },
      }),
      signal: ctrl.signal,
    });
    if (res.ok) return { ok: true };
    const j = (await res.json().catch(() => ({}))) as { error?: { code?: number; error_subcode?: number } };
    const code = j?.error?.code;
    // Log only Meta's error code/type, never the request body.
    console.warn("[phone-login] WhatsApp OTP send failed", res.status, code ?? "", j?.error?.error_subcode ?? "");
    return { ok: false, reason: code ? `meta_${code}` : `http_${res.status}` };
  } catch (e) {
    const reason = (e as Error)?.name === "AbortError" ? "timeout" : "network";
    console.warn("[phone-login] WhatsApp OTP send error", reason);
    return { ok: false, reason };
  } finally {
    clearTimeout(timer);
  }
}

/** 10-digit Indian mobile number, or null. Accepts +91 / 91 / 0 prefixes and spaces. */
export function normalizeIndianMobile(input: unknown): string | null {
  const digits = String(input ?? "").replace(/\D/g, "");
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

/** Mobile login needs the OTP template send. Switch off with PHONE_LOGIN_ENABLED=false; users then see "use email". */
export function phoneLoginEnabled() {
  if ((process.env.PHONE_LOGIN_ENABLED || "").trim().toLowerCase() === "false") return false;
  return whatsappOtpEnabled();
}

function sha256(s: string) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export type PhoneLoginStart =
  | { otpSent: false; otpError: string }
  | { otpSent: true; otpLength: number; resendIn: number; requestId: string; secret: string; expiresIn: number };

export async function startPhoneLogin(phone: string, purpose: PhoneLoginPurpose): Promise<PhoneLoginStart> {
  const secret = crypto.randomBytes(24).toString("base64url");
  const secretHash = sha256(secret);
  const otp = String(crypto.randomInt(100000, 1000000)); // never returned to the client
  const data: StoredRequest = {
    phone,
    purpose,
    secretHash,
    status: "pending",
    otpHash: otpHashFor(otp, secretHash),
    otpAttempts: 0,
    // Reserve the send first; the cap check below counts this row too, so parallel starts can
    // never go over the cap.
    otpSent: true,
  };
  const row = await prisma.emailOtpToken.create({
    data: {
      email: KEY_PREFIX + crypto.randomUUID(),
      otp: JSON.stringify(data),
      expiresAt: new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000),
    },
    select: { id: true, otp: true },
  });

  const caps = otpSendCaps();
  const reserved = (since: number) =>
    prisma.emailOtpToken.count({
      where: { email: { startsWith: KEY_PREFIX }, createdAt: { gte: new Date(Date.now() - since) }, otp: { contains: SENT_MARK } },
    });
  const overCap = (await reserved(60 * 60 * 1000)) > caps.perHour || (await reserved(24 * 60 * 60 * 1000)) > caps.perDay;
  if (overCap) console.warn("[phone-login] WhatsApp OTP send cap reached");
  const sent: OtpSendResult = overCap ? { ok: false, reason: "send_cap" } : await sendLoginOtpOnWhatsApp(phone, otp);
  if (!sent.ok) {
    // No OTP went out: close the request, and release the reservation so it does not count towards the cap.
    const next = { ...data };
    delete next.otpHash;
    delete next.otpAttempts;
    delete next.otpSent;
    await casRequest(row.id, row.otp, next, { used: true });
    return { otpSent: false, otpError: sent.reason };
  }

  return { otpSent: true, otpLength: 6, resendIn: OTP_RESEND_SECONDS, requestId: row.id, secret, expiresIn: EXPIRY_MINUTES * 60 };
}

/**
 * Checks the WhatsApp OTP typed by the user. On success the request is used up. Wrong codes count
 * towards OTP_MAX_ATTEMPTS; after that the request is locked and the user needs a new OTP.
 */
export async function verifyPhoneOtp(requestId: string, secret: string, otpInput: string) {
  if (!requestId || !secret) return { status: "invalid" as const };
  const otp = String(otpInput || "").replace(/\D/g, "");
  let phoneLimited = false;

  // Every check commits its own attempt with a compare-and-swap on the exact JSON it read. A check
  // whose write loses the race tells the caller nothing and starts over, so at most
  // OTP_MAX_ATTEMPTS results (wrong/verified) can ever be returned per request, however many
  // calls run in parallel, and a correct OTP signs in exactly once.
  for (let i = 0; i < 8; i++) {
    const row = await prisma.emailOtpToken.findUnique({ where: { id: String(requestId) } });
    if (!row || !row.email.startsWith(KEY_PREFIX)) return { status: "invalid" as const };

    let data: StoredRequest;
    try {
      data = JSON.parse(row.otp);
    } catch {
      return { status: "invalid" as const };
    }
    if (!safeEqual(sha256(String(secret)), data.secretHash)) return { status: "invalid" as const };
    if (row.used) return { status: "used" as const };
    if (row.expiresAt.getTime() < Date.now()) return { status: "expired" as const };
    if (!data.otpHash) return { status: "no_otp" as const };

    const attempts = data.otpAttempts || 0;
    if (attempts >= OTP_MAX_ATTEMPTS) return { status: "locked" as const, attemptsLeft: 0 };

    // Per-number limit across all requests (counted once per call).
    if (i === 0 && !phoneLimited) {
      phoneLimited = true;
      if (!checkRateLimit(`phone-otp-verify:phone:${data.phone}`, OTP_PHONE_VERIFY_LIMIT, OTP_PHONE_VERIFY_WINDOW_MS).allowed) {
        return { status: "rate_limited" as const };
      }
    }

    const correct = otp.length === 6 && safeEqual(otpHashFor(otp, data.secretHash), data.otpHash);
    const next: StoredRequest = { ...data, otpAttempts: attempts + 1 };
    if (correct) {
      next.status = "verified";
      next.verifiedAt = new Date().toISOString();
    }
    if (!(await casRequest(row.id, row.otp, next, correct ? { used: true } : {}))) continue;

    if (correct) return { status: "verified" as const, phone: data.phone, purpose: data.purpose };
    const attemptsLeft = Math.max(0, OTP_MAX_ATTEMPTS - (attempts + 1));
    return attemptsLeft === 0 ? { status: "locked" as const, attemptsLeft } : { status: "wrong" as const, attemptsLeft };
  }
  return { status: "busy" as const };
}

/** Phone formats a stored number may have. */
export function phoneVariants(phone: string) {
  return [phone, `91${phone}`, `+91${phone}`, `+91 ${phone}`, `0${phone}`];
}

/**
 * Finds the shop this number may log in to: only the number the shop was approved with
 * (Vendor.contactPhone, which only IntriHub can change). The owner's personal number does not count,
 * because people can change that one themselves. An approved shop wins over any other status.
 */
export async function findVendorByPhone(phone: string) {
  if (!/^\d{10}$/.test(phone)) return null;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Vendor"
    WHERE right(regexp_replace("contactPhone", '[^0-9]', '', 'g'), 10) = ${phone}
    ORDER BY (status = 'approved') DESC, "createdAt" DESC
    LIMIT 1`;
  if (!rows[0]) return null;
  return prisma.vendor.findUnique({ where: { id: rows[0].id }, include: { owner: true } });
}

/** Why a shop that is not approved cannot log in, in one line. */
export function vendorStatusMessage(status: string, reason?: string | null) {
  if (status === "pending")
    return "Your vendor application is currently under review by the Intrihub Admin team. You will be notified upon approval.";
  if (status === "suspended")
    return "Your vendor store has been suspended. Please contact Intrihub Partner Support at +91 7090120211.";
  if (status === "rejected")
    return `Your vendor application was not approved.${reason ? ` Reason: ${reason}` : " Please contact partner support."}`;
  return `Your vendor account status is ${status}. Please contact partner support.`;
}

/** Finds the customer with this number, or creates one. */
export async function findOrCreateCustomerByPhone(phone: string) {
  const existing = await prisma.user.findFirst({
    where: { phone: { in: phoneVariants(phone) } },
    include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] } },
  });
  if (existing) {
    if (!existing.phoneVerified) {
      await prisma.user.update({ where: { id: existing.id }, data: { phoneVerified: true } });
      existing.phoneVerified = true;
    }
    return existing;
  }
  return prisma.user.create({
    data: {
      phone,
      phoneVerified: true,
      authProvider: "phone",
      role: "customer",
      name: `Customer ${phone.slice(-4)}`,
    },
    include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] } },
  });
}
