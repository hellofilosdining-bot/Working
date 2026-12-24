import { getRedis } from './redis.js';

const LOCK_PREFIX = 'dlock:';
const DEFAULT_TTL_MS = 60_000; // 1 minute — enough for any cron job

// Atomic compare-and-delete: returns 1 if deleted, 0 if token mismatch.
// A single EVAL call prevents the race between GET + DEL where a crashed
// instance's TTL could expire and another instance re-acquire the lock
// before the original holder deletes it.
const RELEASE_SCRIPT =
  'if redis.call("GET",KEYS[1])==ARGV[1] then return redis.call("DEL",KEYS[1]) else return 0 end';

/**
 * Acquire a Redis-based distributed lock, run fn, then release atomically.
 *
 * - If Redis is unavailable, fn runs without a lock (acceptable single-instance
 *   degradation — same behaviour as before Redis was introduced).
 * - If another instance already holds the lock, fn is skipped and null returned.
 * - Lock TTL ensures automatic release even if the process crashes mid-run.
 * - Release is atomic (Lua EVAL) — no window for a foreign instance to have its
 *   lock accidentally deleted by a late-returning original holder.
 */
export async function withDistributedLock<T>(
  name: string,
  fn: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T | null> {
  const redis = getRedis();

  if (!redis) {
    // No Redis configured — run without lock (single-instance safe)
    return fn();
  }

  const key   = `${LOCK_PREFIX}${name}`;
  const token = crypto.randomUUID();

  let acquired: boolean;
  try {
    const result = await redis.set(key, token, 'PX', ttlMs, 'NX');
    acquired = result === 'OK';
  } catch (err) {
    console.error(`[lock] redis error acquiring ${name}:`, (err as Error).message);
    return fn(); // Redis error — run without lock rather than skipping silently
  }

  if (!acquired) {
    console.info(`[lock] ${name} already held by another instance — skipping this run`);
    return null;
  }

  try {
    return await fn();
  } finally {
    try {
      // Atomic compare-and-delete: only deletes the key if we still own it.
      await redis.eval(RELEASE_SCRIPT, 1, key, token);
    } catch {
      // Best-effort — the TTL will expire the lock naturally
    }
  }
}
