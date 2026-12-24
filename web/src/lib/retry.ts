export interface RetryOptions {
  retries?: number;
  baseDelay?: number;
  maxDelay?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const { retries = 3, baseDelay = 600, maxDelay = 10_000, shouldRetry } = opts;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      // Never retry aborted requests (React Query cancellation, navigation)
      if (err instanceof DOMException && err.name === 'AbortError') break;
      if (attempt === retries) break;
      if (shouldRetry && !shouldRetry(err, attempt)) break;
      const jitter = Math.random() * 200;
      const delay = Math.min(baseDelay * 2 ** attempt + jitter, maxDelay);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw lastError;
}
