export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

const TOKEN_KEY = "terranex_access_token";
const REFRESH_KEY = "terranex_refresh_token";
const CACHE_PREFIX = "terranex_cache_";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setTokens(access: string, refresh: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function getCachedSnapshot<T>(key: string): { data: T; cachedAt: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedSnapshot<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ data, cachedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  cacheKey?: string
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        msg = err.detail || err.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const data = (await res.json()) as T;
    if (cacheKey && (!options.method || options.method === "GET")) {
      setCachedSnapshot(cacheKey, data);
    }
    return data;
  } catch (err) {
    if (cacheKey && (!options.method || options.method === "GET")) {
      const cached = getCachedSnapshot<T>(cacheKey);
      if (cached) {
        return cached.data;
      }
    }
    throw err;
  }
}
