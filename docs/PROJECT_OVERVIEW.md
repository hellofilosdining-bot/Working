# Restaurant OS - Product and Project Overview

> **Source snapshot:** 2026-12-15. This document describes what is implemented in
> this repository, not a future-state design. Verify the source and database
> before using it as a production runbook.

## 1. Product summary

Restaurant OS is a multi-restaurant point-of-sale and restaurant-operations
application. It provides table service, order entry, kitchen workflows,
ingredient recipes, stock tracking, billing, staff and salary records,
reconciliation, notifications, audit history, and reports through a shared API.

The browser app is the broadest management interface. Separate Expo apps target
waiter handhelds and kitchen/manager tablets. All clients use the same Fastify
API and PostgreSQL data; the mobile and tablet apps are not independent offline
systems.

### Product status at a glance

| Area | Current implementation |
|---|---|
| Tenancy | A user can belong to multiple restaurants; a role is assigned per restaurant. |
| Authentication | Supabase Auth sessions; the API verifies Supabase JWTs. |
| Primary data store | PostgreSQL, accessed by the backend through Prisma. |
| Browser | Next.js web application, normally served on port 3001 in development. |
| API | Fastify REST API, normally served on port 3000 in development. |
| Realtime | Socket.IO events; Redis adapter is optional for multi-instance fan-out. |
| Background work | Node cron is started by the API; BullMQ queue/worker code exists but is not initialized by the current server entry point. |
| Offline support | Not a robust offline POS. Some already-loaded browser data can remain in memory; mobile preserves a draft cart for crash recovery. |
| Payments | Order payment status and reconciliation are recorded; no payment-gateway integration is present in the current app. |

## 2. Applications and user-facing capabilities

### Web application (`web/`)

Next.js 15 / React 19 dashboard. It includes:

- **Authentication and onboarding:** signup/login, staff login flow, restaurant
  setup, restaurant switching, and account/session management.
- **Dashboard:** operational summary for owner and manager roles.
- **POS:** choose a table, browse menu categories, stage cart items, submit an
  order, and add later batches to an existing order.
- **Orders / KDS:** list and inspect orders, work with batches, advance order
  status, and perform permitted cancellations.
- **Billing:** view tables/orders eligible for billing, generate a bill, apply a
  percentage discount, and record payment status.
- **Menu:** menu-item CRUD, availability, food tags, categories, and recipe
  editing.
- **Tables:** table setup, capacity, active state, and the restaurant's special
  owner table.
- **Inventory:** inventory catalogue, purchase entry, processing, usable stock,
  adjustments, logs, wastage analytics, and validation views.
- **Closing:** physical stock counts, inventory variance history, expected
  revenue, and cash reconciliation.
- **Staff and salary:** staff records, monthly salary records, adjustments,
  payment status, and salary-related notifications.
- **Team/users:** restaurant membership and role management.
- **Notifications:** user notifications, unread count, and read state.
- **Audit Logs:** Activity and Financial Ledger views. Activity includes time,
  action, entity, a metadata-derived summary, and the acting team member's
  restaurant membership email when it can be resolved.
- **BI Reports:** date-range analysis, risks/anomalies, forecasts, and
  recommendations.
- **Settings:** owner-managed restaurant details, tax/currency and receipt
  information.

Main route implementations are under `web/src/app/(app)/`; the shared
navigation and permission map are in `web/src/components/layout/Sidebar.tsx`
and `web/src/lib/permissions.ts`.

### Handheld mobile application (`mobile/`)

Expo 52 / React Native 0.76 app with:

- Table overview and table selection.
- Waiter POS and staged order cart.
- Kitchen display (KDS).
- Account and restaurant selection.
- Socket-based order/inventory/table refresh.
- AsyncStorage persistence for the active table and a draft cart. Cart records
  expire after two hours and retain the order idempotency key for recovery.

This persistence is for crash recovery. It does not submit or queue a transaction
while offline.

### Tablet application (`tab/`)

Expo 52 / React Native app oriented toward landscape use:

- KDS board.
- Manager dashboard.
- Billing view.
- Account and restaurant selection.

