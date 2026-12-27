export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface UserProfile {
  user_id: number;
  university_id: number;
  email: string;
  role: string;
  is_email_verified: boolean;
  full_name: string;
  phone: string | null;
  university_id_number: string | null;
  department: string | null;
  bio: string | null;
  avatar_url: string | null;
  can_drive: boolean;
  rating_avg: number | null;
  rating_count: number;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  university_id_number?: string;
  department?: string;
}

const ACCESS_STORAGE_KEY = "campuslift_access_token";
const USER_CACHE_TTL_MS = 15_000;

let cachedUser: { profile: UserProfile; cachedAt: number } | null = null;

export function cacheUserProfile(profile: UserProfile | null): void {
  cachedUser = profile ? { profile, cachedAt: Date.now() } : null;
}

export function consumeCachedUserProfile(): UserProfile | null {
  if (!cachedUser) return null;
  const { profile, cachedAt } = cachedUser;
  cachedUser = null;
  if (Date.now() - cachedAt > USER_CACHE_TTL_MS) return null;
  return profile;
}

export function isCuiLahoreEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@cuilahore.edu.pk") && normalized.indexOf("@") > 0;
}

export function isAdminRole(role?: string | null): boolean {
  return (role ?? "").trim().toLowerCase() === "admin";
}

function parseApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (first && typeof first === "object" && "msg" in first) {
      return String((first as { msg: unknown }).msg);
    }
  }
  return fallback;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(parseApiError(data, `Request failed (${res.status})`));
  }
  return data as T;
}

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ACCESS_STORAGE_KEY);
}

export function storeAccessToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.sessionStorage.setItem(ACCESS_STORAGE_KEY, token);
  } else {
    window.sessionStorage.removeItem(ACCESS_STORAGE_KEY);
  }
}

export async function loginWithPassword(email: string, password: string): Promise<TokenResponse> {
  const result = await apiRequest<TokenResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  storeAccessToken(result.access_token);
  return result;
}

export async function registerUser(payload: RegisterPayload): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      full_name: payload.full_name.trim(),
      phone: payload.phone?.trim() || null,
      university_id_number: payload.university_id_number?.trim() || null,
      department: payload.department?.trim() || null,
    }),
  });
}

export async function verifyEmailCode(email: string, code: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      code: code.trim(),
    }),
  });
}

export async function resendVerificationEmail(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/v1/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token: token.trim(), new_password: newPassword }),
  });
}

export async function refreshAccessToken(): Promise<TokenResponse> {
  const result = await apiRequest<TokenResponse>("/api/v1/auth/refresh", {
    method: "POST",
  });
  storeAccessToken(result.access_token);
  return result;
}

export async function fetchCurrentUser(accessToken: string): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/v1/users/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
    });
  } finally {
    storeAccessToken(null);
  }
}
