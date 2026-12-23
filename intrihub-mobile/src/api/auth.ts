import { apiClient, setStoredTokens, clearStoredTokens } from "./client";
import { User } from "../types";

export interface AuthResponse {
  success: boolean;
  message?: string;
  error?: string;
  user?: User;
  tokens?: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  };
}

export async function checkAuthMethod(
  emailOrPhone: string,
  purpose = "customer"
): Promise<{ success: boolean; loginMethod: "otp" | "password" | "not_found"; name?: string; error?: string }> {
  const isEmail = emailOrPhone.includes("@");
  const payload = {
    purpose,
    ...(isEmail ? { email: emailOrPhone } : { phone: emailOrPhone }),
  };
  const res = await apiClient.post("/api/mobile/auth/check-method", payload);
  return res.data;
}

export async function loginWithPassword(
  email: string,
  password: string,
  purpose = "customer"
): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/login-password", {
    email,
    password,
    purpose,
  });
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function sendOtp(emailOrPhone: string): Promise<{ success: boolean; message?: string; error?: string }> {
  const isEmail = emailOrPhone.includes("@");
  const payload = isEmail ? { email: emailOrPhone } : { phone: emailOrPhone };
  const res = await apiClient.post("/api/mobile/auth/send-otp", payload);
  return res.data;
}

export async function verifyOtp(params: {
  emailOrPhone: string;
  otp: string;
  name?: string;
}): Promise<AuthResponse> {
  const isEmail = params.emailOrPhone.includes("@");
  const payload = {
    otp: params.otp,
    name: params.name,
    ...(isEmail ? { email: params.emailOrPhone } : { phone: params.emailOrPhone }),
  };
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/verify-otp", payload);
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function loginWithPhoneOrEmail(identifier: string, name?: string): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/login", { identifier, name });
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function getProfile(): Promise<{ success: boolean; user?: User; error?: string }> {
  const res = await apiClient.get("/api/mobile/auth/me");
  return res.data;
}

export async function updateProfile(data: {
  name?: string;
  email?: string;
  avatar?: string;
  phone?: string;
}): Promise<{ success: boolean; user?: User; error?: string }> {
  const res = await apiClient.patch("/api/mobile/auth/me", data);
  return res.data;
}

export async function loginWithGoogle(params: {
  idToken?: string;
  accessToken?: string;
  profile?: { email?: string; name?: string; avatar?: string };
}): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/google", params);
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function logout(): Promise<void> {
  try {
    const { unregisterCustomerPushToken } = await import("../hooks/usePushNotifications");
    await unregisterCustomerPushToken().catch(() => {});
  } catch {}
  await clearStoredTokens();
}

export async function uploadAvatarImage(
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const formData = new FormData();
    const cleanName = fileName || `avatar-${Date.now()}.jpg`;
    const cleanType = mimeType || "image/jpeg";

    formData.append("file", {
      uri,
      name: cleanName,
      type: cleanType,
    } as any);

    const baseURL = apiClient.defaults.baseURL || "https://www.intrihub.com";
    const res = await fetch(`${baseURL}/api/upload`, {
      method: "POST",
      body: formData,
      headers: {
        Accept: "application/json",
      },
    });

    const data = await res.json();
    if (res.ok && data.success) {
      const fullUrl = data.url.startsWith("http") ? data.url : `${baseURL}${data.url}`;
      return { success: true, url: fullUrl };
    }
    return { success: false, error: data.error || "Upload failed" };
  } catch (err: any) {
    console.error("uploadAvatarImage error:", err);
    return { success: false, error: err.message || "Failed to upload avatar" };
  }
}

// ── Mobile-number login with WhatsApp (free, no SMS) ──
// 1. startPhoneLogin returns a wa.me link with "IntriHub login code: 123456" already typed.
// 2. The user sends it from their own WhatsApp; checkPhoneLogin then returns the session.
// Preferred: when otpSent is true, a 6-digit OTP was sent on WhatsApp; verifyPhoneOtp signs in.
export interface PhoneLoginStart {
  success: boolean;
  error?: string;
  requestId?: string;
  secret?: string;
  code?: string;
  whatsappLink?: string;
  whatsappNumber?: string;
  expiresIn?: number;
  /** True when a 6-digit OTP was sent to the number on WhatsApp. */
  otpSent?: boolean;
  resendIn?: number;
  status?: string;
  retryAfter?: number;
}

export async function startPhoneLogin(phone: string): Promise<PhoneLoginStart> {
  const res = await apiClient.post<PhoneLoginStart>(
    "/api/auth/phone-login/start",
    { phone, purpose: "customer" },
    { validateStatus: () => true }
  );
  return res.data || { success: false, error: "Could not start mobile login" };
}

export async function checkPhoneLogin(
  requestId: string,
  secret: string,
  pushToken?: string
): Promise<AuthResponse & { status?: string; vendorStatus?: string }> {
  const res = await apiClient.post(
    "/api/auth/phone-login/status",
    { requestId, secret, client: "mobile", pushToken },
    { validateStatus: () => true }
  );
  const data = res.data || { success: false, status: "error" };
  if (data.success && data.status === "verified" && data.tokens) {
    await setStoredTokens(data.tokens.accessToken, data.tokens.refreshToken);
  }
  return data;
}

export async function verifyPhoneOtp(
  requestId: string,
  secret: string,
  otp: string,
  pushToken?: string
): Promise<AuthResponse & { status?: string; vendorStatus?: string; attemptsLeft?: number }> {
  const res = await apiClient.post(
    "/api/auth/phone-login/verify",
    { requestId, secret, otp, client: "mobile", pushToken },
    { validateStatus: () => true }
  );
  const data = res.data || { success: false, status: "error" };
  if (data.success && data.status === "verified" && data.tokens) {
    await setStoredTokens(data.tokens.accessToken, data.tokens.refreshToken);
  }
  return data;
}