The tablet app's local storage persists the selected restaurant, not an offline
order queue.

### Backend API (`backend/`)

Fastify 5 / TypeScript service, with route groups for:

`restaurants`, `users`, `menu`, `orders`, `inventory`, `recipes`, `closing`,
`tables`, `staff`/`salary`, `notifications`, `audit-logs`, `reports`, and
`dashboard`. Application endpoints use the `/api/v1` prefix. `/health` and
`/metrics` are also exposed.

## 3. Who can do what

Roles live on `RestaurantUser`, so the same signed-in user may have different
permissions at different restaurants. The API's `authenticate` and
`tenantGuard` middleware are the actual access boundary; hiding a page or
button in the client is not a substitute for an API guard.

### Effective capability summary

| Capability | Owner | Manager | Waiter | Kitchen |
|---|---:|---:|---:|---:|
| View restaurant menu and recipes | Yes | Yes | Yes | Yes |
| Create orders / add or change order items | Yes | Yes | Yes | No |
| View orders | Yes | Yes | Yes | Yes |
| Advance order/batch preparation status | Yes | Yes | UI does not offer it; see authorization note below | Limited to preparation statuses |
| Cancel an order or batch | Yes | Yes | No | Yes |
| Generate bills / change payment status | Yes | Yes | No | No |
| Manage menu items | Yes | Yes | No | No |
| Manage menu categories | Yes | No | No | No |
| Read and write inventory | Yes | Yes | No in UI; limited read routes are available in API | Yes |
| Submit physical inventory closing | Yes | Yes | No | Yes, inventory count only |
| View closing sessions / expected revenue | Yes | Yes | No | No |
| Manage tables | Yes | Yes | No | No |
| View team membership | Yes | Yes | No | No |
| Add/remove users or change restaurant roles | Yes | No | No | No |
| View staff and salary records | Yes | Yes | No | No |
| Create/edit/deactivate staff or adjust salary | Yes | No | No | No |
| Generate salary records | Yes | No | No | No |
| Mark salary as paid | Yes | Yes | No | No |
| View dashboard, reports, audit activity, and ledger | Yes | Yes | No | No |
| Edit restaurant settings | Yes | No | No | No |

This table summarizes intended day-to-day access from the route guards and
client permissions. Important implementation details:

- Kitchen closing requests are inventory-only. The API rejects cash fields from
  kitchen users; owner/manager cash reconciliation requires `actualCash`.
- The generic order-status endpoint currently admits all four membership roles.
  The controller applies an explicit status allow-list for kitchen, but does
  not apply a waiter-specific allow-list there. The web permission map hides
  status changes from waiters. Confirm and align this server-side behavior
  before relying on the UI as an authorization control.
- The inventory item-list and net-stock read routes use any active member
  guard, although the web UI hides inventory from waiters. Inventory mutation
  and log routes are guarded to owner, manager, and kitchen.
- The dashboard endpoint uses any active member guard, and the web navigation
  displays it only to owner and manager.
- The team-list endpoint uses any active member guard, while the web UI
  displays Team only to owner and manager.

The canonical backend rules are in each `backend/src/*/*.routes.ts` module and
`backend/src/common/middleware/tenantGuard.ts`. The web's role-to-feature map is
in `web/src/lib/permissions.ts`.

## 4. Architecture

### Runtime topology

```mermaid
flowchart LR
  W[Web - Next.js] -->|REST with Supabase bearer JWT| API[Fastify API]
  M[Mobile - Expo] -->|REST with Supabase bearer JWT| API
  T[Tablet - Expo] -->|REST with Supabase bearer JWT| API
  W <-->|Socket.IO| API
  M <-->|Socket.IO| API
  T <-->|Socket.IO| API
  W --> AUTH[Supabase Auth]
  M --> AUTH
  T --> AUTH
  API -->|JWT signing keys via JWKS| AUTH
  API -->|Prisma queries and transactions| DB[(PostgreSQL)]
  API -. optional .-> R[(Redis)]
  R -. Socket.IO adapter / report cache / distributed locks .-> API
  API -. optional email .-> SMTP[SMTP provider]
  API -. optional report narrative .-> AI[Anthropic or Gemini]
```

