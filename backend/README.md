# Restaurant POS — Backend API

Multi-tenant restaurant Point-of-Sale backend with a full inventory engine. Built with Node.js, Fastify, PostgreSQL (Supabase), and Prisma.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20+ |
| Framework | Fastify 5 |
| ORM | Prisma 5 |
| Database | PostgreSQL via Supabase |
| Auth | Supabase Auth — JWKS / ES256 |
| Validation | Zod |
| Language | TypeScript 5 |

---

## Project Structure

```
src/
├── restaurants/
│   ├── restaurants.routes.ts
│   ├── restaurants.controller.ts
│   ├── restaurants.service.ts
│   └── restaurants.schema.ts
├── users/
│   ├── users.routes.ts
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── users.schema.ts
├── menu/
│   ├── menu.routes.ts
│   ├── menu.controller.ts
│   ├── menu.service.ts
│   └── menu.schema.ts
├── orders/
│   ├── orders.routes.ts
│   ├── orders.controller.ts
│   ├── orders.service.ts
│   └── orders.schema.ts
├── inventory/
│   ├── inventory.routes.ts
│   ├── inventory.controller.ts
│   ├── inventory.service.ts
│   └── inventory.schema.ts
├── common/
│   ├── errors/AppError.ts            # Typed error class + factory helpers
│   ├── middleware/
│   │   ├── authenticate.ts           # JWT verification hook (JWKS)
│   │   ├── tenantGuard.ts            # Restaurant-level access + role check
│   │   └── errorHandler.ts           # Global Fastify error handler
│   └── utils/
│       ├── prisma.ts                 # Singleton Prisma client
│       └── decimal.ts                # Safe Decimal ↔ number helpers
├── types/fastify.d.ts                # Fastify + @fastify/jwt type augmentations
├── app.ts                            # Fastify instance + plugin/route registration
├── server.ts                         # Entry point, listen + graceful shutdown
└── config.ts                         # Validated env vars (Zod)
prisma/
└── schema.prisma
```

---

## Local Setup

### 1. Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project (free tier works)

### 2. Install

```bash
npm install
```

### 3. Environment variables

```bash
cp .env.example .env
```

Fill in `.env`:

```env
# Supabase dashboard → Settings → Database → Connection string (URI mode)
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres"

# Supabase dashboard → Settings → API → Project URL
SUPABASE_URL="https://[PROJECT_REF].supabase.co"

PORT=3000
NODE_ENV=development
```

> **Auth note:** The server verifies JWTs using Supabase's JWKS endpoint (`{SUPABASE_URL}/auth/v1/.well-known/jwks.json`). No raw JWT secret is needed.

### 4. Push schema to database

```bash
npm run db:generate   # generate Prisma client
npm run db:push       # push schema to Supabase (no migration files)
```

For production use named migrations instead:

```bash
npm run db:migrate
```

### 5. Run

```bash
npm run dev     # development — tsx watch, restarts on save
npm run build   # compile TypeScript → dist/
npm start       # run compiled output
```

---

## API Reference

All routes are prefixed with `/api/v1`. Every request (except `GET /health`) requires:

```
Authorization: Bearer <supabase_jwt>
```

Tenant-scoped routes additionally require the caller to be a member of the target restaurant.

### Health

```
GET /health
```

### Restaurants

```
GET    /api/v1/restaurants                    List restaurants for the calling user
POST   /api/v1/restaurants                    Create restaurant (caller becomes owner)
GET    /api/v1/restaurants/:restaurantId      Get restaurant details
```

### Users

```
GET    /api/v1/users/me                                             Sync user profile from JWT claims
GET    /api/v1/restaurants/:restaurantId/users                      List members
POST   /api/v1/restaurants/:restaurantId/users                      Add user (owner / manager)
PATCH  /api/v1/restaurants/:restaurantId/users/:userId/role         Update role (owner / manager)
DELETE /api/v1/restaurants/:restaurantId/users/:userId              Remove user (owner / manager)
```

### Menu

```
GET    /api/v1/restaurants/:restaurantId/menu                       List menu items
GET    /api/v1/restaurants/:restaurantId/menu/:menuItemId           Get item
POST   /api/v1/restaurants/:restaurantId/menu                       Create item (manager+)
PATCH  /api/v1/restaurants/:restaurantId/menu/:menuItemId           Update item (manager+)
DELETE /api/v1/restaurants/:restaurantId/menu/:menuItemId           Soft-delete item (manager+)
```

Query: `?available=true` filters to available items only.

### Orders

```
GET    /api/v1/restaurants/:restaurantId/orders                          List orders
GET    /api/v1/restaurants/:restaurantId/orders/:orderId                 Get order
POST   /api/v1/restaurants/:restaurantId/orders                          Create order (waiter+)
PATCH  /api/v1/restaurants/:restaurantId/orders/:orderId/status          Update status (all staff)
PATCH  /api/v1/restaurants/:restaurantId/orders/:orderId/payment         Update payment (manager+)
```

List query params: `status`, `paymentStatus`, `limit` (default 50), `offset` (default 0).

### Inventory — Items

```
GET    /api/v1/restaurants/:restaurantId/inventory/items            List catalogue items (all staff)
POST   /api/v1/restaurants/:restaurantId/inventory/items            Create item (manager+)
```

`POST` body:
```json
{ "name": "Tomatoes", "unit": "kg" }
```

