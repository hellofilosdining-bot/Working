-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('DINE_IN', 'TAKEAWAY');

-- AlterTable: add order_type, customer_name, customer_phone to orders
ALTER TABLE "orders"
  ADD COLUMN "order_type" "OrderType" NOT NULL DEFAULT 'DINE_IN',
  ADD COLUMN "customer_name" TEXT,
  ADD COLUMN "customer_phone" TEXT;
