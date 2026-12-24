import { supabase } from './supabase';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const TIMEOUT_MS = 15_000;

// ── Error types ───────────────────────────────────────────────────────────────

export class ApiResponseError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiResponseError';
  }
}

export class NetworkError extends Error {
  constructor(message = 'Network request failed. Check your connection.') {
    super(message);
    this.name = 'NetworkError';
  }
}

// ── Token cache (avoids a Supabase storage read on every parallel request) ───

let _cachedToken: string | null = null;
let _tokenExpiry = 0;

export async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (_cachedToken && _tokenExpiry > now + 60_000) return _cachedToken;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    _cachedToken = null;
    _tokenExpiry = 0;
    throw new ApiResponseError(401, 'UNAUTHENTICATED', 'Not authenticated');
  }

  _cachedToken = data.session.access_token;
  _tokenExpiry = (data.session.expires_at ?? 0) * 1000;
  return _cachedToken;
}

export function clearTokenCache() {
  _cachedToken = null;
  _tokenExpiry = 0;
}

// ── Core fetch with timeout ───────────────────────────────────────────────────

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body != null ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw new NetworkError('Request timed out.');
    throw new NetworkError();
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let body: any = {};
    try { body = await res.json(); } catch { /* ignore parse errors */ }
    throw new ApiResponseError(
      res.status,
      body?.code ?? 'UNKNOWN',
      body?.message ?? `HTTP ${res.status}`,
      body?.details,
    );
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ── Typed helpers ─────────────────────────────────────────────────────────────

export const api = {
  get:    <T>(path: string)                         => request<T>(path),
  post:   <T>(path: string, body: unknown)           => request<T>(path, { method: 'POST',   body: JSON.stringify(body) }),
  patch:  <T>(path: string, body: unknown)           => request<T>(path, { method: 'PATCH',  body: JSON.stringify(body) }),
  delete: <T>(path: string)                         => request<T>(path, { method: 'DELETE' }),
};
