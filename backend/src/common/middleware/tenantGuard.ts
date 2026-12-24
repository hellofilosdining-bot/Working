import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../utils/prisma.js';
import { Errors } from '../errors/AppError.js';
import { UserRole } from '@prisma/client';

interface TenantGuardOptions {
  roles?: UserRole[];
}

// ── In-process membership cache ───────────────────────────────────────────────
// Avoids a DB round-trip on every request for the same (userId, restaurantId).
// TTL is short enough that role changes propagate within 30 s.
// Max 1000 entries — well within memory bounds for a single-restaurant prototype.

const CACHE_TTL_MS  = 30_000;
const CACHE_MAX     = 1000;

interface CacheEntry {
  role:      UserRole;
  isActive:  boolean;
  expiresAt: number;
}

const membershipCache = new Map<string, CacheEntry>();

function cacheKey(userId: string, restaurantId: string) {
  return `${userId}:${restaurantId}`;
}

function getCached(userId: string, restaurantId: string): CacheEntry | null {
  const entry = membershipCache.get(cacheKey(userId, restaurantId));
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    membershipCache.delete(cacheKey(userId, restaurantId));
    return null;
  }
  return entry;
}

function setCached(userId: string, restaurantId: string, role: UserRole, isActive: boolean) {
  if (membershipCache.size >= CACHE_MAX) {
    // Evict the oldest entry
    membershipCache.delete(membershipCache.keys().next().value!);
  }
  membershipCache.set(cacheKey(userId, restaurantId), {
    role, isActive, expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

/** Call this when a user's role or active status changes so the cache stays fresh. */
export function invalidateMembershipCache(userId: string, restaurantId: string) {
  membershipCache.delete(cacheKey(userId, restaurantId));
}

// ── Guard factory ─────────────────────────────────────────────────────────────

export function tenantGuard(options: TenantGuardOptions = {}) {
  return async function (req: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const user = req.user as { sub: string };
    const { restaurantId } = req.params as { restaurantId?: string };

    if (!restaurantId) {
      throw Errors.badRequest('restaurantId param is required');
    }

    // Try cache first
    let cached = getCached(user.sub, restaurantId);

    if (!cached) {
      const row = await prisma.restaurantUser.findUnique({
        where: { restaurantId_userId: { restaurantId, userId: user.sub } },
        select: { role: true, isActive: true },
      });

      if (!row) {
        throw Errors.forbidden('You do not have access to this restaurant');
      }

      setCached(user.sub, restaurantId, row.role, row.isActive);
      cached = { role: row.role, isActive: row.isActive, expiresAt: 0 };
    }

    if (!cached.isActive) {
      throw Errors.forbidden('You do not have access to this restaurant');
    }

    if (options.roles && !options.roles.includes(cached.role as UserRole)) {
      throw Errors.forbidden(
        `Required role: ${options.roles.join(' or ')}. Your role: ${cached.role}`,
      );
    }

    req.membership = { role: cached.role, isActive: cached.isActive };
  };
}
