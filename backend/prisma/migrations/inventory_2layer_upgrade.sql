-- ─────────────────────────────────────────────────────────────────────────────
-- INVENTORY 2-LAYER UPGRADE
-- Run this BEFORE `prisma db push` to safely rename tables and migrate data.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Rename inventory_batches → raw_inventory_batches
--    (prisma db push would DROP + CREATE, losing all data without this)
ALTER TABLE inventory_batches RENAME TO raw_inventory_batches;

-- 2. Rename `quantity` column to `quantity_purchased` (explicit naming for the 2-layer model)
ALTER TABLE raw_inventory_batches RENAME COLUMN quantity TO quantity_purchased;

-- 3. Add quantity_remaining column, initialised from quantity_purchased.
--    Assumes all existing batches are still fully unprocessed raw stock.
--    If that's not the case, manually correct after running this migration.
ALTER TABLE raw_inventory_batches
  ADD COLUMN quantity_remaining DECIMAL(12, 4) NOT NULL DEFAULT 0;
UPDATE raw_inventory_batches
  SET quantity_remaining = quantity_purchased;

-- 4. Add raw_batch_id and supplier_name to processing_logs
ALTER TABLE processing_logs
  ADD COLUMN raw_batch_id  UUID,
  ADD COLUMN supplier_name VARCHAR(100);

-- 5. FK: processing_logs.raw_batch_id → raw_inventory_batches.id
ALTER TABLE processing_logs
  ADD CONSTRAINT processing_logs_raw_batch_id_fkey
  FOREIGN KEY (raw_batch_id) REFERENCES raw_inventory_batches(id)
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- 6. New indexes for analytics + locking
CREATE INDEX IF NOT EXISTS "raw_inventory_batches_restaurant_id_item_id_qty_remaining_idx"
  ON raw_inventory_batches (restaurant_id, item_id, quantity_remaining);

CREATE INDEX IF NOT EXISTS "processing_logs_restaurant_id_raw_batch_id_idx"
  ON processing_logs (restaurant_id, raw_batch_id);

CREATE INDEX IF NOT EXISTS "processing_logs_restaurant_id_processed_by_idx"
  ON processing_logs (restaurant_id, processed_by);

-- 7. Drop the gross_inventory aggregate table (superseded by batch-level tracking)
DROP TABLE IF EXISTS gross_inventory;
