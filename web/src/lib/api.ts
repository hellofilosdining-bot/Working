import { createClient } from './supabase';
import { withRetry } from './retry';
import type { ApiError } from './types';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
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
  constructor(message = 'Network request failed. Please check your connection.') {
    super(message);
    this.name = 'NetworkError';
  }
}

// ── Token cache ──────────────────────────────────────────────────────────────
// Avoids a Supabase storage read on every parallel request. The cached token
// is considered stale 60 s before its stated expiry so we refresh early.

let _cachedToken: string | null = null;
let _tokenExpiry = 0;

async function getAuthHeader(): Promise<string> {
  const now = Date.now();
  if (_cachedToken && _tokenExpiry > now + 60_000) {
    return `Bearer ${_cachedToken}`;
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    _cachedToken = null;
    _tokenExpiry = 0;
    throw new ApiResponseError(401, 'UNAUTHENTICATED', 'Not authenticated');
  }

  _cachedToken = data.session.access_token;
  _tokenExpiry = (data.session.expires_at ?? 0) * 1000;
  return `Bearer ${_cachedToken}`;
}

/** Call this when the user signs out so stale tokens are not reused. */
export function clearTokenCache() {
  _cachedToken = null;
  _tokenExpiry = 0;
}

// ── Core request ──────────────────────────────────────────────────────────────

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new NetworkError("You're offline. Please check your connection.");
  }

  const auth = await getAuthHeader();

  return withRetry(
    async () => {
      let res: Response;
      try {
        // Merge the caller-supplied signal (e.g. React Query's abort signal)
        // with our own timeout signal so both cancellation paths work.
        const callerSignal = options.signal;
        const timeoutSignal = AbortSignal.timeout(TIMEOUT_MS);
        const signal = callerSignal
          ? AbortSignal.any([callerSignal, timeoutSignal])
          : timeoutSignal;

        res = await fetch(`${BASE}${path}`, {
          ...options,
          signal,
          headers: {
            ...(options.body != null ? { 'Content-Type': 'application/json' } : {}),
            Authorization: auth,
            ...options.headers,
          },
        });
      } catch (err) {
        // If the caller (React Query) aborted, re-throw as-is so RQ
        // recognises it as a cancellation, not a network failure.
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        if (err instanceof DOMException && err.name === 'TimeoutError') {
          throw new NetworkError('Request timed out. Please try again.');
        }
        throw new NetworkError();
      }

      if (!res.ok) {
        let body: { error?: ApiError } = {};
        try { body = await res.json(); } catch { /* ignore */ }
        const apiErr = body.error;
        throw new ApiResponseError(
          res.status,
          apiErr?.code    ?? 'UNKNOWN',
          apiErr?.message ?? `Request failed with status ${res.status}`,
          apiErr?.details,
        );
      }

      if (res.status === 204) return undefined as T;

      // Guard against truncated / empty bodies (e.g. race between abort and
      // response completion). Read as text first so we can give a clear error
      // instead of an opaque "Unexpected end of JSON input".
      const text = await res.text();
      if (!text) {
        throw new NetworkError('Server returned an empty response. Please try again.');
      }

      let json: { data: T } | T;
      try {
        json = JSON.parse(text);
      } catch {
        throw new NetworkError('Server returned an invalid response. Please try again.');
      }

      if (json !== null && typeof json === 'object' && 'data' in (json as object)) {
        return (json as { data: T }).data;
      }
      return json as T;
    },
    {
      retries: 2,
      baseDelay: 800,
      shouldRetry: (err) => !(err instanceof ApiResponseError) || (err as ApiResponseError).status >= 500,
    },
  );
}

// ── Public helpers ────────────────────────────────────────────────────────────

export const get   = <T>(path: string, opts?: RequestInit)                => request<T>(path, opts);
export const post  = <T>(path: string, body: unknown, opts?: RequestInit) => request<T>(path, { ...opts, method: 'POST',   body: JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown, opts?: RequestInit) => request<T>(path, { ...opts, method: 'PATCH',  body: JSON.stringify(body) });
export const del   = <T>(path: string, opts?: RequestInit)                => request<T>(path, { ...opts, method: 'DELETE' });

export const rPath = (restaurantId: string, suffix: string) =>
  `/api/v1/restaurants/${restaurantId}${suffix}`;
