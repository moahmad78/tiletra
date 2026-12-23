/**
 * Mobile-number login through WhatsApp ("reverse OTP").
 *
 * 1. The user enters their number. `startPhoneLogin` makes a 6-digit code and a link that opens
 *    WhatsApp with "IntriHub login code: 123456" already typed, addressed to our business number.
 * 2. The user taps Send. Meta calls our webhook with the message; `confirmFromWhatsApp` checks
 *    that it came from the same number that asked for the code, and marks the request verified.
 * 3. The page or app polls `claimPhoneLogin` with the secret only it holds, and gets signed in.
 *
 * Why this way: a message the customer sends us opens a free service window, so the login costs
 * nothing (no SMS, no paid OTP template), and it proves the person holds that WhatsApp number.
 *
 * WhatsApp OTP (preferred): `startPhoneLogin` also sends a separate 6-digit OTP to the number
 * through the approved authentication template. The OTP is never returned to the client and is
 * stored only as a hash; `verifyPhoneOtp` checks it (max OTP_MAX_ATTEMPTS tries). If the send
 * fails (template not approved, payment, etc.), the client falls back to the reverse flow above,
 * which stays valid for the same request.
 *
 * Storage: rows live in the existing EmailOtpToken table (no schema change), with
 * `email = "wa-login:<code>"` and the request details as JSON in `otp`.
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

/** Each template OTP costs money: global caps, env-configurable. Over the cap -> reverse flow. */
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
 * Never logs the code or the token. Returns a short reason on failure so the client can fall back.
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

/** The number customers send the code to. Must be the WhatsApp Cloud API number. */
export function loginWhatsAppNumber() {
  return (process.env.WHATSAPP_LOGIN_NUMBER || "917090120211").replace(/\D/g, "");
}

/** WhatsApp login is only switched on when webhook signatures can be checked. */
export function phoneLoginEnabled() {
  // Switch off with PHONE_LOGIN_ENABLED=false (e.g. while the WhatsApp number is not registered);
  // users then see "use email" instead of waiting on a message that never arrives.
  if ((process.env.PHONE_LOGIN_ENABLED || "").trim().toLowerCase() === "false") return false;
  return Boolean(process.env.WHATSAPP_APP_SECRET);
}

function sha256(s: string) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Checks Meta's X-Hub-Signature-256 header against the raw webhook body. */
export function verifyWhatsAppSignature(rawBody: string, header: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, header);
}

export function loginMessageText(code: string) {
  return `IntriHub login code: ${code}`;
}