Units: `kg` `gm` `litre` `ml` `pcs`

### Inventory — Purchase (Gross Stock)

```
POST   /api/v1/restaurants/:restaurantId/inventory/purchase         Record purchase (manager+)
```

Body:
```json
{
  "itemId": "<uuid>",
  "quantity": 20,
  "purchasePricePerUnit": 45.00,
  "supplierName": "Fresh Farms",
  "purchaseDate": "2026-04-21T00:00:00.000Z"
}
```

Creates an `inventory_batch` row. Does **not** affect net (usable) inventory — gross stock must be explicitly processed first.

### Inventory — Processing (Gross → Net)

```
POST   /api/v1/restaurants/:restaurantId/inventory/process          Process stock (manager / kitchen)
```

Body:
```json
{
  "itemId": "<uuid>",
  "inputQuantity": 10,
  "outputQuantity": 8.5
}
```

The server calculates:
- `wastage_quantity = inputQuantity - outputQuantity`
- `yield_percentage = (outputQuantity / inputQuantity) × 100`

Adds `outputQuantity` to net inventory. Writes `processing_log`, `wastage_log`, and `audit_log` atomically inside a serializable transaction. Rejects if `inputQuantity` exceeds unprocessed gross stock.

### Inventory — Net Stock

```
GET    /api/v1/restaurants/:restaurantId/inventory/net              Current usable stock (all staff)
```

### Inventory — Adjustment

```
POST   /api/v1/restaurants/:restaurantId/inventory/adjust           Manual correction (manager+)
```

Body:
```json
{
  "itemId": "<uuid>",
  "adjustmentQuantity": -2.5,
  "reason": "spoilage"
}
```

`adjustmentQuantity` is signed — positive adds stock, negative removes it. The server rejects any delta that would push net stock below zero. Negative adjustments also write a `wastage_log` entry.

Reasons: `manual_correction` `spoilage` `stock_check`

### Inventory — Logs

```
GET    /api/v1/restaurants/:restaurantId/inventory/logs             Processing + adjustment logs (manager+)
```

Query params: `type` (`all` | `processing` | `adjustments`), `itemId`, `limit`, `offset`.

---

## Role Matrix

### Phase 1 — POS

| Action | owner | manager | waiter | kitchen |
|---|:---:|:---:|:---:|:---:|
| Create restaurant | ✓ | | | |
| Add / remove users | ✓ | ✓ | | |
| Manage menu | ✓ | ✓ | | |
| Create orders | ✓ | ✓ | ✓ | |
| Update order status | ✓ | ✓ | ✓ | ✓ |
| Update payment status | ✓ | ✓ | | |
| View everything | ✓ | ✓ | ✓ | ✓ |

### Phase 2 — Inventory

| Action | owner | manager | waiter | kitchen |
|---|:---:|:---:|:---:|:---:|
| Create inventory items | ✓ | ✓ | | |
| Record purchase | ✓ | ✓ | | |
| Process gross → net | ✓ | ✓ | | ✓ |
| View net inventory | ✓ | ✓ | ✓ | ✓ |
| Manual adjustment | ✓ | ✓ | | |
| View logs | ✓ | ✓ | | |

---

## Database Schema

### Phase 1 models

| Table | Purpose |
|---|---|
| `restaurants` | Restaurant master record |
| `restaurant_users` | User ↔ restaurant membership with role |
| `users` | Mirrors Supabase Auth user (upserted on login) |
| `menu_items` | Menu catalogue per restaurant |
| `orders` | Order header with totals |
| `order_items` | Price-snapshot line items per order |

### Phase 2 models

| Table | Purpose |
|---|---|
| `inventory_items` | Ingredient/item catalogue |
| `inventory_batches` | Immutable gross purchase records |
| `net_inventory` | Single usable-stock row per item (upserted) |
| `processing_logs` | Gross → net conversion records |
| `wastage_logs` | Every unit of waste from processing or adjustment |
| `inventory_adjustments` | Signed manual corrections |
| `audit_logs` | Append-only financial audit trail |

---

## Key Design Decisions

**Financial safety** — All monetary values and quantities use `Decimal` (`@db.Decimal`), never `Float`. All arithmetic goes through the `Decimal` library to avoid IEEE 754 rounding errors.

**Price snapshots** — `order_items` stores `name` and `unit_price` at the moment of order creation. Editing a menu item later never corrupts historical order data.

**Inventory immutability** — `inventory_batches` are never modified after creation. Gross stock is tracked as an append-only ledger; available gross is derived by summing batches minus already-processed input quantities.

**Concurrency safety** — Processing and adjustment operations run inside `Serializable` transactions and issue a `SELECT ... FOR UPDATE` on the `net_inventory` row before reading or writing it. This prevents two concurrent requests from both approving themselves against the same stock level.

**Soft deletes** — Menu items are marked `isAvailable: false` rather than deleted, preserving FK integrity with historical orders.

**Tenant isolation** — Every database query that touches tenant data filters by `restaurantId`. The `tenantGuard` middleware verifies restaurant membership and role before any controller logic runs.

**Audit trail** — Every financial operation (PURCHASE, PROCESS, ADJUSTMENT, NET_DEDUCTION) writes an immutable `audit_log` row with a JSON `metadata` snapshot inside the same transaction. The log is never updated or soft-deleted.
