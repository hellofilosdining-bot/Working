import Redis from 'ioredis';
import { config } from '../config.js';

// Module-level singleton. Created immediately on first import so app.ts and
// socket.ts both see the same client when they call getRedis().

function createClient(): Redis | null {
  if (!config.REDIS_URL) return null;

  // Track whether a reconnect cycle is in progress so we don't spam
  // one log line per retry attempt (up to ~30 lines per outage otherwise).
  let _reconnecting = false;

  const client = new Redis(config.REDIS_URL, {
    lazyConnect: false,
    enableOfflineQueue: true,
    // Give up on a queued command after 3 attempts (not 3 seconds — the
    // retry timing follows the reconnect backoff, so worst-case ~3 retries
    // happen in a few seconds). Callers catch errors and fall back.
    maxRetriesPerRequest: 3,
    connectTimeout: 5_000,
    retryStrategy: (times) => {
      // Exponential back-off, capped at 30 s.
      // No upper limit on attempt count: if Redis comes back after an
      // extended outage the client must resume — never permanently stop.
      return Math.min(times * 500, 30_000);
    },
  });

  client.on('connect', () => console.info('[redis] connected'));
  client.on('ready',   () => {
    _reconnecting = false; // reset so the next outage logs again
    console.info('[redis] ready');
  });
  client.on('error',   (err: Error) => console.error('[redis] error:', err.message));
  client.on('close',   () => console.info('[redis] connection closed'));

  // Fires on every retry attempt — deduplicate to a single log line per cycle
  client.on('reconnecting', () => {
    if (!_reconnecting) {
      console.info('[redis] reconnecting…');
      _reconnecting = true;
    }
  });

  return client;
}

export const redis = createClient();

// Return the client only when it is in a usable state.
// After closeRedis() the status transitions to 'end' — callers fall back
// gracefully rather than receiving a permanently-closed client.
export function getRedis(): Redis | null {
  if (!redis) return null;
  if (redis.status === 'end') return null;
  return redis;
}

export async function closeRedis(): Promise<void> {
  if (redis) {
    await redis.quit().catch(() => redis.disconnect());
  }
}