export async function startPhoneLogin(phone: string, purpose: PhoneLoginPurpose) {
  // A code that is not in use by another open request.
  let code = "";
  for (let i = 0; i < 8; i++) {
    const c = String(crypto.randomInt(100000, 1000000));
    const clash = await prisma.emailOtpToken.findFirst({
      where: { email: KEY_PREFIX + c, used: false, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!clash) {
      code = c;
      break;
    }
  }
  if (!code) throw new Error("Could not create a login code, please try again");

  const secret = crypto.randomBytes(24).toString("base64url");
  const data: StoredRequest = { phone, purpose, secretHash: sha256(secret), status: "pending" };

  // A separate OTP for the WhatsApp template. It is never returned to the client (unlike `code`,
  // which is safe to show because the reverse flow needs a message *from* the user's number).
  let otp = "";
  do otp = String(crypto.randomInt(100000, 1000000));
  while (otp === code);
  if (whatsappOtpEnabled()) {
    data.otpHash = otpHashFor(otp, data.secretHash);
    data.otpAttempts = 0;
    // Reserve the send first; the cap check below counts this row too, so parallel starts can
    // never go over the cap (at worst they both fall back).
    data.otpSent = true;
  }
  const row = await prisma.emailOtpToken.create({
    data: {
      email: KEY_PREFIX + code,
      otp: JSON.stringify(data),
      expiresAt: new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000),
    },
    select: { id: true, otp: true },
  });

  let otpSent = false;
  let otpError: string | undefined;
  if (data.otpHash) {
    const caps = otpSendCaps();
    const reserved = (since: number) =>
      prisma.emailOtpToken.count({
        where: { email: { startsWith: KEY_PREFIX }, createdAt: { gte: new Date(Date.now() - since) }, otp: { contains: SENT_MARK } },
      });
    const overCap = (await reserved(60 * 60 * 1000)) > caps.perHour || (await reserved(24 * 60 * 60 * 1000)) > caps.perDay;
    const sent: OtpSendResult = overCap ? { ok: false, reason: "send_cap" } : await sendLoginOtpOnWhatsApp(phone, otp);
    if (overCap) console.warn("[phone-login] WhatsApp OTP send cap reached; using WhatsApp message login");
    otpSent = sent.ok;
    if (!sent.ok) {
      otpError = sent.reason;
      // No OTP went out: drop the hash so this request can only finish through the reverse flow,
      // and release the reservation so it does not count towards the cap.
      const next = { ...data };
      delete next.otpHash;
      delete next.otpAttempts;
      delete next.otpSent;
      await casRequest(row.id, row.otp, next);
    }
  }

  const text = loginMessageText(code);
  return {
    otpSent,
    ...(otpError ? { otpError } : {}),
    otpLength: 6,
    resendIn: OTP_RESEND_SECONDS,
    requestId: row.id,
    secret,
    code,
    expiresIn: EXPIRY_MINUTES * 60,
    whatsappNumber: loginWhatsAppNumber(),
    // wa.me works on phones (opens the app) and on desktop (opens WhatsApp Web / Desktop).
    whatsappLink: `https://wa.me/${loginWhatsAppNumber()}?text=${encodeURIComponent(text)}`,
  };
}

/**
 * Called by the WhatsApp webhook for every incoming text. Returns the reply to send, or null when
 * the message is not a login code (so the normal chat bot handles it).
 */
export async function confirmFromWhatsApp(fromWaId: string, text: string): Promise<string | null> {
  const m = /intrihub\s+login\s+code\D{0,5}(\d{6})/i.exec(text || "");
  if (!m) return null;
  const code = m[1];

  // Compare-and-swap with a few retries, so a concurrent OTP check cannot overwrite "verified"
  // (and this write cannot undo an OTP attempt counted in between).
  for (let i = 0; i < 5; i++) {
    const row = await prisma.emailOtpToken.findFirst({
      where: { email: KEY_PREFIX + code, used: false, expiresAt: { gt: new Date() } },
    });
    if (!row) return "❌ This login code has expired. Please go back to IntriHub and tap \"Verify with WhatsApp\" again.";

    let data: StoredRequest;
    try {
      data = JSON.parse(row.otp);
    } catch {
      return null;
    }
    if (data.status === "verified") return "✅ Already verified. Please go back to IntriHub.";

    const sender = normalizeIndianMobile(fromWaId);
    if (!sender || sender !== data.phone) {
      return `❌ Please send this code from the WhatsApp number you entered (ending ${data.phone.slice(-4)}).`;
    }

    const next: StoredRequest = { ...data, status: "verified", verifiedAt: new Date().toISOString() };
    if (await casRequest(row.id, row.otp, next)) {
      return "✅ Verified! You are now logged in to IntriHub. You can go back to the app or website.";
    }
  }
  return "⏳ Please try sending the code again.";
}

/**
 * Polled by the page/app that started the login. Gives the phone number once, after WhatsApp
 * verification, to the holder of the secret; the request is then used up.
 */
export async function claimPhoneLogin(requestId: string, secret: string) {
  if (!requestId || !secret) return { status: "invalid" as const };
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
  if (data.status !== "verified") return { status: "pending" as const };

  // Use it up atomically, so two polls cannot both sign in.
  const claimed = await prisma.emailOtpToken.updateMany({ where: { id: row.id, used: false }, data: { used: true } });
  if (claimed.count !== 1) return { status: "used" as const };
  return { status: "verified" as const, phone: data.phone, purpose: data.purpose };
}

/**
 * Checks the WhatsApp OTP typed by the user. On success the request is used up (like a verified
 * claim). Wrong codes count towards OTP_MAX_ATTEMPTS; after that the OTP is locked, but the
 * reverse flow for the same request still works.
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

/** Finds the vendor that owns this number (store contact number or owner's number). */
export async function findVendorByPhone(phone: string) {
  const variants = phoneVariants(phone);
  return prisma.vendor.findFirst({
    where: {
      OR: [{ contactPhone: { in: variants } }, { owner: { phone: { in: variants } } }],
    },
    include: { owner: true },
    orderBy: { createdAt: "desc" },
  });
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
