import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyJwt, { TokenOrHeader } from '@fastify/jwt';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyHelmet from '@fastify/helmet';
import { FastifyRequest } from 'fastify';
import jwksRsa from 'jwks-rsa';
import { config, isAllowedOrigin } from './config.js';
import { errorHandler } from './common/middleware/errorHandler.js';
import { restaurantRoutes } from './restaurants/restaurants.routes.js';
import { userRoutes } from './users/users.routes.js';
import { menuRoutes } from './menu/menu.routes.js';
import { orderRoutes } from './orders/orders.routes.js';
import { inventoryRoutes } from './inventory/inventory.routes.js';
import { recipeRoutes } from './recipes/recipes.routes.js';
import { closingRoutes } from './closing/closing.routes.js';
import { tablesRoutes } from './tables/tables.routes.js';
import { staffRoutes } from './staff/staff.routes.js';
import { notificationRoutes } from './notifications/notification.routes.js';
import { auditRoutes } from './audit/audit.routes.js';
import { reportRoutes } from './reports/reports.routes.js';
import { dashboardRoutes } from './dashboard/dashboard.routes.js';
import { startCronJobs } from './common/utils/cronJobs.js';
import { prisma } from './common/utils/prisma.js';
import { getRedis } from './lib/redis.js';
import {
  register as metricsRegistry,
  httpRequestsTotal,
  httpRequestDuration,
  redisAvailableGauge,
} from './lib/metrics.js';

