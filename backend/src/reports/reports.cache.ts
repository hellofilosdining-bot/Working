import type { CacheEntry, FullReport } from './reports.types.js';
import { getRedis } from '../lib/redis.js';
import { cacheOpsTotal } from '../lib/metrics.js';

const TTL_MS  = 15 * 60 * 1000; // 15 minutes (memory fallback)
const TTL_SEC = 15 * 60;         // 15 minutes (Redis TTL)

// Process-local memory fallback — used when Redis is unavailable
const memStore = new Map<string, CacheEntry>();

// Process-local in-flight promise map — prevents duplicate expensive generation
// within the same instance. Redis cache prevents duplicates across instances.
const inFlight = new Map<string, Promise<FullReport>>();

function buildKey(restaurantId: string, from: string, to: string, aiEnabled: boolean): string {
  return `report:${restaurantId}:v3:${from}:${to}:${aiEnabled ? '1' : '0'}`;
}

class ReportCache {
  // ── Public cache key (exposed so controller can do coalescing check) ─────────
  key(restaurantId: string, from: string, to: string, aiEnabled: boolean): string {
    return buildKey(restaurantId, from, to, aiEnabled);
  }

  // ── Read ─────────────────────────────────────────────────────────────────────
  async get(restaurantId: string, from: string, to: string, aiEnabled: boolean): Promise<FullReport | null> {
    const k = buildKey(restaurantId, from, to, aiEnabled);
    const redis = getRedis();

    if (redis) {
      try {
        const raw = await redis.get(k);
        if (raw) {
          cacheOpsTotal.inc({ operation: 'hit', backend: 'redis' });
          return JSON.parse(raw) as FullReport;
        }
      } catch (err) {
        console.error('[cache:report] redis get error:', (err as Error).message);
        // Fall through to memory store
      }
    }

    const entry = memStore.get(k);
    if (!entry) {
      cacheOpsTotal.inc({ operation: 'miss', backend: redis ? 'redis' : 'memory' });
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      memStore.delete(k);
      cacheOpsTotal.inc({ operation: 'miss', backend: 'memory' });
      return null;
    }
    cacheOpsTotal.inc({ operation: 'hit', backend: 'memory' });
    return entry.data;
  }

  // ── Write ─────────────────────────────────────────────────────────────────────
  async set(restaurantId: string, from: string, to: string, aiEnabled: boolean, data: FullReport): Promise<void> {
    const k = buildKey(restaurantId, from, to, aiEnabled);
    const redis = getRedis();

    if (redis) {
      try {
        await redis.setex(k, TTL_SEC, JSON.stringify(data));
        cacheOpsTotal.inc({ operation: 'set', backend: 'redis' });
        return;
      } catch (err) {
        console.error('[cache:report] redis set error:', (err as Error).message);
        // Fall through to memory store
      }
    }

    memStore.set(k, { data, expiresAt: Date.now() + TTL_MS });
    cacheOpsTotal.inc({ operation: 'set', backend: 'memory' });
  }

  // ── Invalidate all entries for a restaurant ───────────────────────────────────
  async invalidate(restaurantId: string): Promise<void> {
    const redis = getRedis();
    const pattern = `report:${restaurantId}:*`;

    if (redis) {
      try {
        // SCAN instead of KEYS to avoid blocking Redis on large keyspaces
        let cursor = '0';
        do {
          const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
          cursor = next;
          if (keys.length) await redis.del(...keys);
        } while (cursor !== '0');
        cacheOpsTotal.inc({ operation: 'invalidate', backend: 'redis' });
        return;
      } catch (err) {
        console.error('[cache:report] redis invalidate error:', (err as Error).message);
        // Fall through to memory store
      }
    }

    for (const key of memStore.keys()) {
      if (key.startsWith(`report:${restaurantId}:`)) memStore.delete(key);
    }
    cacheOpsTotal.inc({ operation: 'invalidate', backend: 'memory' });
  }

  // ── In-flight coalescing ──────────────────────────────────────────────────────
  // Node.js is single-threaded: getInFlight + setInFlight must be called with no
  // awaits between them so the check-and-set is atomic within this process.

  getInFlight(cacheKey: string): Promise<FullReport> | undefined {
    return inFlight.get(cacheKey);
  }

  setInFlight(cacheKey: string, promise: Promise<FullReport>): void {
    inFlight.set(cacheKey, promise);
  }

  clearInFlight(cacheKey: string): void {
    inFlight.delete(cacheKey);
  }

  // Legacy synchronous size() kept for any diagnostics that might call it
  size(): number { return memStore.size; }
}

export const reportCache = new ReportCache();
