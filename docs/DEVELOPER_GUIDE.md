# Restaurant OS — Complete Developer Documentation

> **Multi-tenant Restaurant Management Platform**
> A production-grade restaurant management system with web admin dashboard, mobile staff app, and tablet kitchen display system.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture & System Design](#2-architecture--system-design)
3. [Technology Stack](#3-technology-stack)
4. [Project Structure](#4-project-structure)
5. [Backend Deep Dive](#5-backend-deep-dive)
6. [Database Schema Reference](#6-database-schema-reference)
7. [API Reference (All Endpoints)](#7-api-reference-all-endpoints)
8. [Web Frontend Deep Dive](#8-web-frontend-deep-dive)
9. [Mobile App Deep Dive](#9-mobile-app-deep-dive)
10. [Tablet App Deep Dive](#10-tablet-app-deep-dive)
11. [Authentication & Authorization](#11-authentication--authorization)
12. [DevOps & Infrastructure](#12-devops--infrastructure)
13. [Testing](#13-testing)
14. [Environment Configuration](#14-environment-configuration)
15. [How to Extend & Upgrade](#15-how-to-extend--upgrade)

---

## 1. Project Overview

Restaurant OS is a **production-grade, multi-tenant restaurant management platform** consisting of four interconnected applications:

| Application | Purpose | Users |
|---|---|---|
| **Backend API** | REST + WebSocket server | All clients |
| **Web Dashboard** | Full admin control panel | Owners, Managers, Staff |
| **Mobile App** | Handheld app for floor staff | Waiters, Kitchen, Managers |
| **Tablet App** | Kitchen display + manager dashboard | Kitchen, Managers, Owners |

### Core Capabilities

- **POS & Orders** — Full order lifecycle with table tracking, kitchen batches, bill generation, and payment tracking
- **Inventory Engine** — Each item is configured to require raw processing or to go directly into usable stock. Purchases can omit unit cost; order stock deductions use SERIALIZABLE transactions
- **Recipes** — Menu items link to ingredient recipes; items that require processing are converted from raw batches to usable stock before deduction
- **Financial Ledger** — Append-only records for revenue, priced inventory purchases, salary payments, and closing adjustments
- **Realtime Sync** — Socket.io provides live updates; the optional Redis adapter supports cross-instance pub/sub
- **Staff & Payroll** — Staff records, salary schedules, overdue alerts via cron, email notifications
- **Daily Closing** — Inventory reconciliation, cash closing, opening/closing balance tracking
- **Tables & Billing** — Table layout and status tracking, percentage discounts without changing menu prices, and a manager/owner-designated Owner table whose generated bill is settled at zero
- **Notifications** — In-app notification feed for staff
- **Audit Logs** — Immutable audit trail of sensitive operations
- **AI Reports** — 30-day financial + inventory reports with optional Claude/Gemini narrative insights. Redis-backed cache with in-flight coalescing
- **Multi-tenant** — Each restaurant fully isolated. Role-based access: owner, manager, waiter, kitchen

---

## 2. Architecture & System Design

```mermaid
graph TB
    subgraph Clients
        WEB["Web Dashboard<br/>(Next.js 15)"]
        MOB["Mobile App<br/>(Expo SDK 52)"]
        TAB["Tablet App<br/>(Expo SDK 52)"]
    end

    subgraph Backend
        API["Fastify v5 API<br/>Port 3000"]
        SOCKET["Socket.io Server"]
        WORKERS["BullMQ Workers"]
        CRON["Cron Jobs"]
    end

    subgraph Supabase
        PG["PostgreSQL"]
        AUTH["Supabase Auth<br/>(ES256 JWT + JWKS)"]
    end

    REDIS["Redis (optional)"]
    WEB -->|REST + Socket.io| API
    MOB -->|REST + Socket.io| API
    TAB -->|REST + Socket.io| API
    WEB --> AUTH
    API --> PG
    API --> REDIS
    API --> AUTH
    SOCKET --> REDIS
    WORKERS --> REDIS
```

### Design Patterns Used

| Pattern | Where Applied |
|---|---|
| **MVC** | Backend: Domain modules (orders, inventory, etc.) with routes, controllers, services |
| **Service Layer** | Business logic in domain service files such as `orders/orders.service.ts` and `inventory/inventory.service.ts` |
| **Repository Pattern** | Prisma ORM abstracts data access with type-safe queries |
| **Middleware Pipeline** | Fastify hooks and middleware: auth, validation, error handling |
| **Context + Provider** | React Context API for auth, restaurant, and socket state in web & mobile |
| **Centralized Error Handling** | Custom error classes + global error handler in Fastify |
| **Query Builder** | Prisma query builder for filtering, sorting, pagination |
| **API Client** | Typed Fetch helpers attach cached Supabase access tokens and normalize API errors |
| **Event-Driven** | Socket.io events for realtime updates across clients |
| **Background Jobs** | BullMQ workers for email delivery and report pre-warming |
| **Distributed Locks** | Redis-based locks for cron job deduplication |

---

## 3. Technology Stack

### Backend

| Component | Technology | Version |
|---|---|---|
| Runtime | Node.js | 22+ |
| Framework | Fastify | 5.2.0 |
| Database | PostgreSQL via Supabase | — |
| ORM | Prisma | 5.22.0 |
| Auth Provider | Supabase Auth | ES256 JWT + JWKS |
| Token Validation | jose + jwks-rsa | 6.2.3, 4.1.0 |
| Validation | Zod | 3.23.8 |
| Email | Nodemailer | 8.0.7 |
| Realtime | Socket.io | 4.8.3 |
| Redis Adapter | @socket.io/redis-adapter | 8.3.0 |
| Redis Client | ioredis | 5.10.1 |
| Background Jobs | BullMQ | 5.76.6 |
| Cron Jobs | node-cron | 3.0.3 |
| Metrics | prom-client | 15.1.3 |
| Security | @fastify/helmet, @fastify/cors, @fastify/rate-limit | — |
| Compression | @fastify/compress | — |
| Process Mgr | tsx watch (dev) | — |
| Build validation | TypeScript | 5.7.0 |
| Automated tests | No root/backend test script currently configured | — |
| TypeScript | TypeScript | 5.7.0 |

### Web Frontend

| Component | Technology | Version |
|---|---|---|
| Framework | Next.js | 15.x (App Router) |
| React | React | 19.2.4 |
| Routing | Next.js App Router | — |
| HTTP Client | Fetch API | — |
| Auth | Supabase SSR + JS SDK | 0.12.7, 2.119.2 |
| State Management | React Query (TanStack Query) | 5.100.1 |
| Realtime | Socket.io Client | 4.8.3 |
| Notifications | Sonner | 2.0.7 |
| Date Utilities | date-fns | 4.1.0 |
| Styling | Tailwind CSS v4 | — |
| TypeScript | TypeScript | 5.x |

### Mobile App

| Component | Technology | Version |
|---|---|---|
| Framework | React Native | 0.76.5 |
| Platform | Expo | SDK 52.0.11 |
| Navigation | Expo Router | 4.0.9 |
| HTTP Client | Fetch API | — |
| Auth | Supabase JS SDK | 2.46.1 |
| State Management | React Query (TanStack Query) | 5.62.2 |
| Realtime | Socket.io Client | 4.8.3 |
| Storage | AsyncStorage | 2.1.0 |
| Secure Storage | expo-secure-store | 14.0.0 |
| TypeScript | TypeScript | 5.3.3 |

### Tablet App

| Component | Technology | Version |
|---|---|---|
| Framework | React Native | 0.76.5 |
| Platform | Expo | SDK 52.0.11 |
| Navigation | Expo Router | 4.0.9 |
| HTTP Client | Fetch API | — |
| Auth | Supabase JS SDK | 2.46.1 |
| State Management | React Query (TanStack Query) | 5.62.2 |
| Realtime | Socket.io Client | 4.8.3 |
| TypeScript | TypeScript | 5.3.3 |

### Infrastructure

| Component | Technology |
|---|---|
| Local development | Root npm scripts; API and web run as separate Node.js processes |
| Database and authentication | Supabase PostgreSQL and Supabase Auth |
| Cache / Realtime adapter / Queues | Optional Redis, when configured |
| Metrics | API exposes a Prometheus-compatible `/metrics` endpoint |

---

## 4. Project Structure

```
RestauPOS/
├── backend/
│   ├── prisma/                 # Prisma schema, SQL migrations, and seed
│   ├── src/
│   │   ├── common/             # Auth, tenant guards, errors, ledger, utilities
│   │   ├── orders/             # Orders, kitchen batches, billing, stock deduction
│   │   ├── inventory/          # Raw batches, direct-use stock, processing, logs
│   │   ├── tables/             # Table management and Owner-table designation
│   │   ├── menu/               # Menu management
│   │   ├── reports/            # Reports and analytics
│   │   ├── audit/              # Audit log API
│   │   └── server.ts           # Fastify API entry point
│   └── package.json
├── web/
│   ├── src/app/(app)/          # Authenticated dashboard pages
│   ├── src/components/         # Shared UI and POS components
│   ├── src/context/            # Auth, restaurant, and socket providers
│   ├── src/hooks/              # API and React Query hooks
│   └── package.json
├── mobile/                     # Separate mobile app
├── tab/                        # Separate tablet app
├── docs/                       # Developer, architecture, and deployment guides
├── scripts/setup-env.mjs       # Generates web/.env.local from root .env
├── .env.example
├── package.json                # Root development, database, and build scripts
└── README.md
```

---

## 5. Backend Deep Dive

### 5.1 Entry Points

#### [server.ts](backend/src/server.ts)

The application entry point:

1. Loads `.env` via `dotenv`
2. Initializes Prisma client and connects to PostgreSQL
3. Creates Fastify instance with configuration
4. Registers plugins (helmet, cors, rate-limit, compression)
5. Registers all route modules
6. Sets up Socket.io server with optional Redis adapter
7. Initializes BullMQ workers for background jobs
8. Starts cron jobs for salary alerts and other scheduled tasks
9. Listens on `process.env.PORT` (default `3000`)
10. Registers graceful shutdown handlers

### 5.2 Domain Modules

The backend is organized by domain modules, each containing:
- Routes (Fastify route definitions)
- Controllers (Request handlers)
- Services (Business logic)
- Validation schemas (Zod)

| Module | Purpose |
|---|---|
| **orders** | Order lifecycle, inventory deduction, status updates |
| **inventory** | Raw/usable inventory management, stock adjustments |
| **recipes** | Menu item to ingredient mappings |
| **reports** | Analytics, AI narrative generation, caching |
| **closing** | Daily closing, reconciliation, cash management |
| **staff** | Staff records, salary schedules, alerts |
| **tables** | Table management, status tracking |
| **menu** | Menu CRUD, categories, availability |
| **notifications** | In-app notification feed |
| **audit** | Immutable audit trail |

### 5.3 Common Libraries

| Library | Purpose |
|---|---|
| **common/auth** | Supabase JWT verification via JWKS, role-based authorization |
| **common/errors** | Custom error classes (AppError, ValidationError) |
| **common/ledger** | Double-entry financial ledger operations |
| **common/cron** | Cron job management with distributed locks |
| **lib/redis** | Redis client initialization, connection management |
| **lib/locks** | Distributed lock implementation using Redis |
| **lib/metrics** | Prometheus metrics collection |
| **lib/queue** | BullMQ queue setup and management |

### 5.4 Key Services

| Service | Functions | Key Logic |
|---|---|---|
| **Inventory Service** | Raw→usable conversion, stock deduction, snapshot-based restore | SERIALIZABLE transactions for atomic stock operations. Cancellation restores from immutable snapshot. |
| **Report Service** | Generate reports, AI narrative, caching | Redis-backed cache with in-flight coalescing. Optional Claude/Gemini integration for narrative insights. |
| **Email Service** | Send emails via SMTP | Nodemailer with SMTP config. Queued via BullMQ for background processing. |
| **Salary Service** | Calculate salaries, send overdue alerts | Cron-based checks for overdue salary payments. Email notifications. |
| **Ledger Service** | Record financial transactions | Append-only double-entry ledger. Immutable transaction records. |

### 5.5 Background Workers

| Worker | Purpose |
|---|---|
| **Email Worker** | Processes email queue from BullMQ |
| **Report Worker** | Pre-warms reports, handles AI narrative generation |

Workers gracefully fall back to inline execution when Redis is unavailable.

### 5.6 Realtime (Socket.io)

- **Rooms**: Clients join restaurant-specific rooms (`restaurant:{id}`)
- **Events**: `order:created`, `order:updated`, `table:updated`, `inventory:alert`
- **Redis Adapter**: Enables horizontal scaling across multiple backend instances
- **Graceful Degradation**: Falls back to memory adapter if Redis unavailable

### 5.7 Database (Prisma)

- **ORM**: Prisma v5 with PostgreSQL 16
- **Migrations**: Version-controlled schema changes in `prisma/migrations/`
- **Seed**: Demo data script (`prisma/seed.ts`) creates "Spice Garden" restaurant
- **Studio**: `npm run db:studio` for database GUI

### 5.8 Validation

- **Schema Validation**: Zod schemas for type-safe validation
- **Request Validation**: Fastify hooks validate incoming requests against Zod schemas
- **Response Validation**: Typed responses using TypeScript interfaces

---

## 6. Database Schema Reference

### Entity Relationship Diagram

```mermaid
erDiagram
    RESTAURANT ||--o{ STAFF : employs
    RESTAURANT ||--o{ MENU_CATEGORY : has
    RESTAURANT ||--o{ MENU_ITEM : offers
    RESTAURANT ||--o{ TABLE : contains
    RESTAURANT ||--o{ ORDER : receives
    RESTAURANT ||--o{ INVENTORY_ITEM : tracks
    RESTAURANT ||--o{ RECIPE : defines
    RESTAURANT ||--o{ LEDGER_ENTRY : records
    RESTAURANT ||--o{ DAILY_CLOSING : performs
    RESTAURANT ||--o{ NOTIFICATION : sends
    RESTAURANT ||--o{ AUDIT_LOG : tracks
    MENU_CATEGORY ||--o{ MENU_ITEM : groups
    MENU_ITEM ||--o{ RECIPE : has
    RECIPE ||--o{ RECIPE_ITEM : contains
    RECIPE_ITEM }o--|| INVENTORY_ITEM : references
    TABLE ||--o| ORDER : "current order"
    ORDER }o--|| TABLE : "dine-in at"
    ORDER }o--|| STAFF : "created by"
    ORDER ||--o{ ORDER_ITEM : contains
    ORDER_ITEM }o--|| MENU_ITEM : references
```

### Complete Schema Definitions

#### Restaurant
```prisma
model Restaurant {
  id           String   @id @default(uuid())
  name         String
  address      String?
  phone        String?
  email        String?
  currency     String   @default("USD")
  taxRate      Decimal  @default(0.05) @db.Decimal(5, 4)
  taxInclusive Boolean  @default(false)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  users     RestaurantUser[]
  menuItems MenuItem[]
  orders    Order[]
  tables    Table[]
}
```

#### User (Supabase Auth)
```prisma
model User {
  id        String   @id // Supabase Auth UUID
  email     String   @unique
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  restaurants   RestaurantUser[]
  notifications Notification[]
}
```

#### RestaurantUser (User-Restaurant mapping with role)
```prisma
model RestaurantUser {
  id           String   @id @default(uuid())
  restaurantId String
  userId       String
  role         UserRole // enum: owner, manager, waiter, kitchen
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  restaurant Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  user       User       @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([restaurantId, userId])
}
```

#### MenuItem
```prisma
model MenuItem {
  id           String   @id @default(uuid())
  restaurantId String
  name         String
  description  String?
  price        Decimal  @db.Decimal(10, 2)
  category     String?
  tag          FoodTag  @default(veg) // enum: veg, nonveg, vegan
  isAvailable  Boolean  @default(true)
  isDeleted    Boolean  @default(false)
  sortOrder    Int      @default(0)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  restaurant Restaurant  @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  orderItems OrderItem[]
  recipes    Recipe[]
}
```

#### Table
```prisma
model Table {
  id           String   @id @default(uuid())
  restaurantId String
  name         String
  capacity     Int      @default(2)
  isOwnerTable Boolean  @default(false)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  restaurant   Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)

  @@unique([restaurantId, name])
}
```

#### Order
```prisma
model Order {
  id              String        @id @default(uuid())
  restaurantId    String
  tableNumber     String?
  status          OrderStatus   @default(pending) // enum: pending, confirmed, preparing, ready, delivered, cancelled
  paymentStatus   PaymentStatus @default(unpaid) // enum: unpaid, paid, refunded
  isOwnerTable    Boolean       @default(false) // snapshot from the table when order is created
  subtotal        Decimal       @db.Decimal(10, 2)
  tax             Decimal       @default(0) @db.Decimal(10, 2)
  total           Decimal       @db.Decimal(10, 2)
  discountPercent Decimal       @default(0) @db.Decimal(5, 2)
  discountAmount  Decimal       @default(0) @db.Decimal(10, 2)
  billGeneratedAt DateTime?
  notes           String?
  createdBy       String
  idempotencyKey  String?       @unique
  paidAt          DateTime?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  restaurant      Restaurant            @relation(fields: [restaurantId], references: [id], onDelete: Restrict)
  items           OrderItem[]
  batches         OrderBatch[]
  inventoryUsages OrderInventoryUsage[]
}
```

#### OrderItem (immutable snapshot)
```prisma
model OrderItem {
  id           String   @id @default(uuid())
  orderId      String
  orderBatchId String?
  menuItemId   String
  restaurantId String
  name         String   // snapshot
  unitPrice    Decimal  @db.Decimal(10, 2) // snapshot
  quantity     Int
  subtotal     Decimal  @db.Decimal(10, 2)
  notes        String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  order    Order       @relation(fields: [orderId], references: [id], onDelete: Cascade)
  batch    OrderBatch? @relation(fields: [orderBatchId], references: [id])
  menuItem MenuItem    @relation(fields: [menuItemId], references: [id], onDelete: Restrict)
}
```

#### InventoryItem
```prisma
model InventoryItem {
  id           String        @id @default(uuid())
  restaurantId String
  name         String
  unit         InventoryUnit // enum: kg, gm, litre, ml, pcs
  requiresProcessing Boolean @default(true) // false sends purchases directly to usable stock
  isActive     Boolean       @default(true)
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  rawBatches            InventoryBatch[]
  netInventory          NetInventory[]
  processingLogsAsInput ProcessingLog[]
  wastageLogs           WastageLog[]
  adjustments           InventoryAdjustment[]
  recipes               Recipe[]
  dailyClosings         DailyClosing[]
  orderUsages           OrderInventoryUsage[]

  @@unique([restaurantId, name])
}
```

#### InventoryBatch (raw inventory)
```prisma
model InventoryBatch {
  id                   String   @id @default(uuid())
  restaurantId         String
  itemId               String
  quantityPurchased    Decimal  @db.Decimal(12, 4)
  quantityRemaining    Decimal  @default(0) @db.Decimal(12, 4)
  purchasePricePerUnit Decimal? @db.Decimal(10, 4) // nullable when purchase cost is not recorded
  totalCost            Decimal  @db.Decimal(12, 2)
  supplierName         String?
  purchaseDate         DateTime
  idempotencyKey       String?  @unique
  createdAt            DateTime @default(now())

  item           InventoryItem  @relation(fields: [itemId], references: [id], onDelete: Restrict)
  processingLogs ProcessingLog[]
}
```

Inventory purchases use `requiresProcessing` to select the stock path. It defaults to `true`; owner and manager actions can change the setting. Purchases for items that require processing create raw batches. Direct-use purchases increment `NetInventory` immediately. If `purchasePricePerUnit` is omitted, the stored unit price is `null`, total cost is zero, and no purchase-cost ledger entry is written.

Order rows snapshot `Table.isOwnerTable` at creation. Regular bill discounts are persisted on the order; generating an Owner-table bill enforces a 100% discount and marks the zero-total order paid. Bill generation does not perform inventory deduction; existing order creation and item-update flows remain responsible for stock usage.

#### NetInventory (usable stock)
```prisma
model NetInventory {
  id                String   @id @default(uuid())
  restaurantId      String
  itemId            String
  quantityAvailable Decimal  @default(0) @db.Decimal(12, 4)
  updatedAt         DateTime @updatedAt

  item InventoryItem @relation(fields: [itemId], references: [id], onDelete: Restrict)

  @@unique([restaurantId, itemId])
}
```

#### Recipe (menu item → ingredient mapping)
```prisma
model Recipe {
  id                      String   @id @default(uuid())
  restaurantId            String
  menuItemId              String
  inventoryItemId         String
  quantityRequiredPerUnit Decimal  @db.Decimal(12, 4)
  createdAt               DateTime @default(now())
  updatedAt               DateTime @updatedAt

  menuItem      MenuItem      @relation(fields: [menuItemId], references: [id], onDelete: Cascade)
  inventoryItem InventoryItem @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)

  @@unique([restaurantId, menuItemId, inventoryItemId])
}
```

#### Staff
```prisma
model Staff {
  id           String    @id @default(uuid())
  restaurantId String
  name         String
  email        String
  role         StaffRole // enum: kitchen_staff, management_staff, customer_service_staff, security_personnel, cleaning_staff
  joiningDate  DateTime  @db.Date
  baseSalary   Decimal   @db.Decimal(12, 2)
  salaryDueDay Int       // 1–31
  isActive     Boolean   @default(true)
  deletedAt    DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  salaryRecords SalaryRecord[]

  @@unique([restaurantId, email])
}
```

#### SalaryRecord
```prisma
model SalaryRecord {
  id           String       @id @default(uuid())
  restaurantId String
  staffId      String
  salaryMonth  String       // YYYY-MM
  staffName    String?
  staffEmail   String?
  staffRole    StaffRole?
  baseAmount   Decimal      @db.Decimal(12, 2)
  adjustments  Json         @default("[]")
  finalAmount  Decimal      @db.Decimal(12, 2)
  dueDate      DateTime     @db.Date
  status       SalaryStatus @default(pending) // enum: pending, paid
  paidAt       DateTime?
  paidBy       String?
  feedback     String?
  operationId  String
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt

  staff Staff @relation(fields: [staffId], references: [id], onDelete: Cascade)

  @@unique([staffId, salaryMonth])
}
```

#### DailyClosing
```prisma
model DailyClosing {
  id                String   @id @default(uuid())
  restaurantId      String
  itemId            String
  closingSessionId  String?
  closingDate       DateTime @db.Date
  expectedQuantity  Decimal  @db.Decimal(12, 4)
  actualQuantity    Decimal  @db.Decimal(12, 4)
  varianceQuantity  Decimal  @db.Decimal(12, 4)
  variancePercent   Decimal  @default(0) @db.Decimal(7, 4)
  varianceNote      String?
  recordedBy        String
  adjustmentApplied Boolean  @default(false)
  createdAt         DateTime @default(now())

  item           InventoryItem   @relation(fields: [itemId], references: [id], onDelete: Restrict)
  closingSession ClosingSession? @relation(fields: [closingSessionId], references: [id])

  @@unique([restaurantId, itemId, closingDate])
}
```

#### FinancialLedger
```prisma
model FinancialLedger {
  id            String          @id @default(uuid())
  restaurantId  String
  type          LedgerType     // enum: ORDER_REVENUE, INVENTORY_PURCHASE, SALARY_PAYMENT, REFUND, etc.
  direction     LedgerDirection // enum: IN, OUT, NEUTRAL
  amount        Decimal         @db.Decimal(12, 2)
  description   String
  referenceId   String
  referenceType String
  performedBy   String
  metadata      Json
  createdAt     DateTime        @default(now())
}
```

#### AuditLog
```prisma
model AuditLog {
  id           String          @id @default(uuid())
  restaurantId String
  actionType   AuditActionType // enum: ORDER_CREATED, ORDER_CANCELLED, RAW_INVENTORY_ADDED, etc.
  entityType   String
  entityId     String
  performedBy  String
  operationId  String // groups all rows from one logical operation
  metadata     Json
  createdAt    DateTime        @default(now())
}
```

#### Notification
```prisma
model Notification {
  id           String           @id @default(uuid())
  userId       String
  restaurantId String
  title        String
  message      String
  type         NotificationType // enum: salary_due, salary_overdue, salary_paid
  isRead       Boolean          @default(false)
  createdAt    DateTime         @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

---

## 7. API Reference (All Endpoints)

> Restaurant endpoints are REST APIs served by Fastify under `/api/v1`; health and metrics use root paths. Protected routes require a Supabase JWT in the `Authorization: Bearer <JWT>` header. `:rid` is the restaurant ID.

### 7.1 Health Check

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | ❌ | Returns `{ status: 'ok', timestamp, uptime, environment, database: 'connected' }` |
| `GET` | `/metrics` | ❌ | Prometheus metrics endpoint |

### 7.2 Authentication

Authentication is handled by Supabase Auth. The backend validates JWT tokens via JWKS.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/auth/me` | ✅ | Get current user profile and restaurant memberships |

### 7.3 Restaurants

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants` | ✅ | owner, manager | Get user's restaurants |
| `GET` | `/restaurants/:id` | ✅ | owner, manager | Get single restaurant |
| `PUT` | `/restaurants/:id` | ✅ | owner | Update restaurant |

### 7.4 Menu Items

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/menu` | ✅ | all | List menu items |
| `POST` | `/restaurants/:rid/menu` | ✅ | owner, manager | Create menu item |
| `GET` | `/restaurants/:rid/menu/:id` | ✅ | all | Get single item |
| `PUT` | `/restaurants/:rid/menu/:id` | ✅ | owner, manager | Update item |
| `DELETE` | `/restaurants/:rid/menu/:id` | ✅ | owner, manager | Soft delete item |
| `PATCH` | `/restaurants/:rid/menu/:id/availability` | ✅ | owner, manager | Toggle availability |

### 7.5 Orders

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/orders` | ✅ | all | List orders (with filter/pagination) |
| `POST` | `/restaurants/:rid/orders` | ✅ | owner, manager, waiter | Create order (idempotent) |
| `GET` | `/restaurants/:rid/orders/:id` | ✅ | all | Get single order |
| `PATCH` | `/restaurants/:rid/orders/:id/status` | ✅ | all | Update order status |
| `PATCH` | `/restaurants/:rid/orders/:id/cancel` | ✅ | owner, manager, kitchen | Cancel order |
| `PATCH` | `/restaurants/:rid/orders/:id/payment` | ✅ | owner, manager | Update payment status |
| `POST` | `/restaurants/:rid/orders/:id/bill` | ✅ | owner, manager | Generate bill; optional `discountPercent` from 0 to 100 |
| `POST` | `/restaurants/:rid/orders/:id/items` | ✅ | owner, manager, waiter | Add items |
| `PATCH` | `/restaurants/:rid/orders/:id/items/:itemId` | ✅ | owner, manager, waiter | Update item quantity |
| `DELETE` | `/restaurants/:rid/orders/:id/items/:itemId` | ✅ | owner, manager, waiter | Remove item |
| `PATCH` | `/restaurants/:rid/orders/:id/batches/:batchId/status` | ✅ | all | Update kitchen batch status |
| `PATCH` | `/restaurants/:rid/orders/:id/batches/:batchId/cancel` | ✅ | owner, manager, kitchen | Cancel kitchen batch |

Bill discounts are percentage-based and applied before tax; they do not modify menu item prices. Owner-table orders always use a 100% discount regardless of the request body and can be billed only after kitchen batches are ready. The generated bill is saved and settled at zero. If order items change, saved bill totals and discount state are cleared and the bill must be generated again.

### 7.6 Tables

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/tables` | ✅ | all | List tables |
| `POST` | `/restaurants/:rid/tables` | ✅ | owner, manager | Create table; optional `isOwnerTable` |
| `PATCH` | `/restaurants/:rid/tables/:id` | ✅ | owner, manager | Update table, including Owner-table designation |
| `DELETE` | `/restaurants/:rid/tables/:id` | ✅ | owner, manager | Delete table |

### 7.7 Inventory

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/inventory/items` | ✅ | all | List inventory items |
| `POST` | `/restaurants/:rid/inventory/items` | ✅ | owner, manager | Create item; `requiresProcessing` defaults to `true` |
| `PATCH` | `/restaurants/:rid/inventory/items/:itemId` | ✅ | owner, manager | Update item, including processing mode |
| `PATCH` | `/restaurants/:rid/inventory/items/:itemId/deactivate` | ✅ | owner, manager | Deactivate item |
| `POST` | `/restaurants/:rid/inventory/purchase` | ✅ | owner, manager | Purchase inventory; optional `purchasePricePerUnit` |
| `GET` | `/restaurants/:rid/inventory/batches` | ✅ | owner, manager, kitchen | List raw batches |
| `POST` | `/restaurants/:rid/inventory/process` | ✅ | owner, manager, kitchen | Process raw batch into usable stock |
| `POST` | `/restaurants/:rid/inventory/adjust` | ✅ | owner, manager | Manual stock adjustment |
| `GET` | `/restaurants/:rid/inventory/net` | ✅ | all | Get usable stock levels |
| `GET` | `/restaurants/:rid/inventory/logs` | ✅ | owner, manager | Query inventory logs |
| `GET` | `/restaurants/:rid/inventory/analytics/wastage` | ✅ | owner, manager | Wastage analytics |
| `GET` | `/restaurants/:rid/inventory/validate/:itemId` | ✅ | owner, manager | Check inventory invariants |

### 7.8 Staff & Salary

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/staff` | ✅ | owner, manager | List staff |
| `POST` | `/restaurants/:rid/staff` | ✅ | owner | Create staff member |
| `GET` | `/restaurants/:rid/staff/:id` | ✅ | owner, manager | Get staff member |
| `PUT` | `/restaurants/:rid/staff/:id` | ✅ | owner | Update staff member |
| `DELETE` | `/restaurants/:rid/staff/:id` | ✅ | owner | Soft delete staff member |
| `GET` | `/restaurants/:rid/salaries` | ✅ | owner, manager | List salary records |
| `GET` | `/restaurants/:rid/salaries/:month` | ✅ | owner, manager | Get salary records for month |
| `POST` | `/restaurants/:rid/salaries/:id/adjust` | ✅ | owner | Add salary adjustment |
| `POST` | `/restaurants/:rid/salaries/:id/pay` | ✅ | owner | Mark salary as paid |

### 7.9 Daily Closing

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/closing/sessions` | ✅ | owner, manager | List closing sessions |
| `POST` | `/restaurants/:rid/closing/sessions` | ✅ | owner, manager | Create closing session |
| `GET` | `/restaurants/:rid/closing/sessions/:date` | ✅ | owner, manager | Get closing session for date |
| `POST` | `/restaurants/:rid/closing/sessions/:id/finalize` | ✅ | owner, manager | Finalize closing session |

### 7.10 Reports & Analytics

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/restaurants/:rid/reports/30-day` | ✅ | Generate 30-day financial + inventory report |
| `GET` | `/restaurants/:rid/reports/30-day/narrative` | ✅ | Get AI narrative for report (optional) |
| `GET` | `/restaurants/:rid/analytics/overview` | ✅ | Analytics overview metrics |

### 7.11 Notifications

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/notifications` | ✅ | Get user's notifications |
| `PATCH` | `/notifications/:id/read` | ✅ | Mark notification as read |

### 7.12 Audit Logs

| Method | Endpoint | Auth | Roles | Description |
|---|---|---|---|---|
| `GET` | `/restaurants/:rid/audit` | ✅ | owner, manager | Query audit logs |

---

## 8. Web Frontend Deep Dive

### 8.1 App Structure & Routing

The web app uses **Next.js 15 with App Router**:

```mermaid
graph TD
    A["web/src/app/layout.tsx"] --> B["AuthProvider"]
    B --> C["RestaurantProvider"]
    C --> D["SocketProvider"]
    D --> E["Children"]
    E --> F["web/src/app/(app)/page.tsx - Dashboard"]
    E --> G["web/src/app/(app)/orders/"]
    E --> H["web/src/app/(app)/menu/"]
    E --> I["web/src/app/(app)/inventory/"]
    E --> J["web/src/app/(app)/tables/"]
    E --> K["web/src/app/(app)/staff/"]
    E --> L["web/src/app/(app)/reports/"]
    E --> M["web/src/app/(app)/closing/"]
```

### 8.2 Design System

The web app uses **Tailwind CSS v4** for styling:

- **Primary Color**: Orange accent (`#FF6B35`)
- **Dark Theme**: Dark backgrounds with high contrast text
- **Components**: Custom UI components in `src/components/`
- **Responsive**: Mobile-first responsive design

### 8.3 State Management

**Auth Provider** (`src/context/AuthContext.tsx`):
- Manages Supabase auth session
- Handles login/logout via Supabase client
- Manages restaurant selection for multi-restaurant users
- Persists session using Supabase SSR

**Restaurant Provider** (`src/context/RestaurantContext.tsx`):
- Manages current restaurant state
- Provides restaurant data to all components
- Handles restaurant switching

**Socket Provider** (`src/context/SocketContext.tsx`):
- Manages Socket.io connection
- Joins restaurant-specific room
- Provides realtime event callbacks

**React Query** (TanStack Query):
- Server state management for API data
- Automatic caching and refetching
- Optimistic updates for mutations

### 8.4 Custom Hooks

**`useRestaurant()`** — Access current restaurant context

**`useSocket()`** — Access Socket.io connection and events

**`useApi()`** — Generic API hook with React Query

### 8.5 Pages Overview

| Page | Key Features |
|---|---|
| **Dashboard** | Stat cards, revenue chart, recent orders, popular items. Realtime updates via Socket.io. |
| **POS (Take Order)** | Table selection, menu browsing, cart management, order creation with idempotency, and recipe-based stock limits. Menu items are marked out of stock when any recipe ingredient cannot cover one serving; the menu API also reports the maximum currently available servings. |
| **KDS (Kitchen Display)** | Realtime order display, status updates, batch management. |
| **Bill Tables** | Table billing, payment processing, receipt generation. |
| **Menu** | Menu item CRUD, categories, availability toggles, recipe management. |
| **Inventory** | Raw inventory management, processing, net inventory, stock adjustments, recipes. |
| **Tables** | Table management, status tracking, layout view. |
| **Staff** | Staff records, salary management, role assignments. |
| **Salary** | Salary records, adjustments, payment tracking, overdue alerts. |
| **Daily Closing** | Inventory reconciliation, cash closing, variance tracking. |
| **Reports** | 30-day financial + inventory reports, AI narrative insights. |
| **Audit Logs** | Immutable audit trail viewer with filtering. |
| **Notifications** | In-app notification feed. |

### 8.6 Local Development

Run `npm run dev` from the repository root to start the API and web app together. Use `npm run build` to build both; this repository does not currently include a web Dockerfile.

---

## 9. Mobile App Deep Dive

### 9.1 App Architecture

The mobile app uses **Expo SDK 52 with Expo Router v4**:

```mermaid
graph TD
    A["app/_layout.tsx"] --> B["AuthProvider"]
    B --> C["RestaurantProvider"]
    C --> D["SocketProvider"]
    D --> E["(auth) group"]
    D --> F["(tabs) group"]
    E --> G["app/(auth)/login"]
    F --> H["app/(tabs)/index - Dashboard"]
    F --> I["app/(tabs)/orders"]
    F --> J["app/(tabs)/menu"]
    F --> K["app/(tabs)/tables"]
    F --> L["app/(tabs)/profile"]
```

### 9.2 Design System

- **Primary**: `#FF6B35` (orange) — consistent with web
- **Dark background**: `#0A0A0A`
- **Card background**: `#1A1A1A`
- **Spacing**: Consistent spacing scale
- **Typography**: System fonts with readable sizes

### 9.3 Context Providers

**Auth Provider**: Supabase auth via `@supabase/supabase-js`. Session persistence with `expo-secure-store`.

**Restaurant Provider**: Manages current restaurant state and data fetching.

**Socket Provider**: Socket.io client for realtime updates.

### 9.4 Screens

| Screen | Purpose |
|---|---|
| **Login** | Supabase email/password login. Restaurant selection for multi-restaurant users. |
| **Dashboard** | Summary cards, recent orders, popular items. Pull-to-refresh. |
| **Orders** | Order list with status filters. Order details view. Status update actions. |
| **Menu** | Menu browsing, category filter, item details. |
| **Tables** | Table grid with status indicators. Table selection for orders. |
| **Profile** | User profile, restaurant info, logout. |

### 9.5 API Service

- Base URL: Configured via `EXPO_PUBLIC_API_URL` environment variable
- Shared Fetch helper attaches a cached Supabase access token, applies a request timeout, and normalizes errors
- React Query for data fetching and caching
- Socket.io client for realtime updates

> [!NOTE]
> Set `EXPO_PUBLIC_API_URL` to your backend URL. For physical device testing, use your machine's LAN IP.

---

## 10. Tablet App Deep Dive

### 10.1 Purpose

The tablet app is a **kitchen display system (KDS) and manager dashboard**. It is deployed on tablets in the kitchen and manager's office.

### 10.2 Flow

```mermaid
graph LR
    A["Login"] --> B["KDS Board"]
    A --> C["Manager Dashboard"]
    B --> D["Order Cards"]
    B --> E["Status Updates"]
    C --> F["Analytics"]
    C --> G["Billing"]
```

### 10.3 Configuration

- Base URL: Configured via `EXPO_PUBLIC_API_URL` environment variable
- Supabase auth for login
- Restaurant selection for multi-restaurant users

### 10.4 Key Features

- **KDS Board**: Realtime order display with status cards
- **Order Management**: Status updates, item-level status tracking
- **Batch Management**: Group orders for kitchen efficiency
- **Manager Dashboard**: Revenue overview, order stats, table status
- **Billing**: Table billing, payment processing
- **Realtime Updates**: Socket.io for instant order status changes
- **Landscape Optimization**: Designed for tablet landscape orientation

---

## 11. Authentication & Authorization

### 11.1 Authentication Flow

```mermaid
sequenceDiagram
    participant Client as Web/Mobile Client
    participant Supabase as Supabase Auth
    participant Backend as Fastify API
    participant DB as PostgreSQL

    Note over Client,DB: User Registration
    Client->>Supabase: signUp(email, password)
    Supabase-->>Client: User + Session
    Client->>Backend: Create restaurant via API
    Backend->>DB: Create Restaurant + RestaurantUser mapping
    Backend-->>Client: Success

    Note over Client,DB: User Login
    Client->>Supabase: signIn(email, password)
    Supabase-->>Client: Session + Access Token (JWT)
    Client->>Backend: API call with Authorization: Bearer <JWT>
    Backend->>Supabase: Verify JWT via JWKS endpoint
    Supabase-->>Backend: Token valid + user claims
    Backend->>DB: Query RestaurantUser by userId
    Backend->>Backend: Attach req.user + req.restaurantRole
    Backend-->>Client: Response data

    Note over Client,DB: Authenticated API Call
    Client->>Backend: GET /api/... [Authorization: Bearer JWT]
    Backend->>Backend: Verify JWT signature via JWKS
    Backend->>Backend: Extract userId from token
    Backend->>DB: Get user's restaurant role
    Backend->>Backend: Check role-based authorization
    Backend-->>Client: Response data
```

### 11.2 Supabase JWT Payload

**Access Token (JWT)**:
```json
{
  "aud": "authenticated",
  "exp": 1234567890,
  "sub": "user_uuid",
  "email": "user@example.com",
  "role": "authenticated",
  "iat": 1234567890
}
```

- Signed by Supabase with ES256 algorithm
- Verified via JWKS endpoint (no secret key needed)
- Backend extracts `sub` (user UUID) to query restaurant role

### 11.3 Role-Based Access Control

| Role | Menu | Orders | Tables | Billing | Reports | Staff | Inventory | Closing |
|---|---|---|---|---|---|---|---|---|
| **owner** | ✅ Full | ✅ Full | ✅ Full | ✅ Generate bills and discounts | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **manager** | ✅ Full | ✅ Full | ✅ Full | ✅ Generate bills and discounts | ✅ View | ✅ Full (except delete) | ✅ Full | ✅ Full |
| **waiter** | ✅ View | ✅ Create/View/Update | ✅ View/Update status | ❌ | ❌ | ❌ | ❌ | ❌ |
| **kitchen** | ❌ | ✅ View/Update item status | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

Only owners and managers can change an inventory item's processing mode or designate the Owner table. The backend enforces these restrictions; there can be only one Owner table per restaurant. Order records retain their Owner-table flag as a snapshot, so changing a table designation does not change existing orders.

### 11.4 Multi-Tenant Isolation

- Each user can belong to multiple restaurants via `RestaurantUser` junction table
- Each restaurant has isolated data (restaurantId foreign key on all tables)
- Backend queries always filter by `restaurantId` from user's current selection
- Row-level security enforced at application level

---

## 12. DevOps & Infrastructure

### 12.1 Local Runtime

The current local stack is the Next.js web app and Fastify API, started from the repository root with `npm run dev`. The API listens on port `3000`; the web app listens on port `3001`. PostgreSQL and Supabase Auth are external services configured through the root `.env`. Redis is optional and used only when configured.

The repository does not currently include Docker Compose files, Dockerfiles, a Caddyfile, a GitHub Actions workflow, or a monitoring deployment. See [DEPLOY.md](DEPLOY.md) for deployment guidance.

### 12.2 Root npm Scripts

The root `package.json` provides the supported commands for the current web and API applications:

| Command | Description |
|---|---|
| `npm run install:all` | Install root, backend, and web dependencies |
| `npm run dev` | Prepare web environment settings and start API plus web |
| `npm run dev:backend` | Start the API using the root `.env` |
| `npm run dev:web` | Start the web app |
| `npm run db:push` | Push the Prisma schema to the configured database |
| `npm run db:seed` | Seed demo restaurant data |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:reset` | Reset and reseed the demo database; destructive |
| `npm run build` | Build the backend and web app |

---

## 13. Testing

The root, backend, and web packages do not currently define a test or coverage script, and there are no checked-in `api-tests/` or `load-tests/` suites.

Available checks for the current web and API applications:

| Command | What it checks |
|---|---|
| `npm run build` | TypeScript backend build and Next.js production build |
| `npm run lint --prefix web` | ESLint checks for the web app |

Add focused tests and package scripts when introducing behavior that needs automated coverage; do not rely on the legacy test commands or suite names from earlier versions of this guide.

---

## 14. Environment Configuration

### 14.1 Root `.env`

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | ✅ | — | PostgreSQL connection string used by Prisma |
| `SUPABASE_URL` | ✅ | — | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | — | Supabase service-role key for backend admin operations |
| `SUPABASE_ANON_KEY` | ✅ for web | — | Supabase public key used by the web client |
| `PORT` | ❌ | `3000` | API server port |
| `NODE_ENV` | ❌ | `development` | Runtime environment |
| `ALLOWED_ORIGINS` | ❌ | localhost web origins | Comma-separated CORS origins; private LAN web origins on port 3001 are also allowed |
| `REDIS_URL` | ❌ | — | Optional Redis connection |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | ❌ | port `587`; default sender | Optional email transport settings |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` | ❌ | — | Optional AI report providers |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | ❌ | — | Optional OpenTelemetry export endpoint |

Copy `.env.example` to `.env` and configure the required values. `scripts/setup-env.mjs`, run by `npm run dev`, generates `web/.env.local` from `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `PORT`; do not maintain a separate web environment file manually.

The `mobile/` and `tab/` apps are separate projects and are not configured by the root web/API setup script. Use their own project documentation for local configuration.

---

## 15. How to Extend & Upgrade

This section provides a practical guide for developers who want to add features, modify behavior, or upgrade the system.

### 15.1 Adding a New API Resource (End-to-End)

Example: Adding a **Reservations** feature.

**Step 1: Update Prisma Schema** → `backend/prisma/schema.prisma`
```prisma
model Reservation {
  id           String   @id @default(uuid())
  restaurantId String
  customerName String
  customerPhone String
  date         DateTime @db.Date
  time         String
  partySize    Int
  tableId      String?
  status       String   @default("pending")
  notes        String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  restaurant Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  table      Table?     @relation(fields: [tableId], references: [id])

  @@index([restaurantId, date])
}
```

**Step 2: Generate and Apply Migration**
Configure the root `.env` first. Use `npm run db:push` for local schema sync, or follow [Database Migrations](#158-database-migrations) to create and review a versioned SQL migration. Do not apply a migration to production without checking the target database's migration history.

**Step 3: Create Validation Schema** → `backend/src/reservations/validation.ts`
```typescript
import { z } from 'zod';

export const createReservationSchema = z.object({
  customerName: z.string().min(1),
  customerPhone: z.string().min(10),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  partySize: z.number().min(1),
  tableId: z.string().uuid().optional(),
  notes: z.string().optional(),
});
```

**Step 4: Create Controller** → `backend/src/reservations/controller.ts`
```typescript
import { prisma } from '../lib/prisma';
import { createReservationSchema } from './validation';

export async function createReservation(req: FastifyRequest, reply: FastifyReply) {
  const data = createReservationSchema.parse(req.body);
  const reservation = await prisma.reservation.create({
    data: {
      ...data,
      restaurantId: req.restaurantId,
    },
  });
  return reply.status(201).send(reservation);
}
```

**Step 5: Create Routes** → `backend/src/reservations/routes.ts`
```typescript
import { FastifyInstance } from 'fastify';
import { createReservation } from './controller';
import { authorize } from '../common/auth';

export async function reservationRoutes(fastify: FastifyInstance) {
  fastify.post('/', { preHandler: [authorize('owner', 'manager')] }, createReservation);
  // ... other routes
}
```

**Step 6: Mount Routes** → `backend/src/server.ts`
```typescript
import { reservationRoutes } from './reservations/routes';

await fastify.register(reservationRoutes, { prefix: '/restaurants/:restaurantId/reservations' });
```

**Step 7: Add Web Frontend Page** → `web/src/app/reservations/page.tsx`
- Add page component with table/list view + create/edit form
- Add API functions using React Query
- Add link in sidebar navigation

### 15.2 Modifying the Order Flow

The order lifecycle is managed in `backend/src/orders/`:

**Order Status Flow**:
```
pending → confirmed → preparing → ready → delivered → paid
                                                  ↗
pending → cancelled ────────────────────────────────
```

**To add a new status** (e.g., `dispatched` for delivery orders):
1. Add `'dispatched'` to the `OrderStatus` enum in `prisma/schema.prisma`
2. Run migration: `npx prisma migrate dev --name add-dispatched-status`
3. Update order status logic in controller
4. Update frontend status badges and timelines
5. Update Socket.io event emissions

### 15.3 Adding a New User Role

1. Add the role to the `UserRole` enum in `prisma/schema.prisma`
2. Run migration
3. Update `authorize()` calls to include/exclude the new role
4. Update role dropdown in web frontend
5. Update role permissions documentation

### 15.4 Adding Payment Gateway Integration

Currently, payment status is tracked manually. To integrate a gateway:

1. Install SDK: `npm install stripe` (or Razorpay)
2. Create `backend/src/payments/service.ts`
3. Add payment initiation and verification routes
4. Update `Order` model to store transaction details
5. Add payment UI components to frontend
6. Add webhook handler for payment confirmations

### 15.5 Adding Real-Time Events

The system already uses Socket.io. To add new events:

1. Define event in `backend/src/lib/socket.ts`
2. Emit event in controller: `io.to(restaurantId).emit('newEvent', data)`
3. Listen in frontend: `socket.on('newEvent', callback)`
4. Add TypeScript types for event payloads

### 15.6 Adding Image Upload

1. Install: `npm install @aws-sdk/client-s3 multer-s3`
2. Configure S3 bucket and credentials
3. Create upload middleware in `backend/src/lib/upload.ts`
4. Add upload route: `POST /menu/:id/image`
5. Update frontend to use file upload component

### 15.7 Adding Multi-Language Support (i18n)

**Backend**:
1. Install `i18next`
2. Create translation files in `backend/src/locales/`
3. Add middleware to detect `Accept-Language` header
4. Return translated error messages

**Web Frontend**:
1. Install `react-i18next`
2. Create translation files
3. Wrap app with `I18nextProvider`
4. Replace strings with `t('key')` calls

### 15.8 Database Migrations

The backend schema is defined in `backend/prisma/schema.prisma`; SQL migration files live in `backend/prisma/migrations/`.

1. Update `backend/prisma/schema.prisma` and regenerate/check the Prisma client as required.
2. For local development, `npm run db:push` syncs the current schema to the database configured in the root `.env`.
3. For a versioned schema change, create and review a migration under `backend/prisma/migrations/`, then test it against a development database.
4. Apply migrations to a deployed database only after checking that its schema and Prisma migration history are in sync. Some environments may have had additive SQL applied directly, which does not register that migration in `_prisma_migrations`; do not run `migrate deploy` blindly.
5. Never run `npm run db:reset` against a shared or production database; it resets data.

### 15.9 Scaling Considerations

| Area | Current | Recommended for Scale |
|---|---|---|
| **Database** | Single PostgreSQL instance | Managed PostgreSQL (Supabase, RDS) or read replicas |
| **Backend** | Single instance | PM2 cluster mode or Kubernetes deployment |
| **Cache/Locks/Queues** | Redis (optional) | Redis Cluster for high availability |
| **File Storage** | URLs only | AWS S3 / Cloudflare R2 for uploads |
| **CDN** | None | CloudFront / Cloudflare for static assets |
| **Search** | Prisma queries | PostgreSQL full-text search or Elasticsearch |
| **Monitoring** | Prometheus/Grafana | Add APM (Datadog, New Relic) for production |

### 15.10 Upgrading Dependencies

```bash
# Check outdated packages
cd backend && npm outdated
cd web && npm outdated
cd mobile && npx expo install --check

# Update within semver ranges
npm update

# Major version upgrades (review changelogs first!)
npm install package@latest

# Key upgrade considerations:
# - React 19: Review breaking changes
# - Expo SDK: Use `npx expo install --fix` for compatible versions
# - Prisma: Review breaking changes in schema and queries
# - Next.js: Review App Router changes
```

### 15.11 Security Hardening for Production

> [!CAUTION]
> Before deploying to production, address these security items:

1. **Change all secrets**: Supabase keys, database passwords, API keys
2. **Enable PostgreSQL authentication** in production
3. **Set `ALLOWED_ORIGINS`** to the allowed web origins for your deployment
4. **Use environment variables** for all configuration (no hardcoded values)
5. **Terminate TLS at your deployment ingress or reverse proxy**; the local Fastify and Next.js servers do not configure HTTPS themselves
6. **Review rate limits** and tighten for production
7. **Enable Row Level Security (RLS)** in Supabase for additional data protection
8. **Implement proper logging and monitoring**
9. **Regular security audits** and dependency updates
10. **Backup strategy** for PostgreSQL database

### 15.12 AI Features Configuration

The system supports optional AI-powered report narratives:

**Anthropic Claude**:
- Set `ANTHROPIC_API_KEY` environment variable
- Used for generating narrative insights in reports

**Google Gemini**:
- Set `GEMINI_API_KEY` environment variable
- Alternative to Claude for AI narratives

Both are optional - reports work without AI integration.

---

## Quick Reference: Local Development Setup

```bash
# From the repository root
npm run install:all

# Copy .env.example to .env (PowerShell: Copy-Item .env.example .env)
cp .env.example .env
# Configure Supabase and DATABASE_URL in the root .env; see README.md

# Set up a development database, then optionally load demo data
npm run db:push
npm run db:seed

# Start both web and API processes
npm run dev
# Web: http://localhost:3001
# API: http://localhost:3000

# Build both applications
npm run build
```

`npm run dev` prepares `web/.env.local` from the root `.env` before starting the API and web app. The root scripts install and build the backend and web app; they do not install or launch the separate `mobile/` and `tab/` projects. See [README.md](../README.md) for prerequisites, environment variables, LAN access, and demo credentials.

---

> [!NOTE]
> **Existing Documentation References**:
> - [README.md](../README.md) — Project overview and quick start
> - [ARCHITECTURE.md](ARCHITECTURE.md) — System topology, data flows, inventory model, realtime design
> - [DEPLOY.md](DEPLOY.md) — Deployment notes, environment variables, and database guidance
> - [RESILIENCE.md](RESILIENCE.md) — Failure modes, degradation matrix, recovery procedures
> - [SCALABILITY.md](SCALABILITY.md) — Scaling analysis and bottlenecks
> - [mobile/README.md](../mobile/README.md) — Separate mobile project documentation
> - [tab/README.md](../tab/README.md) — Separate tablet project documentation

---

*This guide reflects the current Fastify API and Next.js web application; mobile and tablet projects are documented separately.*