### Request and data flow

1. A client signs in through Supabase Auth and obtains an access token.
2. The client calls the API with the bearer token and a restaurant ID where the
   operation is tenant-scoped.
3. Fastify verifies the JWT against Supabase's JWKS endpoint. A tenant guard
   checks that the user has an active `RestaurantUser` membership and, when
   requested by a route, an allowed role.
4. A controller validates input with Zod and delegates business work to a
   domain service.
5. Services query PostgreSQL through Prisma. Sensitive multi-row changes use
   database transactions; selected operations use serializable isolation and
   row locks.
6. Successful changes emit Socket.IO events. Clients invalidate their React
   Query cache and refetch current server state.
7. When Redis is configured, Socket.IO events can fan out across API instances,
   and report caching/distributed locks can be shared. Without Redis, the API
   falls back to local Socket.IO fan-out and in-process cache/lock behavior; that
   is a single-instance mode, not a substitute for distributed coordination.

### Tenant boundary

`restaurantId` is carried through restaurant-specific API paths and business
records. The API verifies active membership before scoped handlers run.
Restaurant rooms are also checked against active membership before a socket can
join. Database access is performed by the backend; the frontend Supabase SDK is
used for authentication/session handling, not as the main application data
layer.

## 5. Main business workflows and invariants

### Order and kitchen workflow

1. A waiter, manager, or owner creates an order from available menu items and
   optionally attaches it to a table.
2. The server snapshots menu names/prices into `OrderItem`, calculates subtotal,
   configured restaurant tax, and total, then creates the first `OrderBatch`.
3. Recipes are resolved to ingredient requirements. The service locks required
   usable-stock rows, checks sufficient stock, deducts inventory, records an
   `OrderInventoryUsage` snapshot, and writes audit/ledger data in the order
   transaction.
4. The kitchen works on order batches; clients receive realtime update events.
   Later items on a table can form a later batch.
5. If an order is cancelled, restoration uses the usage snapshot from the
   original deduction. It does not recalculate against today's recipe.

Order creation accepts an optional idempotency key and the POS clients supply
one for create-order requests. The database enforces uniqueness for supplied
keys, and the service replays an existing order on a duplicate key. Do not
assume every other mutation has the same idempotency protection.

### Billing and payment records

- Bills use the order's stored line items and totals, with the restaurant's
  configured tax rate/inclusive setting.
- The bill flow supports percentage discounts. Orders and tables carry
  owner-table flags; the owner-table bill behavior is implemented in the order
  service.
- Payment state is an application record (`unpaid`, `paid`, or `refunded`).
  There is no current card processor, payment terminal integration, or external
  payment webhook in this repository.
- Expected revenue for closing is derived from paid orders' `paidAt` timestamps,
  rather than their later `updatedAt`.

### Recipe and inventory workflow

Inventory is split into **raw purchase batches** and **usable/net stock**:

```text
Purchase -> InventoryBatch (raw quantity and cost)
         -> optional processing -> ProcessingLog + NetInventory
Recipe + order -> stock deduction -> OrderInventoryUsage snapshot
Count/adjustment/wastage -> inventory and audit records
```

- `requiresProcessing` distinguishes items that require preparation from items
  that can enter usable stock directly.
- Processing records input, output, processing loss, yield, and optional source
  batch. Usable stock is represented in `NetInventory`.
- Recipes map a menu item to one or more inventory items and quantities
  required per menu unit.
- Orders deduct usable stock according to recipe quantities. Cancellation
  restores the saved usage snapshot.
- Purchases, processing, adjustments, wastage, and closing reconciliation
  create corresponding history/audit records. Idempotency keys are supported
  for selected inventory mutation flows.

Recipe/ingredient facts are data-driven: the authoritative mapping is the
restaurant's `Recipe` rows joined to `InventoryItem`, not a menu label or this
overview. Recipe seed/update scripts live in `backend/prisma/`. The
`docs/menu-ingredients.md` file is a separate ingredient reference and should
be refreshed if the live recipe data changes. That reference currently lists
89 menu items with recipes, but it is a snapshot rather than a live view.