export async function buildApp() {
  const app = Fastify({
    genReqId: () => crypto.randomUUID(),
    bodyLimit: 1 * 1024 * 1024,
    logger: {
      level: config.NODE_ENV === 'production' ? 'info' : 'info',
      hooks: {
        logMethod(args: unknown[], method: (...logArgs: unknown[]) => void) {
          if (args.some((arg) => typeof arg === 'string' && arg.includes('stream closed prematurely'))) {
            return;
          }
          method.apply(this, args);
        },
      },
      ...(config.NODE_ENV !== 'production' && {
        transport: { target: 'pino-pretty', options: { colorize: true } },
      }),
    },
  });

  app.setErrorHandler(errorHandler);

  // ── Plugins ───────────────────────────────────────────────────────────────

  // Security headers — must be registered before routes.
  // CSP is intentionally permissive here (API-only); the frontend Caddy/Next.js
  // layer enforces stricter CSP for browser clients.
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false,  // API server — no HTML responses
    crossOriginEmbedderPolicy: false,
  });

  await app.register(fastifyCors, {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  // Global rate limit: 200 req/min per IP.
  // keyGenerator falls back to IP so authenticated user IDs can be used on
  // routes where req.user is already populated by a preValidation hook.
  await app.register(fastifyRateLimit, {
    max: 200,
    timeWindow: '1 minute',
    keyGenerator: (req) => {
      const user = (req as FastifyRequest & { user?: { sub?: string } }).user;
      return user?.sub ?? req.ip;
    },
    errorResponseBuilder: (_req, context) => ({
      error: {
        code: 'RATE_LIMITED',
        message: `Too many requests. Retry after ${Math.ceil(context.ttl / 1000)}s`,
      },
    }),
  });

  // Suppress premature close noise — this fires when the browser cancels a
  // request (navigation, React strict mode double-fetch, stale query abort).
  // The data was already sent; this is not an application error.
  // We suppress both the onError hook *and* override the logger's default
  // serializer for the response close event so it doesn't emit ERROR.
  app.addHook('onError', (req, _reply, error, done) => {
    if (error.message === 'premature close') {
      // Swallow — Fastify already logged at INFO level via "request completed".
      // Downgrade to trace so it doesn't pollute logs.
      req.log.trace({ reqId: req.id }, 'client disconnected early (premature close — suppressed)');
      done();
      return;
    }
    done();
  });

  // Additionally hook into the reply's 'close' event at the onResponse level
  // to prevent the default "stream closed prematurely" ERROR from firing.
  // Fastify 5 uses the onRequestAbort hook for this.
  app.addHook('onRequestAbort', (req, done) => {
    req.log.debug({ reqId: req.id }, 'request aborted by client');
    done();
  });

  // ── Observability hooks ───────────────────────────────────────────────────
  // Track request latency and totals for Prometheus.
  // Also stamp every response with X-Request-Id for distributed tracing.
  app.addHook('onRequest', (req, _reply, done) => {
    (req as FastifyRequest & { _metricsTimer?: () => number }).
      _metricsTimer = httpRequestDuration.startTimer();
    done();
  });

  app.addHook('onResponse', (req, reply, done) => {
    const route = (req.routeOptions as { url?: string } | undefined)?.url ?? 'unknown';
    const labels = {
      method: req.method,
      route,
      status_code: String(reply.statusCode),
    };
    const timer = (req as FastifyRequest & { _metricsTimer?: () => number })._metricsTimer;
    if (timer) timer();
    httpRequestsTotal.inc(labels);
    done();
  });

  // Propagate Fastify's built-in request ID to the response so callers can
  // correlate logs, metrics, and support tickets.
  app.addHook('onSend', (_req, reply, payload, done) => {
    reply.header('X-Request-Id', _req.id);
    done(null, payload);
  });

  // Supabase projects sign JWTs with ES256 (asymmetric JWKS).
  // In test mode use HS256 with JWT_TEST_SECRET so tests run without Supabase.
  if (config.NODE_ENV === 'test' && config.JWT_TEST_SECRET) {
    await app.register(fastifyJwt, {
      secret: config.JWT_TEST_SECRET,
      verify: { algorithms: ['HS256'] },
    });
  } else {
    const jwksClient = jwksRsa({
      jwksUri: `${config.SUPABASE_URL}/auth/v1/.well-known/jwks.json`,
      cache: true,
      rateLimit: true,
    });
    await app.register(fastifyJwt, {
      secret: async (_req: FastifyRequest, tokenOrHeader: TokenOrHeader) => {
        const header = 'header' in tokenOrHeader ? tokenOrHeader.header : tokenOrHeader;
        const kid = (header as { kid?: string }).kid;
        if (!kid) throw new Error('No kid in token header');
        const key = await jwksClient.getSigningKey(kid);
        return key.getPublicKey();
      },
      decode: { complete: true },
      verify: { algorithms: ['ES256'] },
    });
  }

  // ── Routes ────────────────────────────────────────────────────────────────
  await app.register(restaurantRoutes, { prefix: '/api/v1' });
  await app.register(userRoutes, { prefix: '/api/v1' });
  await app.register(menuRoutes, { prefix: '/api/v1' });
  await app.register(orderRoutes, { prefix: '/api/v1' });
  await app.register(inventoryRoutes, { prefix: '/api/v1' });
  await app.register(recipeRoutes, { prefix: '/api/v1' });
  await app.register(closingRoutes, { prefix: '/api/v1' });
  await app.register(tablesRoutes, { prefix: '/api/v1/restaurants/:restaurantId/tables' });
  await app.register(staffRoutes, { prefix: '/api/v1' });
  await app.register(notificationRoutes, { prefix: '/api/v1' });
  await app.register(auditRoutes, { prefix: '/api/v1' });
  await app.register(reportRoutes, { prefix: '/api/v1' });
  await app.register(dashboardRoutes, { prefix: '/api/v1' });

  // ── Cron jobs ─────────────────────────────────────────────────────────────
  startCronJobs();

  // ── Health check ──────────────────────────────────────────────────────────
  // Checks DB and Redis in parallel with 2 s per-probe timeout.
  // Returns 200 healthy / 503 degraded — suitable for load-balancer probes.
  // Timeouts prevent the endpoint from hanging when a dependency is degraded.
  const HEALTH_TIMEOUT_MS = 2_000;
  function withHealthTimeout<T>(p: Promise<T>): Promise<T> {
    return Promise.race([
      p,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), HEALTH_TIMEOUT_MS)
      ),
    ]);
  }

  app.get('/health', async (_req, reply) => {
    const [dbResult, redisResult] = await Promise.allSettled([
      withHealthTimeout(prisma.$queryRaw`SELECT 1`),
      withHealthTimeout((async () => {
        const r = getRedis();
        if (!r) return 'not_configured';
        await r.ping();
        return 'ok';
      })()),
    ]);

    const database    = dbResult.status    === 'fulfilled' ? 'ok' : 'error';
    const redisStatus = redisResult.status === 'rejected'
      ? 'error'
      : (redisResult.value as string);

    // Keep Redis metric in sync with health probe
    redisAvailableGauge.set(redisStatus === 'ok' ? 1 : 0);

    const healthy = database === 'ok';

    return reply.status(healthy ? 200 : 503).send({
      status: healthy ? 'healthy' : 'degraded',
      checks: { database, redis: redisStatus },
      timestamp: new Date().toISOString(),
    });
  });

  // ── Prometheus metrics scrape endpoint ───────────────────────────────────
  // Expose /metrics for Prometheus. In a production environment this endpoint
  // should be restricted to internal network access only (e.g. via firewall
  // rule or NGINX allow/deny — not application-level auth to keep it fast).
  app.get('/metrics', {
    config: { skipAuth: true },
  }, async (_req, reply) => {
    reply.header('Content-Type', metricsRegistry.contentType);
    return metricsRegistry.metrics();
  });

  return app;
}
