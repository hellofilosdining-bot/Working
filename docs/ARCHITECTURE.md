# Architecture Overview

## System topology

```
┌─────────────────────────────────────────────────────────┐
│                    Browser clients                       │
│         (Next.js 15 — SSR + React Query + Socket.io)    │
└──────────────┬─────────────────────────┬────────────────┘
               │ REST /api/v1            │ ws://  (Socket.io)
               ▼                         ▼
┌──────────────────────────────────────────────────────────┐
│                   Fastify v5 API                          │
│   ┌─────────────┐  ┌───────────────┐  ┌───────────────┐ │
│   │  REST routes │  │ Socket.io     │  │ Cron jobs     │ │
│   │  (jwt+guard) │  │ (JWT auth)    │  │ (dist. locks) │ │
│   └──────┬──────┘  └───────┬───────┘  └───────┬───────┘ │
└──────────┼─────────────────┼───────────────────┼─────────┘
           │                 │                   │
     ┌─────┴──────┐    ┌─────┴──────┐    ┌──────┴──────┐
     │ PostgreSQL │    │   Redis    │    │  Supabase   │
     │ (Prisma v5)│    │ (ioredis)  │    │    Auth     │
     └────────────┘    └────────────┘    └─────────────┘
```

---

## Data flow: placing an order

1. **Client** — Sends `POST /api/v1/restaurants/:id/orders` with JWT in `Authorization` header.
2. **Fastify `authenticate` hook** — Calls `req.jwtVerify()`. Fastify-jwt validates the Supabase-issued ES256 JWT against the JWKS endpoint. Attaches `req.user.sub`.
3. **`waiterAndAbove` guard** — Queries `restaurant_users` to confirm the user has at minimum `waiter` role in this restaurant.
4. **`ordersService.create()`** — Runs inside a **SERIALIZABLE** Prisma transaction:
   - Checks idempotency key (atomic with the write).
   - Fetches recipes for each menu item.
   - Executes `SELECT FOR UPDATE` on each `net_inventory` row, locked in **sorted order** by `itemId` to prevent deadlocks.
   - Validates stock is sufficient. Throws 409 if not.
   - Deducts stock, writes `OrderInventoryUsage` snapshot, writes `Order` + `OrderItem` rows, writes `FinancialLedger` entry.
5. **Serialization retry** — If Postgres raises SQLSTATE 40001 (serialization failure), `withSerializableRetry` re-runs the transaction up to 3 times with exponential backoff.
6. **Socket emit** — `emitToRestaurant(restaurantId, 'orders-updated')` — Socket.io broadcasts to all clients in the restaurant room.
7. **Redis adapter** — The event is published to Redis pub/sub and relayed to every backend instance so all connected clients receive it.
8. **React Query invalidation** — Clients receive the `orders-updated` event and call `queryClient.invalidateQueries(['orders', restaurantId])`, triggering a background refetch.

---

## Inventory consistency model

The system uses a **two-layer inventory** architecture:

```
Raw batches (InventoryBatch)
    │  process() — cook/prep conversion
    ▼
Net inventory (NetInventory)    ◄── ORDER DEDUCTION target
    │  order deduction (SERIALIZABLE)
    ▼
OrderInventoryUsage (immutable snapshot per order)
    │  cancellation restore
    └── reads snapshot only — never re-runs recipes
```

**Why this matters**: Cancelling an order always restores exactly what was deducted, regardless of recipe changes made after the order was placed. The snapshot is immutable.

---

## Realtime architecture

```
Client A ──connect──► Backend Instance 1 ──► Redis pub/sub
Client B ──connect──► Backend Instance 2 ──► Redis pub/sub
Client C ──connect──► Backend Instance 1

emitToRestaurant('rest-123', 'orders-updated')
    Backend 1 publishes to Redis channel 'rest-123'
    Redis delivers to all subscribers (all backend instances)
    Each instance emits to its locally-connected sockets in room 'rest-123'
    All clients (A, B, C) receive the event
```

Without Redis, Socket.io falls back to the in-memory adapter. This works correctly for single-instance deployments but clients connected to different instances will not see each other's events.

---

## Multi-tenancy isolation

Every database query is scoped to `restaurantId`. There is no cross-tenant data leakage by design:

- All routes include `/:restaurantId/` in the URL.
- The `tenantGuard` middleware verifies `restaurant_users.restaurantId = :restaurantId AND userId = req.user.sub AND isActive = true` before any controller runs.
- Socket room names are restaurant IDs. The server verifies `RestaurantUser` membership before allowing a client to join a room.

---

## Distributed cron safety

Cron jobs run in every backend instance but only one should execute per schedule window. This is enforced with Redis SET NX distributed locks:

```
Instance A: SET dlock:cron:salary-alerts <token> PX 300000 NX  → OK (acquired)
Instance B: SET dlock:cron:salary-alerts <token> PX 300000 NX  → nil (skipped)
```

Lock release is atomic via a Lua script (compare-and-delete) — prevents a slow instance from deleting a lock owned by a faster one that already re-acquired it after TTL expiry.

---

## Graceful degradation matrix

| Component down | Effect |
|---|---|
| Redis unreachable | Cache disabled (reports always freshly generated); distributed locks skip (single-instance safe); Socket.io uses local adapter (no cross-instance fanout) |
| SMTP unreachable | Email notifications silently skipped; salary cron logs warning and continues |
| AI API unreachable | Report generated without narrative; no error surface to user |
| Supabase Auth unreachable | `jwtVerify()` fails (cached JWKS may still work briefly); new logins will fail |
