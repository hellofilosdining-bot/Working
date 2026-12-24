import { Server }           from 'socket.io';
import { Server as HttpServer } from 'http';
import { createAdapter }   from '@socket.io/redis-adapter';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config, isAllowedOrigin } from './config.js';
import { getRedis }        from './lib/redis.js';
import { prisma }          from './common/utils/prisma.js';
import {
  wsConnectionsActive,
  wsConnectionsTotal,
} from './lib/metrics.js';

// In test mode, verify HS256 with JWT_TEST_SECRET.
// In production, verify ES256 against Supabase's JWKS endpoint.
const isTestMode = config.NODE_ENV === 'test' && !!config.JWT_TEST_SECRET;
const JWKS = isTestMode
  ? null
  : createRemoteJWKSet(new URL(`${config.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));
const TEST_KEY = isTestMode ? new Uint8Array(Buffer.from(config.JWT_TEST_SECRET!)) : null;

let io: Server | null = null;

export function initSocket(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // ── FIX #5: Redis adapter for horizontal scaling ──────────────────────────
  // Attaches only when Redis is available. Falls back to single-instance
  // in-memory adapter transparently — preserving all room/event behaviour.
  const redis = getRedis();
  if (redis) {
    try {
      // Pub and sub MUST be separate connections (Redis pub/sub protocol constraint).
      // Error handlers are REQUIRED: without them an unhandled 'error' event on
      // either client crashes the Node.js process.
      const pubClient = redis.duplicate();
      const subClient = redis.duplicate();
      pubClient.on('error', (err: Error) =>
        console.error('[socket:redis:pub] error:', err.message));
      subClient.on('error', (err: Error) =>
        console.error('[socket:redis:sub] error:', err.message));
      io.adapter(createAdapter(pubClient, subClient));
      console.info('[socket] Redis adapter attached — horizontal scaling enabled');
    } catch (err) {
      console.error('[socket] failed to attach Redis adapter, using local adapter:', (err as Error).message);
    }
  }

  // ── FIX #6: JWT authentication middleware ─────────────────────────────────
  // Verifies the Supabase JWT passed in socket.handshake.auth.token.
  // Invalid or missing tokens are rejected before connection is established.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      let sub: string | undefined;
      if (TEST_KEY) {
        const { payload } = await jwtVerify(token, TEST_KEY, { algorithms: ['HS256'] });
        sub = payload.sub;
      } else {
        const { payload } = await jwtVerify(token, JWKS!, { algorithms: ['ES256'] });
        sub = payload.sub;
      }
      if (!sub) {
        wsConnectionsTotal.inc({ outcome: 'rejected' });
        return next(new Error('Invalid token: missing sub claim'));
      }
      socket.data.userId = sub;
      wsConnectionsTotal.inc({ outcome: 'accepted' });
      next();
    } catch {
      // Do not leak verification error details to the client
      wsConnectionsTotal.inc({ outcome: 'rejected' });
      next(new Error('Invalid or expired token'));
    }
  });

  // ── Connection handler ─────────────────────────────────────────────────────
  io.on('connection', (socket) => {
    wsConnectionsActive.inc();
    socket.on('disconnect', () => wsConnectionsActive.dec());

    // ── FIX #6: Server-side room verification ─────────────────────────────
    // The client requests to join a restaurant room. We verify the user is an
    // active member of that restaurant in the database before joining.
    // Replaces the previous trust-client-provided-id pattern.
    socket.on('join-restaurant', async (id: unknown) => {
      if (typeof id !== 'string' || !id) return;

      const userId = socket.data.userId as string | undefined;
      if (!userId) {
        socket.disconnect(true);
        return;
      }

      try {
        const membership = await prisma.restaurantUser.findFirst({
          where: { restaurantId: id, userId, isActive: true },
          select: { restaurantId: true },
        });

        if (!membership) {
          // Silently reject — don't expose which restaurants exist to the client
          console.warn(`[socket] unauthorized join-restaurant: userId=${userId} restaurantId=${id}`);
          return;
        }

        // Leave all existing restaurant rooms before joining the new one
        for (const room of socket.rooms) {
          if (room !== socket.id) socket.leave(room);
        }
        socket.join(id);
        socket.join(`user:${userId}`);
        socket.data.restaurantId = id;
      } catch (err) {
        console.error('[socket] membership check failed:', (err as Error).message);
        // Don't disconnect — the client can retry; the error is transient
      }
    });

    const userId = socket.data.userId as string | undefined;
    if (userId) socket.join(`user:${userId}`);
  });

  return io;
}

// Emit a lightweight notification to every client in the restaurant room.
// Clients react by invalidating their React Query cache — no payload needed.
export function emitToRestaurant(restaurantId: string, event: string) {
  io?.to(restaurantId).emit(event);
}

export function emitToUser(userId: string, event: string, payload?: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}
