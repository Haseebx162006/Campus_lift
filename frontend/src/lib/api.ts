import {
  getStoredAccessToken,
  logoutSession,
  refreshAccessToken,
  storeAccessToken,
  type UserProfile,
} from "@/lib/auth";

export interface UpdateProfilePayload {
  full_name?: string | null;
  phone?: string | null;
  university_id_number?: string | null;
  department?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
}

export interface PublicUserProfile {
  user_id: number;
  full_name: string;
  department: string | null;
  bio: string | null;
  avatar_url: string | null;
  can_drive: boolean;
  rating_avg: number | null;
  rating_count: number;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function parseErrorDetail(data: unknown, fallback: string): string {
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

let inFlightRefresh: Promise<string | null> | null = null;

async function refreshTokenOnce(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = refreshAccessToken()
      .then((res) => res.access_token)
      .catch(() => {
        storeAccessToken(null);
        return null;
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  let token = getStoredAccessToken();
  if (!token && retryOnUnauthorized) {
    token = await refreshTokenOnce();
  }

  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers,
  });

  if (res.status === 401 && retryOnUnauthorized) {
    const nextToken = await refreshTokenOnce();
    if (nextToken) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set("Authorization", `Bearer ${nextToken}`);
      const retryRes = await fetch(path, {
        ...init,
        credentials: "include",
        headers: retryHeaders,
      });
      const retryData = await retryRes.json().catch(() => null);
      if (!retryRes.ok) {
        throw new ApiError(
          parseErrorDetail(retryData, `Request failed (${retryRes.status})`),
          retryRes.status
        );
      }
      return retryData as T;
    }
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      parseErrorDetail(data, `Request failed (${res.status})`),
      res.status
    );
  }
  return data as T;
}

export async function getMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me", { method: "GET" });
}

export async function updateMe(payload: UpdateProfilePayload): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function enableDriverMode(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me/enable-driver", {
    method: "POST",
  });
}

export async function getPublicUser(userId: number): Promise<PublicUserProfile> {
  return apiFetch<PublicUserProfile>(`/api/v1/users/${userId}`, {
    method: "GET",
  });
}

export async function logoutAllSessions(): Promise<{ message: string }> {
  try {
    return await apiFetch<{ message: string }>("/api/v1/auth/logout-all", {
      method: "POST",
    });
  } finally {
    storeAccessToken(null);
  }
}

export async function signOutCurrent(): Promise<void> {
  await logoutSession();
}
