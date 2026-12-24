-- Restaurant OS — full schema initialisation
-- Generated from schema.prisma (Prisma 5.22, PostgreSQL provider)
--
-- For EXISTING databases that already have this schema:
--   npx prisma migrate resolve --applied 20250510000001_init
-- Then run:
--   npx prisma migrate deploy  (applies only 20250510000002_add_order_paid_at)
--
-- For FRESH databases (CI, staging, new dev envs):
--   npx prisma migrate deploy  (applies both migrations in order)

-- ─── ENUMS ───────────────────────────────────────────────────────────────────

CREATE TYPE "UserRole" AS ENUM ('owner', 'manager', 'waiter', 'kitchen');

CREATE TYPE "OrderStatus" AS ENUM ('pending', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled');

CREATE TYPE "PaymentStatus" AS ENUM ('unpaid', 'paid', 'refunded');

-- All 5 values present from day 1 — subsumes the loose add_batch_statuses.sql patch
CREATE TYPE "OrderBatchStatus" AS ENUM ('placed', 'confirmed', 'preparing', 'ready', 'delivered');

CREATE TYPE "FoodTag" AS ENUM ('veg', 'nonveg', 'vegan');

CREATE TYPE "InventoryUnit" AS ENUM ('kg', 'gm', 'litre', 'ml', 'pcs');

CREATE TYPE "WastageReason" AS ENUM ('processing_loss', 'spoilage', 'manual');

CREATE TYPE "AdjustmentReason" AS ENUM ('manual_correction', 'spoilage', 'stock_check');

CREATE TYPE "AuditActionType" AS ENUM (
    'PURCHASE', 'PROCESS', 'ADJUSTMENT', 'NET_DEDUCTION', 'ORDER_DEDUCTION',
    'ORDER_RESTORE', 'CLOSING', 'CLOSING_ADJUSTMENT',
    'ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_STATUS_CHANGED', 'PAYMENT_STATUS_CHANGED', 'ORDER_CANCELLED',
    'RAW_INVENTORY_ADDED', 'INVENTORY_PROCESSING', 'INVENTORY_SPOILAGE',
    'INVENTORY_RECONCILIATION', 'CASH_RECONCILIATION',
    'REPORT_GENERATED'
);

CREATE TYPE "LedgerDirection" AS ENUM ('IN', 'OUT', 'NEUTRAL');

CREATE TYPE "LedgerType" AS ENUM (
    'ORDER_REVENUE', 'INVENTORY_PURCHASE', 'SALARY_PAYMENT', 'REFUND',
    'POSITIVE_CLOSING_ADJUSTMENT', 'NEGATIVE_CLOSING_ADJUSTMENT',
    'MANUAL_EXPENSE', 'BONUS_PAYMENT', 'PENALTY_DEDUCTION'
);

CREATE TYPE "StaffRole" AS ENUM (
    'kitchen_staff', 'management_staff', 'customer_service_staff',
    'security_personnel', 'cleaning_staff'
);

CREATE TYPE "SalaryStatus" AS ENUM ('pending', 'paid');

CREATE TYPE "NotificationType" AS ENUM ('salary_due', 'salary_overdue', 'salary_paid');

-- ─── TABLES (ordered by FK dependency) ───────────────────────────────────────

-- CreateTable
CREATE TABLE "restaurants" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "tax_rate" DECIMAL(5,4) NOT NULL DEFAULT 0.05,
    "tax_inclusive" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "InventoryUnit" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "StaffRole" NOT NULL,
    "joining_date" DATE NOT NULL,
    "base_salary" DECIMAL(12,2) NOT NULL,
    "salary_due_day" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "closing_sessions" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "closing_date" DATE NOT NULL,
    "performed_by" TEXT NOT NULL,
    "expected_revenue" DECIMAL(12,2) NOT NULL,
    "actual_cash" DECIMAL(12,2) NOT NULL,
    "actual_online_payments" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_variance" DECIMAL(12,2) NOT NULL,
    "cash_variance_percent" DECIMAL(7,4) NOT NULL,
    "cash_variance_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "closing_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable (no FK — restaurantId is a bare String column, no @relation)
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "action_type" "AuditActionType" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "performed_by" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable (no FK — restaurantId is a bare String column, no @relation)
CREATE TABLE "financial_ledger" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "type" "LedgerType" NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT NOT NULL,
    "reference_id" TEXT NOT NULL,
    "reference_type" TEXT NOT NULL,
    "performed_by" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable (no FK — restaurantId is a bare String column, no @relation)
CREATE TABLE "restaurant_configs" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "restaurant_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_users" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "restaurant_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "category" TEXT,
    "tag" "FoodTag" NOT NULL DEFAULT 'veg',
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tables" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 2,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "table_number" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'pending',
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'unpaid',
    "subtotal" DECIMAL(10,2) NOT NULL,
    "tax" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_batches" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "order_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "OrderBatchStatus" NOT NULL DEFAULT 'placed',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_inventory_usages" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "order_id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "inventory_item_id" TEXT NOT NULL,
    "inventory_item_name" TEXT NOT NULL,
    "quantity_used" DECIMAL(12,4) NOT NULL,
    "unit" "InventoryUnit" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_inventory_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_inventory_batches" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity_purchased" DECIMAL(12,4) NOT NULL,
    "quantity_remaining" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "purchase_price_per_unit" DECIMAL(10,4) NOT NULL,
    "total_cost" DECIMAL(12,2) NOT NULL,
    "supplier_name" TEXT,
    "purchase_date" TIMESTAMP(3) NOT NULL,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "net_inventory" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity_available" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "net_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processing_logs" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "input_item_id" TEXT NOT NULL,
    "raw_batch_id" TEXT,
    "supplier_name" TEXT,
    "input_quantity" DECIMAL(12,4) NOT NULL,
    "output_quantity" DECIMAL(12,4) NOT NULL,
    "wastage_quantity" DECIMAL(12,4) NOT NULL,
    "yield_percentage" DECIMAL(5,2) NOT NULL,
    "processed_by" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processing_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wastage_logs" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity" DECIMAL(12,4) NOT NULL,
    "reason" "WastageReason" NOT NULL,
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wastage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_adjustments" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "adjustment_quantity" DECIMAL(12,4) NOT NULL,
    "reason" "AdjustmentReason" NOT NULL,
    "performed_by" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "order_id" TEXT NOT NULL,
    "order_batch_id" TEXT,
    "menu_item_id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipes" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "menu_item_id" TEXT NOT NULL,
    "inventory_item_id" TEXT NOT NULL,
    "quantity_required_per_unit" DECIMAL(12,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_closings" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "closing_session_id" TEXT,
    "closing_date" DATE NOT NULL,
    "expected_quantity" DECIMAL(12,4) NOT NULL,
    "actual_quantity" DECIMAL(12,4) NOT NULL,
    "variance_quantity" DECIMAL(12,4) NOT NULL,
    "variance_percent" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "variance_note" TEXT,
    "recorded_by" TEXT NOT NULL,
    "adjustment_applied" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_closings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_records" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "salary_month" TEXT NOT NULL,
    "staff_name" TEXT,
    "staff_email" TEXT,
    "staff_role" "StaffRole",
    "base_amount" DECIMAL(12,2) NOT NULL,
    "adjustments" JSONB NOT NULL DEFAULT '[]',
    "final_amount" DECIMAL(12,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "SalaryStatus" NOT NULL DEFAULT 'pending',
    "paid_at" TIMESTAMP(3),
    "paid_by" TEXT,
    "feedback" TEXT,
    "operation_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "user_id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- ─── UNIQUE INDEXES ───────────────────────────────────────────────────────────

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "inventory_items_restaurant_id_name_key" ON "inventory_items"("restaurant_id", "name");
CREATE UNIQUE INDEX "staff_restaurant_id_email_key" ON "staff"("restaurant_id", "email");
CREATE UNIQUE INDEX "closing_sessions_restaurant_id_closing_date_key" ON "closing_sessions"("restaurant_id", "closing_date");
CREATE UNIQUE INDEX "restaurant_configs_restaurant_id_key_key" ON "restaurant_configs"("restaurant_id", "key");
CREATE UNIQUE INDEX "restaurant_users_restaurant_id_user_id_key" ON "restaurant_users"("restaurant_id", "user_id");
CREATE UNIQUE INDEX "tables_restaurant_id_name_key" ON "tables"("restaurant_id", "name");
CREATE UNIQUE INDEX "orders_idempotency_key_key" ON "orders"("idempotency_key");
CREATE UNIQUE INDEX "order_batches_order_id_sequence_key" ON "order_batches"("order_id", "sequence");
CREATE UNIQUE INDEX "raw_inventory_batches_idempotency_key_key" ON "raw_inventory_batches"("idempotency_key");
CREATE UNIQUE INDEX "net_inventory_restaurant_id_item_id_key" ON "net_inventory"("restaurant_id", "item_id");
CREATE UNIQUE INDEX "processing_logs_idempotency_key_key" ON "processing_logs"("idempotency_key");
CREATE UNIQUE INDEX "inventory_adjustments_idempotency_key_key" ON "inventory_adjustments"("idempotency_key");
CREATE UNIQUE INDEX "recipes_restaurant_id_menu_item_id_inventory_item_id_key" ON "recipes"("restaurant_id", "menu_item_id", "inventory_item_id");
CREATE UNIQUE INDEX "daily_closings_restaurant_id_item_id_closing_date_key" ON "daily_closings"("restaurant_id", "item_id", "closing_date");
CREATE UNIQUE INDEX "salary_records_staff_id_salary_month_key" ON "salary_records"("staff_id", "salary_month");

-- ─── REGULAR INDEXES ─────────────────────────────────────────────────────────

CREATE INDEX "menu_items_restaurant_id_isAvailable_idx" ON "menu_items"("restaurant_id", "isAvailable");
CREATE INDEX "menu_items_restaurant_id_is_deleted_idx" ON "menu_items"("restaurant_id", "is_deleted");
CREATE INDEX "tables_restaurant_id_idx" ON "tables"("restaurant_id");
CREATE INDEX "orders_restaurant_id_status_idx" ON "orders"("restaurant_id", "status");
CREATE INDEX "orders_restaurant_id_created_at_idx" ON "orders"("restaurant_id", "created_at");
CREATE INDEX "order_batches_order_id_status_idx" ON "order_batches"("order_id", "status");
CREATE INDEX "order_inventory_usages_order_id_idx" ON "order_inventory_usages"("order_id");
CREATE INDEX "order_inventory_usages_restaurant_id_order_id_idx" ON "order_inventory_usages"("restaurant_id", "order_id");
CREATE INDEX "order_items_restaurant_id_idx" ON "order_items"("restaurant_id");
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "order_items_order_batch_id_idx" ON "order_items"("order_batch_id");
CREATE INDEX "inventory_items_restaurant_id_is_active_idx" ON "inventory_items"("restaurant_id", "is_active");
CREATE INDEX "raw_inventory_batches_restaurant_id_item_id_idx" ON "raw_inventory_batches"("restaurant_id", "item_id");
CREATE INDEX "raw_inventory_batches_restaurant_id_item_id_quantity_remaining_idx" ON "raw_inventory_batches"("restaurant_id", "item_id", "quantity_remaining");
CREATE INDEX "raw_inventory_batches_restaurant_id_purchase_date_idx" ON "raw_inventory_batches"("restaurant_id", "purchase_date");
CREATE INDEX "net_inventory_restaurant_id_idx" ON "net_inventory"("restaurant_id");
CREATE INDEX "net_inventory_restaurant_id_item_id_idx" ON "net_inventory"("restaurant_id", "item_id");
CREATE INDEX "processing_logs_restaurant_id_input_item_id_idx" ON "processing_logs"("restaurant_id", "input_item_id");
CREATE INDEX "processing_logs_restaurant_id_raw_batch_id_idx" ON "processing_logs"("restaurant_id", "raw_batch_id");
CREATE INDEX "processing_logs_restaurant_id_processed_by_idx" ON "processing_logs"("restaurant_id", "processed_by");
CREATE INDEX "processing_logs_restaurant_id_created_at_idx" ON "processing_logs"("restaurant_id", "created_at");
CREATE INDEX "wastage_logs_restaurant_id_item_id_idx" ON "wastage_logs"("restaurant_id", "item_id");
CREATE INDEX "wastage_logs_restaurant_id_created_at_idx" ON "wastage_logs"("restaurant_id", "created_at");
CREATE INDEX "inventory_adjustments_restaurant_id_item_id_idx" ON "inventory_adjustments"("restaurant_id", "item_id");
CREATE INDEX "inventory_adjustments_restaurant_id_created_at_idx" ON "inventory_adjustments"("restaurant_id", "created_at");
CREATE INDEX "recipes_restaurant_id_menu_item_id_idx" ON "recipes"("restaurant_id", "menu_item_id");
CREATE INDEX "recipes_restaurant_id_inventory_item_id_idx" ON "recipes"("restaurant_id", "inventory_item_id");
CREATE INDEX "daily_closings_restaurant_id_closing_date_idx" ON "daily_closings"("restaurant_id", "closing_date");
CREATE INDEX "daily_closings_restaurant_id_item_id_idx" ON "daily_closings"("restaurant_id", "item_id");
CREATE INDEX "closing_sessions_restaurant_id_closing_date_idx" ON "closing_sessions"("restaurant_id", "closing_date");
CREATE INDEX "audit_logs_restaurant_id_action_type_idx" ON "audit_logs"("restaurant_id", "action_type");
CREATE INDEX "audit_logs_restaurant_id_entity_type_entity_id_idx" ON "audit_logs"("restaurant_id", "entity_type", "entity_id");
CREATE INDEX "audit_logs_restaurant_id_created_at_idx" ON "audit_logs"("restaurant_id", "created_at");
CREATE INDEX "audit_logs_restaurant_id_performed_by_idx" ON "audit_logs"("restaurant_id", "performed_by");
CREATE INDEX "audit_logs_restaurant_id_operation_id_idx" ON "audit_logs"("restaurant_id", "operation_id");
CREATE INDEX "financial_ledger_restaurant_id_created_at_idx" ON "financial_ledger"("restaurant_id", "created_at");
CREATE INDEX "financial_ledger_restaurant_id_type_idx" ON "financial_ledger"("restaurant_id", "type");
CREATE INDEX "financial_ledger_restaurant_id_direction_idx" ON "financial_ledger"("restaurant_id", "direction");
CREATE INDEX "staff_restaurant_id_is_active_idx" ON "staff"("restaurant_id", "is_active");
CREATE INDEX "salary_records_restaurant_id_salary_month_idx" ON "salary_records"("restaurant_id", "salary_month");
CREATE INDEX "salary_records_restaurant_id_status_idx" ON "salary_records"("restaurant_id", "status");
CREATE INDEX "salary_records_restaurant_id_due_date_status_idx" ON "salary_records"("restaurant_id", "due_date", "status");
CREATE INDEX "restaurant_configs_restaurant_id_idx" ON "restaurant_configs"("restaurant_id");
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");
CREATE INDEX "notifications_restaurant_id_idx" ON "notifications"("restaurant_id");

-- ─── FOREIGN KEYS ─────────────────────────────────────────────────────────────

ALTER TABLE "restaurant_users" ADD CONSTRAINT "restaurant_users_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "restaurant_users" ADD CONSTRAINT "restaurant_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tables" ADD CONSTRAINT "tables_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- onDelete: Restrict — cannot delete a restaurant that has orders
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "order_batches" ADD CONSTRAINT "order_batches_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- SET NULL: if a batch is removed while the order still exists, items lose their batch assignment
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_batch_id_fkey" FOREIGN KEY ("order_batch_id") REFERENCES "order_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- onDelete: Restrict — menu items referenced by order items must not be deleted
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "order_inventory_usages" ADD CONSTRAINT "order_inventory_usages_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_inventory_usages" ADD CONSTRAINT "order_inventory_usages_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "raw_inventory_batches" ADD CONSTRAINT "raw_inventory_batches_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "net_inventory" ADD CONSTRAINT "net_inventory_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "processing_logs" ADD CONSTRAINT "processing_logs_input_item_id_fkey" FOREIGN KEY ("input_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "processing_logs" ADD CONSTRAINT "processing_logs_raw_batch_id_fkey" FOREIGN KEY ("raw_batch_id") REFERENCES "raw_inventory_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "wastage_logs" ADD CONSTRAINT "wastage_logs_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "inventory_adjustments" ADD CONSTRAINT "inventory_adjustments_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "recipes" ADD CONSTRAINT "recipes_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "daily_closings" ADD CONSTRAINT "daily_closings_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "daily_closings" ADD CONSTRAINT "daily_closings_closing_session_id_fkey" FOREIGN KEY ("closing_session_id") REFERENCES "closing_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "salary_records" ADD CONSTRAINT "salary_records_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
