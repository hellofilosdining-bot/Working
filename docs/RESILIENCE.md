# Operational Resilience — Restaurant OS

This document describes how the platform behaves under various failure modes, what degrades gracefully vs. what fails hard, and how to recover.

## Degradation Matrix

| Component fails | User-visible impact | Recovery |
|---|---|---|
| **Redis** | Caching disabled, distributed locks bypassed (cron runs on all instances), no multi-instance socket fan-out | Auto-recovers when Redis reconnects — ioredis retries indefinitely with backoff |
| **Postgres** | All API calls fail (503 from /health). No data operations possible. | Automatic on DB recovery. Review connection pool exhaustion if slow. |
| **AI API (Claude/Gemini)** | Reports generate without AI section. `aiAnalytics.enabled: false` in response. | Transparent — next request with `aiEnabled: true` retries AI call |
| **SMTP** | Salary alert emails skipped. BullMQ email jobs fail and retry. | Jobs retry 5× with exponential backoff. Check SMTP config. |
| **Background workers (BullMQ)** | Report cache not pre-warmed (stale cache hits until next cron + worker cycle). Emails delayed. | Workers restart with the server process. Failed jobs remain in dead-letter queue for inspection. |
| **Single instance crash** | In-flight requests lost. WebSocket clients reconnect automatically (configurable delay). | Multi-instance deployments behind a load balancer minimise impact. |

---

## Failure Scenarios and Recovery Procedures

### Scenario 1 — Redis Outage

**What happens:**
- `getRedis()` returns `null` immediately (ioredis transitions to reconnecting state)
- `reportCache.get()` falls back to process-local `memStore` (15-min TTL)
- `withDistributedLock()` runs the guarded function without a lock (each instance executes independently)
- Cron: report prewarm runs on every instance (redundant but safe — idempotent write to cache)
- BullMQ: queue operations fail; `enqueueOrRun()` runs jobs inline as fallback

**Recovery:**
1. Redis restarts → ioredis reconnects automatically (no restart needed)
2. First `/health` call after reconnect sets `redis_available 1` in Prometheus
3. Cache gradually refills from new requests and next cron cycle

**Verification:**
```bash
curl http://localhost:3000/health
# → {"checks":{"redis":"error"}} when down, {"redis":"ok"} when recovered
```

---

### Scenario 2 — Database Slowdown / Pool Exhaustion

**What happens:**
- Requests queue waiting for a Prisma connection
- HTTP timeout depends on Fastify's `requestTimeout` (default: no limit — set in load balancer)
- `/health` returns 503 if the `SELECT 1` probe times out (2 s timeout)
- BullMQ workers slow down (each job awaits DB)

**Detection:**
- `http_request_duration_seconds` p95/p99 spikes
- `/health` starts returning 503
- Postgres `pg_stat_activity` shows many idle-in-transaction connections

**Recovery:**
1. Identify and terminate long-running queries: `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle in transaction' AND query_start < NOW() - INTERVAL '1 minute'`
2. Scale connection pool: set `DATABASE_URL` with `?connection_limit=20&pool_timeout=20`
3. Add a read replica for heavy report queries

---

### Scenario 3 — WebSocket Reconnect Storm

**What happens when all clients disconnect simultaneously** (e.g. rolling restart, brief network outage):
- Clients use exponential back-off reconnect (Socket.io default: `reconnectionDelay: 1000, reconnectionDelayMax: 5000`)
- Server processes reconnects serially (JWT verification is async but fast ~5 ms)
- Redis adapter ensures room membership is re-established correctly after reconnect
- Memory spike: each reconnect briefly allocates a new socket object

**Mitigation:**
- Socket.io's built-in `randomizationFactor: 0.5` spreads reconnects over a window
- Redis adapter: pub/sub clients survive independently of main Redis client

**Load test simulation:**
```bash
k6 run -e ... load-tests/k6/scenarios/websocket-concurrent.js
```
Expected: 100 simultaneous reconnects complete in < 10 s.

---

### Scenario 4 — Failed Deployment (Migration Error)

**What happens:**
- `server.ts` calls `checkMigrations()` on startup
- If unapplied migrations exist → process exits with code 1 (deployment fails cleanly)
- Docker `restart: unless-stopped` does NOT restart (exit 1 is treated as permanent failure)
- Previous container version continues serving traffic

**Recovery:**
1. Run `npx prisma migrate deploy` against the production database
2. Redeploy the new container
3. If migration is destructive and fails: restore database backup, redeploy previous image

**Zero-downtime migration strategy:**
- Only additive migrations (add column/table) are safe for rolling deploys
- Destructive/renaming migrations require a maintenance window or shadow write pattern
- See `docs/DEPLOY.md` for the full migration runbook

---

### Scenario 5 — BullMQ Worker Crash

**What happens:**
- A worker process dies mid-job
- BullMQ job remains in `active` state until `lockDuration` expires (default: 30 s)
- Job is automatically retried (up to configured `attempts: 3`)
- Failed jobs after all retries move to the `failed` set (dead-letter equivalent)

**Recovery:**
```bash
# Inspect failed jobs via Bull Board (if installed) or programmatically
# Re-queue failed jobs:
# await queue.retryJobs({ count: 100 });
```

**Prevention:**
- Workers are started inside the main server process (`server.ts`) so they restart with the server
- For high-volume production use, run workers as a separate process via `WORKER_ONLY=true` env flag (future enhancement)

---

### Scenario 6 — Partial Redis Key Corruption

**What happens:**
- Corrupted cache entry is deserialized (`JSON.parse` throws)
- `reports.cache.ts` catches the parse error and returns `null` (cache miss)
- Report is regenerated fresh → new valid entry written to Redis

**Verification in logs:**
```
[cache:report] redis get error: Unexpected token < in JSON at position 0
```

---

## Operational Health Runbook

### Daily checks (automated via Prometheus/Grafana)

| Alert condition | Action |
|---|---|
| `redis_available == 0` for > 2 min | Check Redis container/service; review ioredis reconnect logs |
| `http_req_failed rate > 5%` for > 1 min | Check `/health`; review error logs; scale if DB pool exhausted |
| `ws_connections_active > 1000` | Consider horizontal scaling; review memory usage |
| `report_generation_duration_seconds p95 > 30s` | Check AI API quota; cache prewarm schedule |
| `background_jobs_total{outcome=failed} rate > 0` | Check BullMQ failed queue; review worker logs |
| Event loop lag p99 > 200 ms | Profile CPU-bound operations; review slow DB queries |

### Graceful restart (zero-downtime)

```bash
# Docker Compose rolling restart (one instance at a time)
docker compose up -d --no-deps backend

# For multi-instance: use a load balancer health check drain
# 1. Signal one instance to stop accepting: SIGTERM
# 2. Wait for in-flight requests (app.close() drains HTTP)
# 3. Start new instance — health check passes before traffic routes to it
```

### Emergency Redis flush (cache clear)

```bash
redis-cli -u $REDIS_URL FLUSHDB ASYNC
# Or targeted: redis-cli -u $REDIS_URL SCAN 0 MATCH "report:*" COUNT 1000
```
