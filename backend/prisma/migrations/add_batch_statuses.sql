-- Add missing batch status values
ALTER TYPE "OrderBatchStatus" ADD VALUE IF NOT EXISTS 'preparing';
ALTER TYPE "OrderBatchStatus" ADD VALUE IF NOT EXISTS 'ready';
ALTER TYPE "OrderBatchStatus" ADD VALUE IF NOT EXISTS 'delivered';

-- Add index on order_items.order_batch_id
CREATE INDEX IF NOT EXISTS "order_items_order_batch_id_idx" ON "order_items"("order_batch_id");

-- Fix FK to ON DELETE CASCADE
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_order_batch_id_fkey";
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_batch_id_fkey"
  FOREIGN KEY ("order_batch_id") REFERENCES "order_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
