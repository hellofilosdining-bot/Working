# Scalability Analysis — Restaurant OS

Realistic capacity estimates based on the current architecture, load test baselines, and industry benchmarks. All numbers assume a modest VPS (2 vCPU, 4 GB RAM) unless noted.

---

## Current Architecture Capacity

### API Layer (Fastify + Node.js)

| Metric | Single instance | Notes |
|---|---|---|
| Sustained throughput | ~120 req/s | Order creation (DB transaction bound) |
| Burst throughput | ~400 req/s | Read-only endpoints (inventory list, etc.) |
| Report generation | 2–5 concurrent | AI path limited by API quota; DB path limited by query cost |
| Report cache hit | >500 req/s | Redis/memory lookup, trivially fast |
| Process memory | ~150–300 MB | Depends on connection pool and report cache size |

### WebSocket Layer (Socket.io + Redis adapter)

| Metric | Value | Notes |
|---|---|---|
| Concurrent connections per instance | ~2,000 | Memory: ~100 KB per socket × 2000 ≈ 200 MB overhead |
| Room fan-out latency (Redis adapter) | < 5 ms | Redis pub/sub propagation |
| Reconnect storm recovery | ~10 s for 100 clients | JWT verification is the bottleneck |
| Message throughput | ~5,000 events/s | Lightweight notification events (no payload) |

### Database (PostgreSQL 16)

| Metric | Value | Notes |
|---|---|---|
| Order creation TPS | ~80–120 | Serializable isolation + inventory deduction |
| Read throughput | ~500–1000 req/s | With appropriate indexes |
| Report query duration | 200 ms – 3 s | Depends on date range and order volume |
| Connection pool | 10 (Prisma default) | Increase to 20 for multi-instance |
| Concurrent restaurants | 50–200 | Before query contention becomes measurable |

### Redis

| Metric | Value | Notes |
|---|---|---|
| Cache operations | >10,000/s | Trivially fast for prom-client + report cache |
| BullMQ job throughput | 500–1000 jobs/s | Per queue |
| Report prewarm job time | 1–15 s/restaurant | Same as on-demand generation |
| Memory per restaurant report | ~50–200 KB | Cached JSON, 15 min TTL |

---

## Concurrent Restaurant Capacity

Estimating how many restaurants the platform can serve concurrently:

### Light usage (1 active order/min per restaurant)
- CPU: 1 order/min × 100 restaurants = ~1.7 req/s → **comfortable on 1 instance**
- DB: ~2 transactions/min × 100 = ~3 TPS → well within Postgres capacity
- WebSocket: ~5 staff/restaurant × 100 = 500 connections → fine on 1 instance
- Redis prewarm: 100 jobs/day at 06:00 UTC → ~2-5 min to warm all
- **Estimate: 200–500 restaurants comfortably on a single instance**

### Peak usage (5 active orders/min per restaurant during lunch)
- CPU: 5 orders/min × 50 restaurants = ~4 req/s → well within limits
- DB: ~10 TPS × 50 = 500 TPS → **approaches limits, monitor query latency**
- WebSocket: 10 staff × 50 = 500 connections → fine
- **Estimate: 50–100 simultaneously busy restaurants per instance**

### Growth threshold (scale out required)
- >150 req/s sustained → add second API instance (Redis adapter already configured)
- >1,500 WebSocket connections → add second instance (or increase Node heap)
- >80 TPS → upgrade Postgres to `c5.xlarge` equivalent or add read replica
- >10 MB/s Redis bandwidth → upgrade Redis instance

---

## Bottleneck Analysis

### Primary bottleneck: Postgres serializable transactions
Order creation uses `SERIALIZABLE` isolation to prevent overselling inventory. This is correct but limits write throughput. At ~120 TPS, retry rate increases due to serialization failures (`withSerializableRetry`).

**Mitigation options:**
1. **Short-term:** Tune `withSerializableRetry` max retries; add index on `NetInventory(restaurantId, itemId)`
2. **Medium-term:** Move inventory deduction to `SELECT ... FOR UPDATE` (avoids serialization overhead while maintaining safety)
3. **Long-term (high scale):** Partition `Orders` and `NetInventory` by `restaurantId`

### Secondary bottleneck: Report generation CPU
For large datasets (30 days, 1000+ orders), report generation can take 2–10 s of CPU. This blocks the event loop on the generating instance.

**Mitigation options:**
1. **Short-term:** BullMQ workers with concurrency 2 isolate generation from request path ✓ (already implemented)
2. **Medium-term:** Offload heavy aggregation to Postgres (window functions)
3. **Long-term:** Materialize daily aggregates via a background job

### Third bottleneck: WebSocket memory per connection
At 2,000 connections × ~100 KB = 200 MB overhead. This competes with the Node.js heap.

**Mitigation:**
1. Increase Node heap: `NODE_OPTIONS=--max-old-space-size=2048`
2. Add second API instance with Redis adapter → connections split across both

---

## Scaling Recommendations

### Phase 1 (0–500 restaurants, ~50 concurrent peak)
- **Current setup is sufficient.** Single instance, Postgres on same host or managed DB.
- Monitor: DB TPS, event loop lag, WS connection count.
- Alert when: DB TPS > 60, WS > 1000, event loop p99 > 100 ms.

### Phase 2 (500–2000 restaurants, ~200 concurrent peak)
- Add **second API instance** behind a load balancer (nginx, Caddy, or AWS ALB).
- Redis adapter already configured — WS fan-out works immediately across instances.
- Upgrade Postgres to dedicated instance (e.g. RDS `db.t3.medium` or equivalent).
- Add **Postgres read replica** for report query traffic.
- Set `DATABASE_URL` connection limit to 20 per instance.

### Phase 3 (2000+ restaurants, SaaS scale)
- **Horizontal API scaling:** 4–8 instances behind ALB.
- **Postgres sharding:** Partition by `restaurantId` (hash sharding).
- **Report materialization:** Pre-aggregate daily stats via BullMQ scheduled jobs.
- **Dedicated WebSocket tier:** Separate service for Socket.io (stateful) from API (stateless).
- **CDN for static assets:** Next.js frontend served from CDN.
- **Redis Cluster:** Shard cache across 3 Redis nodes.

---

## Infrastructure Cost Estimates

### Minimum viable production (Phase 1)
| Component | Size | Est. cost/month |
|---|---|---|
| API server (VPS) | 2 vCPU, 4 GB RAM | $20–40 |
| Postgres (managed) | Shared, 20 GB | $15–25 |
| Redis (managed) | 256 MB | $10–15 |
| Total | | ~$45–80/month |

### Growth production (Phase 2)
| Component | Size | Est. cost/month |
|---|---|---|
| API servers × 2 | 2 vCPU, 4 GB each | $60–80 |
| Postgres | 2 vCPU, 8 GB, 100 GB SSD | $80–120 |
| Redis | 1 GB | $20–30 |
| Load balancer | — | $10–20 |
| Total | | ~$170–250/month |

---

## Upgrade Path Summary

```
Phase 1 (current)                     Phase 2                    Phase 3
─────────────────────────────         ────────────────────────   ────────────────────
Single API instance                → 2 API instances           → 4-8 instances
Postgres co-located/shared         → Dedicated managed DB      → Sharded Postgres
Redis single node                  → Managed Redis             → Redis Cluster
Socket.io on API instances         → Same (Redis adapter)      → Dedicated WS service
BullMQ on API instances            → Same                      → Dedicated worker fleet
node-cron on API instances         → Same (distributed lock)   → Dedicated scheduler
```