A previous read-only lookup of live recipe rows found condensed milk in
Affogatto, Waffle, and Banana Cake with Chai Ice Cream; the ingredient stored as
`Mozzarela` in Iranian Pizza - Non Veg and Iranian Pizza - Veg; and ketchup in
Wing Dynasty. No literal Milk Maid/Milkmaid or Cinnamon Stick ingredient was
found in that lookup. Cinnamon syrup was present in Cappuccino - Cinnamon and
Cappuccino - Cinnamon - Cold. Re-query the tenant database before treating this
list as current menu truth.

### End-of-day closing

- Owner/manager closing includes cash reconciliation; kitchen can submit
  inventory counts without cash amounts.
- Expected stock comes from current `NetInventory`. The submitted physical
  count becomes the new usable stock balance.
- Each item receives a `DailyClosing` snapshot with expected, actual, variance,
  percentage, note, and actor. Negative variances create wastage records.
- Cash reconciliation compares expected revenue with actual cash plus online
  payments. Non-zero cash variance is also written to the financial ledger.
- Audit entries for one operation share an `operationId`.
- Cash reconciliation checks for up to five `ClosingSession` records per
  restaurant per day. The database no longer relies on the former
  one-closing-per-day unique index. Inventory-only (kitchen) submissions do not
  create a `ClosingSession`; the current service counts `DailyClosing` rows for
  that path, so its effective limit is row-based rather than session-based.
  Confirm that behavior before changing or documenting the intended kitchen
  close frequency.

## 6. PostgreSQL and Prisma data model

