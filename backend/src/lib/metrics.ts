import {
  Registry,
  Counter,
  Histogram,
  Gauge,
  collectDefaultMetrics,
} from 'prom-client';

// Single registry per process — Prometheus scrapes each instance separately so
// multi-instance deployments work correctly without label conflicts.
export const register = new Registry();
register.setDefaultLabels({ service: 'restaurant-os' });

// Process metrics: CPU, memory, GC pause, event-loop lag.
collectDefaultMetrics({ register });

// ── HTTP ──────────────────────────────────────────────────────────────────────

export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests by method, route, and status code',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'],
  // Fine-grained low end (5–50 ms) + coarse high end (1–5 s) for SLA tracking
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

// ── WebSocket ─────────────────────────────────────────────────────────────────

export const wsConnectionsActive = new Gauge({
  name: 'ws_connections_active',
  help: 'Number of currently active WebSocket connections',
  registers: [register],
});

export const wsConnectionsTotal = new Counter({
  name: 'ws_connections_total',
  help: 'Total WebSocket connections attempted',
  labelNames: ['outcome'],   // 'accepted' | 'rejected'
  registers: [register],
});

// ── Report cache ──────────────────────────────────────────────────────────────

export const cacheOpsTotal = new Counter({
  name: 'cache_ops_total',
  help: 'Report cache operations by type and storage backend',
  labelNames: ['operation', 'backend'],
  // operation: hit | miss | set | invalidate
  // backend:   redis | memory
  registers: [register],
});

// ── Report generation ─────────────────────────────────────────────────────────

export const reportGenerationDuration = new Histogram({
  name: 'report_generation_duration_seconds',
  help: 'End-to-end time to generate a restaurant report (DB + optional AI)',
  labelNames: ['ai_enabled'],
  buckets: [0.5, 1, 2, 5, 10, 20, 30, 60, 120],
  registers: [register],
});

export const reportGenerationsTotal = new Counter({
  name: 'report_generations_total',
  help: 'Total report generation requests by source',
  labelNames: ['source', 'ai_enabled'],
  // source: cache | inflight_coalesce | generated
  registers: [register],
});

// ── Redis ─────────────────────────────────────────────────────────────────────

export const redisAvailableGauge = new Gauge({
  name: 'redis_available',
  help: '1 when Redis connection is healthy, 0 when unavailable or not configured',
  registers: [register],
});

// ── Errors ────────────────────────────────────────────────────────────────────

export const errorsTotal = new Counter({
  name: 'errors_total',
  help: 'Application errors by error code and HTTP status',
  labelNames: ['code', 'status_code'],
  registers: [register],
});

// ── Background jobs ───────────────────────────────────────────────────────────

export const backgroundJobsTotal = new Counter({
  name: 'background_jobs_total',
  help: 'Background job completions by queue and outcome',
  labelNames: ['queue', 'outcome'],  // outcome: completed | failed
  registers: [register],
});

export const backgroundJobDuration = new Histogram({
  name: 'background_job_duration_seconds',
  help: 'Background job processing time in seconds',
  labelNames: ['queue'],
  buckets: [0.1, 0.5, 1, 5, 10, 30, 60, 120, 300],
  registers: [register],
});
