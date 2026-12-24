# Restaurant POS System Reference

This is a source-based guide to the system as it is currently implemented in this repository. It describes the checked-in application code, not guarantees about the live Supabase project, deployed environment, or database state. When this guide and the code differ, the code and deployed schema take precedence.

The database model reference is [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma). The main runtime entry points are [`backend/src/server.ts`](../backend/src/server.ts) and [`backend/src/app.ts`](../backend/src/app.ts).

## Contents

- [System at a glance](#system-at-a-glance)
- [Applications and user capabilities](#applications-and-user-capabilities)
- [Runtime and request flow](#runtime-and-request-flow)
- [API surface and access control](#api-surface-and-access-control)
- [Core business flows](#core-business-flows)
- [Database model](#database-model)
- [Redis, cache, real-time events, and background work](#redis-cache-real-time-events-and-background-work)
- [Security controls and limitations](#security-controls-and-limitations)
- [Failure modes and operational notes](#failure-modes-and-operational-notes)
- [Local development and deployment notes](#local-development-and-deployment-notes)
- [Source map](#source-map)

## System at a glance

The repository contains one API and three user-facing clients:

```mermaid
flowchart LR
  Web["Next.js web app<br/>port 3001"] -->|HTTP + JWT| API["Fastify API<br/>port 3000"]
  Mobile["Expo handheld app"] -->|HTTP + JWT| API
  Tablet["Expo tablet app"] -->|HTTP + JWT| API
  Web <-->|Socket.IO| API
  Mobile <-->|Socket.IO| API
  Tablet <-->|Socket.IO| API
  Clients -->|Sign-in and session| Auth["Supabase Auth"]
  API -->|JWT signing keys / user administration| Auth
  API -->|Prisma| DB[("PostgreSQL / Supabase")]
  API -. optional .-> Redis[("Redis")]
```

The API is the application data boundary. Clients authenticate with Supabase, send the resulting access token to the API, and do not connect directly to PostgreSQL. Prisma maps the API's data operations to PostgreSQL.

**Current implementation boundaries**

- `npm run dev` starts the API and web app only. The Expo projects are separate clients.
- Redis is optional. The API can use in-process fallbacks for report caching and can run without Redis.
- Cron schedules are started by the API. BullMQ queue and worker implementations exist, but the current startup path does not initialize them.
- No PostgreSQL row-level-security policies were found in the checked-in Prisma migrations. Tenant isolation is implemented in API membership guards and restaurant-scoped service queries.
- The Prisma schema is the repository's declared data model. It does not prove that the deployed database has all current migrations applied.

## Applications and user capabilities

### Web app

The Next.js app provides login, staff login, signup, onboarding, dashboard, POS, orders and order details, tables, billing, menu, inventory, daily closing, reports, staff, salary, notifications, users, and restaurant settings. Its pages are under [`web/src/app`](../web/src/app).

The owner can download bills as an Excel-compatible CSV from the bill page. It includes non-cancelled customer and owner-table orders, with serial number, bill date, amount, and paid/unpaid status. The file is generated in the browser; it is not an `.xlsx` workbook and there is no separate export API. See [`web/src/app/(app)/bill/page.tsx`](../web/src/app/%28app%29/bill/page.tsx).

### Handheld Expo app

The mobile app provides login/account screens, a POS flow for selecting tables and menu items, and a kitchen display (KDS) for order batches. Its routes are under [`mobile/app`](../mobile/app).

### Tablet Expo app

The tablet app provides login/account screens, a dashboard, and a bill view. Its routes are under [`tab/app`](../tab/app).

Both Expo apps use Supabase Auth and persist the session using React Native AsyncStorage. They use the API and Socket.IO for restaurant data and live updates.

### Restaurant roles

The API's restaurant membership roles are `owner`, `manager`, `waiter`, and `kitchen`. A user can have a different role for each restaurant. This is distinct from the `StaffRole` enum, which describes an employee's job classification for staff/payroll records.

## Runtime and request flow

### Request path

1. A client signs in through Supabase Auth and obtains an access token.
2. The client sends an API request to `/api/v1/...` with the token in the `Authorization` header.
3. Fastify verifies the JWT against Supabase's ES256 JWKS, except in test mode where the API can use the configured test-only HS256 secret.
4. Route pre-handlers check restaurant membership, active status, and—where required—the member's role.
5. Zod schemas validate route input. Controllers coordinate application behavior; services perform business logic and database operations through Prisma.
6. Successful mutations may write audit/ledger rows and emit Socket.IO events. Clients use those events to invalidate cached queries and reload data.

The route registrations and global Fastify plugins are in [`backend/src/app.ts`](../backend/src/app.ts). Authentication and tenant membership checks are in [`backend/src/common/middleware/authenticate.ts`](../backend/src/common/middleware/authenticate.ts) and [`backend/src/common/middleware/tenantGuard.ts`](../backend/src/common/middleware/tenantGuard.ts).

### Main runtime components

| Component | Responsibility |
|---|---|
| Fastify API | Authentication hooks, validation, REST routes, business services, health and metrics endpoints |
| Prisma | PostgreSQL queries and transaction handling |
| Supabase Auth | User sign-in and JWT issuance; API uses the Supabase JWKS endpoint to verify tokens |
| Next.js web app | Browser UI, React Query data fetching, browser-side bill CSV export |
| Expo mobile app | Handheld POS and kitchen display |
| Expo tablet app | Dashboard and bill screens |
| Socket.IO | Restaurant-room events for order, inventory, table, and notification updates |
| Redis (optional) | Report cache, distributed cron locks, and optional Socket.IO cross-instance adapter |
| Node cron | Daily salary alert check and report-cache prewarm schedule |

### API route groups

All application API routes below are prefixed with `/api/v1`. The route definitions are under [`backend/src`](../backend/src).

| Route group | Main operations |
|---|---|
| `/restaurants` | List or create restaurants; read/update a restaurant |
| `/users/me`, `/restaurants/:restaurantId/users` | Sync the signed-in user and manage restaurant memberships |
| `/restaurants/:restaurantId/menu` | Read and manage menu items and restaurant-specific categories |
| `/restaurants/:restaurantId/tables` | List and manage restaurant tables |
| `/restaurants/:restaurantId/recipes` | Read and manage menu-to-inventory recipes |
| `/restaurants/:restaurantId/orders` | List/read orders; create orders; update order or batch status; cancel orders/batches; manage items, bills, and payment status |
| `/restaurants/:restaurantId/inventory` | Manage inventory items, purchases, processing, net stock, adjustments, logs, wastage analytics, and validation |
| `/restaurants/:restaurantId/inventory/closing` | Read expected revenue and closing sessions; submit closings and read variance |
| `/restaurants/:restaurantId/staff`, `/salary` | Manage staff and salary records, adjustments, and payments |
| `/restaurants/:restaurantId/dashboard/summary` | Restaurant dashboard summary |
| `/restaurants/:restaurantId/reports/generate` | Generate a date-range report; owner/manager access; rate-limited to 10 requests/minute |
| `/restaurants/:restaurantId/audit-logs` and `/audit-logs/ledger` | Read audit and financial-ledger data |
| `/notifications` | List notifications, unread count, and mark notifications read |
| `/health`, `/metrics` | Dependency health checks and Prometheus metrics; not protected by application authentication |

The bill export is a web-client operation that fetches all pages of paid and unpaid orders before producing the CSV. It is not a backend route.

## API surface and access control

The table summarizes route-level access found in the checked-in route registrations. Business rules may further limit a particular operation after the route guard passes.

| Role | Typical capabilities |
|---|---|
| Owner | All restaurant operations, restaurant users/roles, staff setup, reports, audit/ledger, and bill CSV export |
| Manager | Most operational management, inventory, billing/payment, reports, audit/ledger, staff and salary reads; cannot manage restaurant user memberships or owner-only staff setup |
| Waiter | Read operational data and create/update orders and order items; cannot manage restaurant configuration, inventory, reports, or payments |
| Kitchen | Kitchen/order status operations, batch cancellation, inventory processing, and allowed inventory reads; cannot access owner/manager financial operations |

Examples of route restrictions in code:

- Restaurant user creation, role change, password reset, and removal are owner-only.
- Menu-item and table management, inventory master data, inventory purchase, and stock adjustment require manager-level access. Menu-category creation and removal are owner-only.
- Order list/read is available to restaurant members; order creation and item changes require waiter-or-higher; bill generation and payment changes require manager-level access; order/batch cancellation requires kitchen-or-higher.
- Reports, audit/ledger, and closing require owner/manager-level access.
- Staff setup and salary generation/adjustments are owner-only; salary reads are manager-level; salary payment is manager-level.

The web app also hides or disables some controls based on role. The API guards are the actual server-side boundary; client-side visibility is not an authorization control.

## Core business flows

### Orders, kitchen batches, and inventory

1. An order is created for a restaurant with one or more order items. The service validates that the menu items belong to the restaurant and are available.
2. Where recipes exist, the service calculates required ingredients, checks net stock, and deducts stock in a serializable database transaction. It records an `OrderInventoryUsage` snapshot with the item name, unit, and quantity used.
3. A supplied idempotency key prevents duplicate order creation on retries. The unique key is checked in the transaction; concurrent duplicate requests replay the previously created order.
4. Orders can contain kitchen batches. Batches move through their own statuses as kitchen work progresses.
5. Normal order or batch cancellation restores stock based on the saved usage snapshot and records inventory/audit changes. Cancellation clears the bill-generated timestamp and cancelled orders are excluded from bill and revenue views.
6. Missing recipes block an order unless the request explicitly allows missing recipes. If allowed, ingredients without a recipe cannot be deducted automatically.

Order creation and mutation logic is in [`backend/src/orders/orders.service.ts`](../backend/src/orders/orders.service.ts); recipe resolution is in [`backend/src/recipes`](../backend/src/recipes).

### Bills and payments

- Bill generation rejects cancelled orders and orders that are already settled.
- The amount is computed using the restaurant's tax rate and whether tax is inclusive, plus any permitted discount.
- Owner-table bills receive a 100% discount and are marked paid by the bill workflow; the workflow writes audit and ledger entries.
- For regular orders, bill generation records the bill timestamp and total but leaves payment unpaid until payment is separately recorded.
- Payment state is represented by `unpaid`, `paid`, or `refunded`. Payment changes create audit/ledger records as appropriate.
- The bill page and CSV export filter out cancelled orders. The export includes paid and unpaid orders and formats the date from `billGeneratedAt`, falling back to order creation time.

### Inventory

Inventory is separated into raw purchased batches and usable net inventory:

1. A purchase creates a raw inventory batch with quantities, purchase date, supplier, and cost.
2. Processing records inputs, outputs, yield, and wastage; it reduces raw stock and increases net stock.
3. Recipes connect menu items to required net inventory.
4. Order creation consumes net inventory according to those recipes.
5. Managers can make explicit adjustments. Daily closing records expected and actual stock, variance, and optional adjustment details.

The inventory services and routes are under [`backend/src/inventory`](../backend/src/inventory); closing behavior is under [`backend/src/closing`](../backend/src/closing).

### Staff, salary, and financial records

- Staff records hold job category, joining date, base salary, due day, active/deleted state, and contact details.
- Salary records are generated by month and capture a snapshot of staff details, base and final amounts, adjustments, due date, payment status, and payer.
- Salary payments and operational financial events write `FinancialLedger` records. Audit events record actions and metadata separately.
- A daily cron job checks for salary due/overdue alerts and creates notifications.

### Reports and dashboard

- The dashboard endpoint returns a restaurant-scoped summary.
- The report endpoint builds the requested date-range analytics, can include optional AI-generated content when configured, and is restricted to owners/managers.
- Report results are cached for 15 minutes. Cache keys include restaurant, date range, and AI-enabled state.
- Report analytics uses interactive Prisma transactions for its query batches to reduce the burst of database connections that previously caused pool exhaustion.
- Cancelled orders are excluded from bill/payment and revenue reporting. A report cache namespace version is part of the key so changes to report output can avoid reusing older cached results.

## Database model

The canonical Prisma schema declares 24 models. Most business records carry a `restaurantId`; not every such field is a Prisma foreign-key relation to `Restaurant`. Restaurant scoping is therefore enforced heavily in API guards and query filters.

### Model inventory

| Area | Models | Purpose |
|---|---|---|
| Tenant and identity | `Restaurant`, `User`, `RestaurantUser`, `RestaurantConfig` | Restaurant settings; Supabase user profile; per-restaurant role and active membership; key/value configuration |
| Catalogue and service | `MenuCategory`, `MenuItem`, `Table` | Restaurant-specific menu categories; menu availability/pricing/category/tag; restaurant tables and owner-table designation |
| Orders | `Order`, `OrderBatch`, `OrderItem`, `OrderInventoryUsage` | Order state, totals, payment/bill timestamps, idempotency; kitchen batches; item snapshots; inventory usage snapshot |
| Inventory | `InventoryItem`, `InventoryBatch`, `NetInventory`, `ProcessingLog`, `WastageLog`, `InventoryAdjustment`, `Recipe` | Stock item definitions, purchases, usable stock, processing, wastage, adjustments, and recipe requirements |
| Closing and finance | `DailyClosing`, `ClosingSession`, `FinancialLedger` | Stock counts and variances, cash/revenue reconciliation, and financial movements |
| Workforce | `Staff`, `SalaryRecord` | Employee records and month-by-month salary/payment history |
| Operations and communication | `AuditLog`, `Notification` | Action history and user notifications |

### Important relationships

```mermaid
erDiagram
  Restaurant ||--o{ RestaurantUser : has
  User ||--o{ RestaurantUser : belongs
  Restaurant ||--o{ MenuItem : offers
  Restaurant ||--o{ MenuCategory : defines
  MenuCategory ||--o{ MenuItem : groups
  Restaurant ||--o{ Table : contains
  Restaurant ||--o{ Order : receives
  Order ||--o{ OrderItem : contains
  Order ||--o{ OrderBatch : grouped_into
  OrderBatch ||--o{ OrderItem : prepares
  Order ||--o{ OrderInventoryUsage : snapshots
  MenuItem ||--o{ Recipe : requires
  InventoryItem ||--o{ Recipe : ingredient
  InventoryItem ||--o{ InventoryBatch : purchased_as
  InventoryItem ||--o| NetInventory : has_balance
  InventoryItem ||--o{ ProcessingLog : processed
  InventoryItem ||--o{ DailyClosing : counted
  Staff ||--o{ SalaryRecord : paid_through
  User ||--o{ Notification : receives
```

The Prisma relations shown in the schema are enforced by database foreign keys. The diagram also groups some records by their `restaurantId` even where the schema stores that tenant ID as a scalar rather than a direct relation.

### Enums

The schema defines these enum values:

- `UserRole`: `owner`, `manager`, `waiter`, `kitchen`
- `OrderStatus`: `pending`, `confirmed`, `preparing`, `ready`, `delivered`, `cancelled`
- `PaymentStatus`: `unpaid`, `paid`, `refunded`
- `OrderBatchStatus`: `placed`, `confirmed`, `preparing`, `ready`, `delivered`, `cancelled`
- `FoodTag`: `veg`, `nonveg`, `vegan`
- `InventoryUnit`: `kg`, `gm`, `litre`, `ml`, `pcs`, `can`, `pkt`
- `WastageReason`: `processing_loss`, `spoilage`, `manual`
- `AdjustmentReason`: `manual_correction`, `spoilage`, `stock_check`
- `AuditActionType`: `PURCHASE`, `PROCESS`, `ADJUSTMENT`, `NET_DEDUCTION`, `ORDER_DEDUCTION`, `ORDER_RESTORE`, `CLOSING`, `CLOSING_ADJUSTMENT`, `ORDER_CREATED`, `ORDER_UPDATED`, `ORDER_STATUS_CHANGED`, `PAYMENT_STATUS_CHANGED`, `ORDER_CANCELLED`, `RAW_INVENTORY_ADDED`, `INVENTORY_PROCESSING`, `INVENTORY_SPOILAGE`, `INVENTORY_RECONCILIATION`, `CASH_RECONCILIATION`, `REPORT_GENERATED`
- `LedgerDirection`: `IN`, `OUT`, `NEUTRAL`
- `LedgerType`: `ORDER_REVENUE`, `INVENTORY_PURCHASE`, `SALARY_PAYMENT`, `REFUND`, `POSITIVE_CLOSING_ADJUSTMENT`, `NEGATIVE_CLOSING_ADJUSTMENT`, `MANUAL_EXPENSE`, `BONUS_PAYMENT`, `PENALTY_DEDUCTION`
- `StaffRole`: `kitchen_staff`, `management_staff`, `customer_service_staff`, `security_personnel`, `cleaning_staff`
- `SalaryStatus`: `pending`, `paid`
- `NotificationType`: `salary_due`, `salary_overdue`, `salary_paid`, `new_order`, `order_confirmed`, `dish_ready`

### Constraints and indexes worth knowing

- Restaurant/user membership is unique per `(restaurantId, userId)`.
- Table names are unique within a restaurant.
- Menu category names are unique per restaurant.
- Order idempotency keys are unique when supplied.
- Order batches are unique per `(orderId, sequence)`.
- Inventory item names are unique per `(restaurantId, name, unit)`.
- Net inventory is unique per `(restaurantId, itemId)`.
- Recipes are unique per restaurant/menu-item/inventory-item tuple.
- Daily closings are unique per restaurant/item/date; closing sessions per restaurant/date.
- Staff email is unique per restaurant; salary records are unique per staff/month.
- Several inventory operations also have unique idempotency keys.
- Audit and ledger records are append-style application records, but the schema itself does not make them immutable against privileged database access.

### What data goes where

PostgreSQL is the source of truth for restaurant operations. Supabase Auth owns sign-in credentials and sessions; the application keeps the profile in `User` and restaurant-specific authorization in `RestaurantUser`. Clients do not write operational tables directly.

| Request or operation | Main persistent records |
|---|---|
| Sign-in | Supabase Auth session. User profile sync uses `User`; restaurant access uses `RestaurantUser`. |
| Menu, table, restaurant, and membership changes | `MenuItem`, `Table`, `Restaurant`, `RestaurantUser`, and/or `AuditLog`, depending on the operation. |
| Order placement or item change | `Order`, `OrderItem`, `OrderBatch`, and, when recipe-based stock deduction applies, `NetInventory`, `OrderInventoryUsage`, and `AuditLog`. |
| Bill generation and payment | `Order` totals/payment timestamps and `AuditLog`; applicable payment events write `FinancialLedger`. Owner-table bill settlement writes a ledger entry in the bill transaction. |
| Inventory purchase, processing, adjustment, or close | Relevant inventory batch/processing/adjustment/wastage/closing records, `NetInventory` where stock changes, and audit/ledger rows where applicable. |
| Staff and salary operations | `Staff`, `SalaryRecord`, `FinancialLedger` for payments, and related `AuditLog` rows. |
| Notification creation/read state | `Notification`; delivery/read-state is not held in Redis. |
| Dashboard and report generation | Reads across restaurant-scoped operational tables. Report JSON may additionally be cached in Redis or process memory. |

This table describes the usual service-level flow. The precise records for each operation are defined by the controller/service transaction; it is not a promise that every listed side-effect occurs for every request.

## Redis, cache, real-time events, and background work

### Redis usage in the current code

| Use | Data and behavior |
|---|---|
| Report cache | JSON report values under `report:{restaurantId}:v3:{from}:{to}:{aiFlag}`, expiring after 15 minutes |
| Distributed cron lock | Lock keys for daily salary-alert and report-prewarm jobs, with a five-minute lock TTL |
| Socket.IO adapter | Optional Redis pub/sub adapter for forwarding socket events across API instances |
| BullMQ queues | Queue code defines `report-prewarm` and `email-notifications`, but queue initialization and worker startup are not called from the current API bootstrap |

When Redis is absent or unavailable, report caching falls back to a process-local memory map. In-flight report generation is also coalesced only within a process. The tenant membership/role cache is process-local (30-second TTL, up to 1,000 entries); it is **not** stored in Redis.

The Redis client and report cache are implemented in [`backend/src/lib/redis.ts`](../backend/src/lib/redis.ts) and [`backend/src/reports/reports.cache.ts`](../backend/src/reports/reports.cache.ts). Distributed locks are in [`backend/src/lib/distributedLock.ts`](../backend/src/lib/distributedLock.ts).

### Real-time events

The server authenticates Socket.IO connections using the user's JWT and checks active membership before allowing restaurant-room access. Mutations emit events such as order, inventory, table, and notification updates. Clients invalidate their React Query data and refetch. The web client also invalidates operational queries after a reconnect, because socket events are not a durable event log and may have been missed while disconnected.

Socket setup is in [`backend/src/socket.ts`](../backend/src/socket.ts); client subscriptions are under each app's `src/hooks/useRealtimeSync.ts`.

### Scheduled and queued work

The API starts two UTC cron schedules:

- 06:00 UTC: prewarm 30-day report cache for restaurants.
- 08:00 UTC: check for salary due/overdue alerts.

Both use Redis-backed distributed locks when Redis is available. The report-prewarm cron falls back to building reports inline when no report queue is initialized.

BullMQ queue and worker implementations are present in [`backend/src/lib/queue.ts`](../backend/src/lib/queue.ts), [`backend/src/workers/report.worker.ts`](../backend/src/workers/report.worker.ts), and [`backend/src/workers/email.worker.ts`](../backend/src/workers/email.worker.ts). However, the current [`backend/src/server.ts`](../backend/src/server.ts) and [`backend/src/app.ts`](../backend/src/app.ts) do not call `initQueues()` or start either worker. Do not assume those workers are running in the deployed application without confirming a separate process or newer startup wiring.

## Security controls and limitations

This section documents controls visible in source code; it is not a penetration test or a certification of the deployed environment.

### Controls implemented in the application

- **Authentication:** Supabase access tokens are verified using the project's JWKS and ES256. Test-mode HS256 tokens require a separate test secret; configuration exits if that secret is set in production.
- **Tenant and role checks:** Restaurant routes verify active membership and, when needed, required role. Service queries commonly include the restaurant ID.
- **Input validation:** Routes use Zod schemas for request parameters and bodies. Fastify limits request bodies to 1 MiB.
- **HTTP protections:** Fastify Helmet security headers, configured CORS origins (plus a development convenience for private-LAN IPv4 origins on port 3001), and global/per-route rate limits are configured.
- **Request correlation:** Requests receive generated IDs returned in `X-Request-Id`; the API collects Prometheus request/latency metrics.
- **Transactional integrity:** Inventory-affecting orders and other financial/stock operations use database transactions; order creation and key mutations use serializable isolation and retry handling.
- **Idempotency:** Selected order and inventory write operations accept unique idempotency keys to prevent duplicate effects during request retries.
- **Auditability:** Operational changes write audit records; money-related changes also write ledger records where applicable.
- **Socket authorization:** Socket connections are authenticated and room joins require active restaurant membership.
- **Secret separation:** Supabase service-role credentials are server configuration and must never be embedded in web/mobile/tablet client bundles. Public clients use the Supabase anon key.

### Limitations and hardening points visible in source

- **No database RLS evidence:** No `ENABLE ROW LEVEL SECURITY` or policy definitions were found in the checked-in Prisma migrations. Application authorization is therefore critical. A compromised privileged database credential bypasses these API checks.
- **Privileged service key:** The Supabase service-role key grants elevated access and must remain backend-only, restricted in deployment secrets, and rotated if exposed.
- **Membership cache is per process:** Role or active-state changes are invalidated locally, but another API instance may retain its cached membership until the 30-second TTL expires.
- **Metrics endpoint:** `/metrics` is unauthenticated. Production deployment guidance says to restrict it at the network layer.
- **CORS is not authorization:** CORS restricts browser access; it does not prevent non-browser clients from calling the API. The API guards must remain authoritative. The development LAN-origin allowance is not a security boundary.
- **Mobile token storage:** The Expo clients use AsyncStorage to persist Supabase sessions. This is convenient but is not the same as platform secure storage.
- **Temporary password generation:** The team-user flow generates temporary passwords using `Math.random`, which is not a cryptographically secure random-number generator. Consider replacing it with a cryptographic generator and a forced-reset/short-lived invitation flow.
- **Audit/ledger protection:** Audit and ledger records are application-level records, not tamper-proof storage. Database owners and service-role access can modify them.
- **Transport and provider settings:** TLS enforcement, database backups, Supabase project policies, secret-manager configuration, and network restrictions depend on deployment/provider settings and cannot be established from application source alone.

## Failure modes and operational notes

| Failure | Expected impact / behavior |
|---|---|
| PostgreSQL unavailable or connection pool exhausted | Most API operations fail. `/health` reports the database check as failed; reports and inventory/order writes are particularly database-intensive. Report query batches now use interactive transactions to reduce connection bursts, but database pool limits still apply. |
| Supabase Auth/JWKS unavailable | Token verification can fail when the API cannot obtain the signing key it needs, blocking authenticated API requests. Cached JWKS keys may allow some verification to continue temporarily. |
| Redis unavailable | Report cache uses process memory; distributed cron locks and cross-instance Socket.IO propagation are unavailable. BullMQ queues are not active in the standard startup path. Core database-backed API functions are intended to continue. |
| Socket disconnect | Live updates can be missed temporarily. On reconnect, clients invalidate operational queries and refetch, but Socket.IO is not a durable message queue. |
| Missing recipe or net-stock record | Order creation can be rejected; missing recipes require an explicit allow-missing option. Insufficient stock blocks recipe-based deduction. |
| Concurrent order/stock writes | Serializable transaction conflicts may occur. The service retries selected serializable conflicts; idempotency keys protect against duplicate order creation. |
| Stale report cache | A cached report can remain until invalidation or its 15-minute TTL. Memory fallback is instance-local and is not shared across replicas. |
| High-volume report generation | Report generation is limited to 10 requests/minute per route and cached, but a cold cache still runs analytics queries. The web API client retries network/5xx errors, which can repeat expensive report requests after a failure. |
| Schema/migration mismatch | Production startup checks known failed/unapplied Prisma migration rows. The check is not a complete schema-drift detector; deployment still needs a controlled migration process and verification. |
| Background-worker assumptions | Queue/worker source files do not mean workers are running. Standard server startup starts cron but does not initialize queues or worker processes. |

### Operational endpoints

- `GET /health` checks PostgreSQL and Redis (if configured), with a two-second probe timeout. A database failure returns HTTP 503; Redis failure alone does not make the overall health result unhealthy.
- `GET /metrics` exposes Prometheus metrics without application authentication; restrict it to trusted monitoring networks.

## Local development and deployment notes

### Local development

The root scripts are in [`package.json`](../package.json). A typical local workflow is:

1. Install root, backend, and web dependencies with `npm run install:all`.
2. Copy `.env.example` to `.env` and configure the required API and Supabase settings. Do not commit the resulting `.env`.
3. Generate the Prisma client and apply/sync the development schema as appropriate for the local database.
4. Run `npm run dev` to start the API and web app.
5. Run `npm run build` to build the backend and web app.

The `install:all` and root `dev` scripts do not install or launch the Expo mobile/tablet apps; each app has its own package and development workflow.

`npm run db:reset` runs a destructive Prisma migration reset and seed. It is intended for demo/local environments, not for a live restaurant database. Use migrations and backups for deployed environments.

### Configuration overview

The API validates its environment on startup in [`backend/src/config.ts`](../backend/src/config.ts). Required API variables include:

- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Optional API features/configuration include `REDIS_URL`, SMTP settings, AI provider keys, `ALLOWED_ORIGINS`, and test-only `JWT_TEST_SECRET`. Web and Expo clients also need their public Supabase URL/anon key and API URL through their respective public environment variables. Names and examples are maintained in `.env.example` and app-specific environment configuration; never put the service-role key in a public `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` variable.

In production, apply Prisma migrations through the deployment process before starting the API. The server's migration preflight is in [`backend/src/server.ts`](../backend/src/server.ts); deployment guidance is in [`docs/DEPLOY.md`](./DEPLOY.md).

## Source map

| Concern | Source |
|---|---|
| Data model and enums | [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) |
| API bootstrap, plugins, and route registration | [`backend/src/app.ts`](../backend/src/app.ts) |
| Server start, migration preflight, and shutdown | [`backend/src/server.ts`](../backend/src/server.ts) |
| Environment validation and CORS origins | [`backend/src/config.ts`](../backend/src/config.ts) |
| Authentication and tenant membership guards | [`backend/src/common/middleware`](../backend/src/common/middleware) |
| Order and billing behavior | [`backend/src/orders`](../backend/src/orders) |
| Inventory and processing behavior | [`backend/src/inventory`](../backend/src/inventory) |
| Closing and reconciliation | [`backend/src/closing`](../backend/src/closing) |
| Reports and analytics | [`backend/src/reports`](../backend/src/reports) |
| Redis client, queues, and distributed locks | [`backend/src/lib`](../backend/src/lib) |
| Socket.IO authorization and events | [`backend/src/socket.ts`](../backend/src/socket.ts) |
| Scheduled jobs and worker implementations | [`backend/src/common/utils/cronJobs.ts`](../backend/src/common/utils/cronJobs.ts), [`backend/src/workers`](../backend/src/workers) |
| Browser pages and bill CSV export | [`web/src/app`](../web/src/app), [`web/src/app/(app)/bill/page.tsx`](../web/src/app/%28app%29/bill/page.tsx) |
| Handheld app | [`mobile`](../mobile) |
| Tablet app | [`tab`](../tab) |
| Existing deployment and architecture notes | [`docs/DEPLOY.md`](./DEPLOY.md), [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md), [`docs/RESILIENCE.md`](./RESILIENCE.md) |