The schema source of truth is
[`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma). Prisma maps
camel-case model fields to PostgreSQL snake-case table/column names. The schema
currently contains 25 models and enums for roles, order/payment/batch states,
inventory units, audit, ledger, staff, salary, and notifications.

### Core relationship diagram

```mermaid
erDiagram
  Restaurant ||--o{ RestaurantUser : has
  User ||--o{ RestaurantUser : joins
  Restaurant ||--o{ MenuCategory : defines
  Restaurant ||--o{ MenuItem : offers
  MenuCategory ||--o{ MenuItem : groups
  MenuItem ||--o{ Recipe : requires
  InventoryItem ||--o{ Recipe : ingredient
  Restaurant ||--o{ Table : configures
  Restaurant ||--o{ Order : receives
  Order ||--o{ OrderItem : contains
  Order ||--o{ OrderBatch : split_into
  OrderBatch ||--o{ OrderItem : groups
  Order ||--o{ OrderInventoryUsage : snapshots
  InventoryItem ||--o{ OrderInventoryUsage : consumed
  InventoryItem ||--o{ InventoryBatch : purchased_as
  InventoryItem ||--o{ NetInventory : stock_balance
  InventoryItem ||--o{ ProcessingLog : processed
  InventoryItem ||--o{ WastageLog : wasted
  InventoryItem ||--o{ InventoryAdjustment : adjusted
  InventoryItem ||--o{ DailyClosing : counted
  ClosingSession ||--o{ DailyClosing : contains
  Restaurant ||--o{ ClosingSession : reconciles
  Restaurant ||--o{ AuditLog : records
  Restaurant ||--o{ FinancialLedger : records
  Restaurant ||--o{ Staff : employs
  Staff ||--o{ SalaryRecord : receives
  User ||--o{ Notification : receives
```

`Order.tableNumber` is stored as a value rather than a foreign key to `Table`.
Audit and ledger records use string `entityId`/`referenceId` values so they can
refer to different entity types. `RestaurantConfig` is a tenant-scoped key/value
model.

### Model inventory

| Model | Responsibility and notable relationships |
|---|---|
| `Restaurant` | Tenant root; business identity, GST number, currency, tax rate/inclusion, active state. |
| `User` | Supabase Auth UUID and email/name profile; memberships and notifications. |
| `RestaurantUser` | User-to-restaurant membership, role, active state; unique per user and restaurant. |
| `MenuCategory` | Tenant category and sort order; unique name per restaurant. |
| `MenuItem` | Menu label, price, category, food tag, availability/deletion; order items and recipes. |
| `Table` | Restaurant table name, capacity, active flag, owner-table marker. |
| `Order` | Restaurant/table, order and payment states, totals/tax/discount, creator, timestamps, optional unique idempotency key. |
| `OrderBatch` | Sequence and kitchen status within an order. |
| `OrderItem` | Menu-item snapshot, price, quantity, subtotal, optional batch. |
| `OrderInventoryUsage` | Ingredient quantity/name/unit snapshot used for an order; supports exact cancellation restore. |
| `RestaurantConfig` | Restaurant-scoped key/value settings. |
| `InventoryItem` | Tenant ingredient/stock item, unit, processing requirement, active state. |
| `InventoryBatch` | Raw purchase batch, purchased/remaining quantity, optional unit cost, total cost, supplier/date, optional idempotency key. |
| `NetInventory` | Current usable quantity, unique per restaurant and inventory item. |
| `ProcessingLog` | Raw input, usable output, waste/yield, processor, optional source batch and idempotency key. |
| `WastageLog` | Wasted quantity, reason, optional reference, item and date. |
| `InventoryAdjustment` | Manual stock adjustment, reason, actor, optional idempotency key. |
| `Recipe` | Quantity of an inventory item required per menu item; unique per restaurant/menu/inventory item. |
| `DailyClosing` | Per-item expected/actual/variance snapshot, optional closing session, adjustment state. |
| `ClosingSession` | Cash/revenue reconciliation and actor for a closing date. |
| `AuditLog` | Append-style activity record: action, entity, actor, operation ID, JSON metadata. |
| `FinancialLedger` | Append-style financial entry with type, direction, amount, reference and metadata. |
| `Staff` | Employee identity, staff role, join date, base salary, due day, active/deleted state. |
| `SalaryRecord` | Monthly salary snapshot, JSON adjustments, due/payment state, actor and operation ID. |
| `Notification` | User-targeted notification with restaurant, type, message, read state and timestamp. |

### Enum families

- `UserRole`: `owner`, `manager`, `waiter`, `kitchen`.
- `OrderStatus`: `pending`, `confirmed`, `preparing`, `ready`, `delivered`,
  `cancelled`.
- `PaymentStatus`: `unpaid`, `paid`, `refunded`.
- `OrderBatchStatus`: `placed`, `confirmed`, `preparing`, `ready`, `delivered`,
  `cancelled`.
- `FoodTag`: `veg`, `nonveg`, `vegan`.
- `InventoryUnit`: `kg`, `gm`, `litre`, `ml`, `pcs`, `can`, `pkt`.
- `WastageReason`: `processing_loss`, `spoilage`, `manual`.
- `AdjustmentReason`: `manual_correction`, `spoilage`, `stock_check`.
- `AuditActionType`: purchase/process/adjustment/net deduction, order lifecycle,
  closing/reconciliation, inventory and report actions.
- `LedgerDirection`: `IN`, `OUT`, `NEUTRAL`.
- `LedgerType`: order revenue, inventory purchase, salary payment, refund,
  closing adjustments, manual expense, bonus, penalty.
- `StaffRole`: kitchen, management, customer service, security, cleaning.
- `SalaryStatus`: `pending`, `paid`.
- `NotificationType`: salary due/overdue/paid, new order, order confirmed,
  dish ready.

For exact enum spellings, indexes, numeric precision, referential actions, and
column mappings, read `schema.prisma`; this summary is not a replacement for
the schema. The separate `backend/src/common/enums.ts` contains a legacy/local
enum definition and is not as complete as the Prisma schema (for example,
Prisma's `InventoryUnit` also includes `can` and `pkt`). Keep any consumer of
that helper aligned if it remains in use.

## 7. Prisma query and closing incident history

This section records the recent database behavior because it affects future
work on inventory and financial reconciliation.

### Interactive transaction timeout (`P2028`)

The reported closing request reconciled roughly 132 inventory items inside one
serializable Prisma interactive transaction. The original implementation
locked and updated rows and inserted related records one item at a time. The
accumulated round trips kept the transaction open long enough for Prisma to
report `P2028` (interactive transaction timeout).

The current closing service reduces round trips:

1. Sorts item IDs to keep lock ordering consistent.
2. Locks the matching `net_inventory` rows in one parameterized SQL query:

   ```sql
   SELECT id
   FROM net_inventory
   WHERE restaurant_id = $1 AND item_id IN (...)
   ORDER BY item_id
   FOR UPDATE;
   ```

3. Reads balances in one Prisma `findMany`.
4. Persists daily snapshots with one `createMany`.
5. Reconciles usable inventory with one parameterized
   `INSERT ... ON CONFLICT ... DO UPDATE` statement.
6. Writes wastage and per-item audit rows with `createMany` where rows exist.
7. Keeps the operation inside a serializable transaction with a 10-second
   connection-acquisition wait and a 30-second transaction timeout.

`withSerializableRetry` retries PostgreSQL serialization failures (SQLSTATE
`40001`) up to three attempts, with short backoff. It does not retry business
validation failures. These bulk operations are in
`backend/src/closing/closing.service.ts`; the shared retry helper is
`backend/src/common/utils/withSerializableRetry.ts`.

### Numeric overflow (`22003`)

Closing percentages are calculated from physical-count variance divided by
expected stock/revenue. Very small expected values can produce percentages
above the previous `DECIMAL(7,4)` maximum of `999.9999`, resulting in PostgreSQL
numeric overflow (`22003`). Both `daily_closings.variance_percent` and
`closing_sessions.cash_variance_percent` now use `DECIMAL(12,4)`. The schema
change and SQL migration are in `schema.prisma` and
`backend/prisma/migrations/20261215000000_widen_closing_percent_columns/`.

Before deploying any new schema, confirm the migration is applied in the target
database. Production startup checks `_prisma_migrations` and reports unapplied
or failed migrations; deployment should run Prisma's migration deploy step
before starting the API. The migration was applied to the configured Supabase
database during the earlier closing fix; confirm the target environment's
migration history before a later release.

### Interpreting the unread-notification query and port errors

The logged Prisma unread-count query is an ordinary count scoped by user,
read-state, and restaurant. The corresponding API request returned HTTP 200;
that query was not the failure in the later startup log. `EADDRINUSE` on port
3000 or 3001 means another process already owns that port. Root `npm run dev`
uses `concurrently --kill-others-on-fail`, so one server's exit can stop its
sibling. Check for an existing API/web process before starting a second dev
stack.

## 8. Realtime, jobs, reports, and observability

- **Socket.IO:** authenticated with the same Supabase JWT; restaurant room
  membership is checked in the database before joining. Clients react to
  lightweight events such as order, inventory, and table updates by refetching
  API data.
- **Redis:** optional. It provides cross-instance Socket.IO fan-out, distributed
  locks, report caching/queues, and related coordination when configured.
  Without Redis the service falls back to local in-process behavior; do not
  scale to multiple API instances assuming events/cron work will coordinate
  automatically.
- **Cron:** salary alerts run daily at 08:00 UTC; report prewarming is scheduled
  daily at 06:00 UTC. Redis-backed distributed locks prevent duplicate work
  across instances when available.
- **BullMQ:** queue and report/email worker implementations exist under
  `backend/src/lib/queue.ts` and `backend/src/workers/`, with retry/backoff
  settings. The current server entry point does not call `initQueues()` or
  start the workers, so they are not active in the standard runtime. The report
  prewarm cron therefore takes its inline fallback path.
- **Reports:** analytics cover revenue and trends, categories/items, orders,
  inventory/purchases/wastage, supplier signals, kitchen/staff activity,
  financial health, closing variances, anomalies and forecasts. Deterministic
  rule-based recommendations exist without an AI provider. AI narrative support
  is optional: Gemini is preferred when configured, otherwise Anthropic is
  used. If enabled, report data is sent to that configured provider.
- **Health/metrics:** `/health` checks PostgreSQL and Redis and returns a
  degraded status when the database check fails; `/metrics` exposes Prometheus
  metrics. Restrict `/metrics` to trusted infrastructure at the network or
  reverse-proxy layer.

## 9. Reliability and current limitations

### Internet and offline behavior

This is an online application. Browser React Query data is in memory (the web
cache can remain for up to ten minutes after a page stops observing it); a
reload does not provide durable offline data. The mobile app persists its draft
cart and idempotency key in AsyncStorage for crash recovery, but does not queue
and replay orders offline. The tablet app does not supply an offline order
queue. All clients still need a working path to the API and configured
Supabase/PostgreSQL services to write orders or synchronize state. A visible
offline banner or a saved cart is not offline transaction support.

### Other boundaries to account for

- No payment gateway/terminal or automatic settlement integration is present;
  payment state is recorded by the application.
- Redis, SMTP, and AI provider configuration are optional. Their absence changes
  queue, realtime scaling, email, cache, or report-narrative behavior as
  described above.
- The root build and dev scripts cover backend and web only. Mobile and tablet
  require their own Expo commands and build/release process.
- The root dev startup listens on API port 3000 and web port 3001. A LAN
  browser URL does not make Supabase Auth or the database local; those
  configured services still need to be reachable.
- API auth uses Supabase's signing-key endpoint (JWKS) and database access uses
  `DATABASE_URL`. Plan availability, backups, migration rollout, and monitoring
  for those dependencies separately.
- The API applies tenant checks in middleware and tenant-scopes service
  queries. If clients are ever allowed to access PostgreSQL directly, revisit
  and verify database-level RLS policies rather than assuming API guards apply.
- Role permissions are duplicated between backend route guards and frontend
  presentation helpers. Keep both aligned and test the API directly for any
  authorization-sensitive change.
- Recent validation passed the backend build and web production build after the
  closing and audit changes. A separate web TypeScript check still reported
  four implicit-`any` diagnostics in `web/src/context/AuthContext.tsx`; the
  Next.js production build does not replace a standalone type-check.

## 10. Repository map and working commands

```text
backend/
  src/                 Fastify app, routes, controllers, services, middleware, jobs
  prisma/schema.prisma PostgreSQL model and enum definitions
  prisma/migrations/   Versioned database changes
  prisma/seed.ts       Demo/bootstrap data
web/
  src/app/             Next.js pages and layouts
  src/hooks/           React Query API hooks
  src/lib/             API, Supabase, Socket.IO, permissions and shared types
mobile/                Expo waiter/kitchen handheld client
tab/                   Expo tablet/KDS/dashboard/billing client
docs/                  Product, architecture, development, deployment and ops references
```

Common root commands:

| Command | Effect |
|---|---|
| `npm run install:all` | Installs root, backend, and web dependencies (not mobile or tablet dependencies). |
| `npm run dev` | Creates `web/.env.local` from the root environment and starts backend plus web. |
| `npm run build` | Builds backend TypeScript and the web application. |
| `npm run db:push` | Pushes the Prisma schema to the configured database; use migration discipline for production. |
| `npm run db:seed` | Runs the backend Prisma seed script. |
| `npm run db:studio` | Opens Prisma Studio for the configured database. |
| `npm run db:reset` | Resets and reseeds the configured database; destructive, use only against an intended disposable/demo database. |

Run `npm run start` / `npm run android` / `npm run ios` from `mobile/` or
`tab/` for the Expo clients. Consult their respective README files for mobile
environment setup and release commands. Never put real credentials in source
control; use the root/backend/web/mobile/tab example environment files as
templates.

## 11. Where to look next

- [README](../README.md) - local setup, root commands, LAN development notes.
- [Architecture](./ARCHITECTURE.md) - detailed order, inventory, tenancy,
  realtime, Redis, and graceful-degradation flows.
- [Developer guide](./DEVELOPER_GUIDE.md) - implementation and API reference.
- [System reference](./SYSTEM_REFERENCE.md) - broader system behavior reference.
- [Deployment guide](./DEPLOY.md) - deployment setup and release notes.
- [Resilience guide](./RESILIENCE.md) - dependency degradation and recovery.
- [Scalability guide](./SCALABILITY.md) - scaling considerations and limits.
- [Menu ingredients](./menu-ingredients.md) - separate recipe/ingredient
  reference; recipe rows in the database remain authoritative.
- [Prisma schema](../backend/prisma/schema.prisma) - authoritative data model.
