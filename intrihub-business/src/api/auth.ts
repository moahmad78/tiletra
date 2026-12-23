import { apiClient, setStoredTokens, clearStoredTokens, getStoredAccessToken } from "./client";
import { User } from "../types";

export interface AuthResponse {
  success: boolean;
  message?: string;
  error?: string;
  reason?: "NOT_FOUND" | "PENDING_APPROVAL" | "SUSPENDED" | "REJECTED" | "UNAPPROVED";
  email?: string;
  vendorName?: string;
  loginMethod?: "otp" | "password" | "not_found";
  rejectionReason?: string;
  locked?: boolean;
  lockoutUntil?: number;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  vendorStatus?: string;
  user?: User;
  vendor?: any;
  tokens?: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  };
}

export async function checkAuthMethod(emailOrPhone: string): Promise<{
  success: boolean;
  loginMethod: "otp" | "password" | "not_found";
  error?: string;
  reason?: "NOT_FOUND" | "PENDING_APPROVAL" | "SUSPENDED" | "REJECTED" | "UNAPPROVED";
  vendorName?: string;
  rejectionReason?: string;
  locked?: boolean;
  lockoutUntil?: number;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
}> {
  const isEmail = emailOrPhone.includes("@");
  const payload = {
    purpose: "business",
    ...(isEmail ? { email: emailOrPhone } : { phone: emailOrPhone }),
  };
  const res = await apiClient.post("/api/mobile/auth/check-method", payload);
  return res.data;
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const payload = {
    email: params.email,
    password: params.password,
    purpose: "business",
  };
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/login-password", payload);
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function sendOtp(emailOrPhone: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  reason?: "NOT_FOUND" | "PENDING_APPROVAL" | "SUSPENDED" | "REJECTED" | "UNAPPROVED";
  vendorName?: string;
  locked?: boolean;
  lockoutUntil?: number;
  retryAfterSeconds?: number;
}> {
  const isEmail = emailOrPhone.includes("@");
  const payload = {
    purpose: "business",
    ...(isEmail ? { email: emailOrPhone } : { phone: emailOrPhone }),
  };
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
    purpose: "business",
    ...(isEmail ? { email: params.emailOrPhone } : { phone: params.emailOrPhone }),
  };
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/verify-otp", payload);
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function loginWithPhoneOrEmail(identifier: string, name?: string): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/login", {
    identifier,
    name,
    purpose: "business",
  });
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
  const res = await apiClient.post<AuthResponse>("/api/mobile/auth/google", {
    ...params,
    purpose: "business",
  });
  if (res.data.success && res.data.tokens) {
    await setStoredTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
  }
  return res.data;
}

export async function logout(): Promise<void> {
  try {
    const { unregisterDevicePushToken } = await import("../hooks/usePushNotifications");
    await unregisterDevicePushToken().catch(() => {});
  } catch {}
  await clearStoredTokens();
}

export async function uploadBusinessImage(
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const formData = new FormData();
    const cleanName = fileName || `image-${Date.now()}.jpg`;
    const cleanType = mimeType || "image/jpeg";

    formData.append("file", {
      uri,
      name: cleanName,
      type: cleanType,
    } as any);

    const baseURL = apiClient.defaults.baseURL || "https://www.intrihub.com";
    const token = await getStoredAccessToken();
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetch(`${baseURL}/api/upload`, {
      method: "POST",
      body: formData,
      headers,
    });

    const data = await res.json();
    if (res.ok && data.success) {
      const fullUrl = data.url.startsWith("http") ? data.url : `${baseURL}${data.url}`;
      return { success: true, url: fullUrl };
    }
    return { success: false, error: data.error || "Upload failed" };
  } catch (err: any) {
    console.error("uploadBusinessImage error:", err);
    return { success: false, error: err?.message || "Failed to upload image" };
  }
}

export async function uploadBusinessDocument(
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const formData = new FormData();
    const cleanName = fileName || `kyc-doc-${Date.now()}.pdf`;
    const cleanType = mimeType || "application/pdf";

    formData.append("file", {
      uri,
      name: cleanName,
      type: cleanType,
    } as any);

    const baseURL = apiClient.defaults.baseURL || "https://www.intrihub.com";
    const token = await getStoredAccessToken();
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetch(`${baseURL}/api/upload`, {
      method: "POST",
      body: formData,
      headers,
    });

    const data = await res.json();
    if (res.ok && data.success) {
      const fullUrl = data.url.startsWith("http") ? data.url : `${baseURL}${data.url}`;
      return { success: true, url: fullUrl };
    }
    return { success: false, error: data.error || "Document upload failed" };
  } catch (err: any) {
    console.error("uploadBusinessDocument error:", err);
    return { success: false, error: err?.message || "Failed to upload document" };
  }
}

export async function updateUserProfile(data: {
  name?: string;
  phone?: string;
}): Promise<{ success: boolean; user?: any; error?: string }> {
  const res = await apiClient.patch("/api/mobile/auth/me", data);
  return res.data;
}

export async function resetAuthLockout(email?: string): Promise<{ success: boolean; message?: string }> {
  const secret = process.env.EXPO_PUBLIC_RESET_LOCKOUT_SECRET || "dev-lockout-secret";
  const res = await apiClient.post(
    "/api/mobile/auth/reset-lockout",
    {
      email: email || undefined,
    },
    {
      headers: {
        "x-admin-secret": secret,
      },
    }
  );
  return res.data;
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
    { phone, purpose: "vendor" },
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
