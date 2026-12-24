-- Make the cost per unit optional for raw inventory purchases.
ALTER TABLE "raw_inventory_batches"
ALTER COLUMN "purchase_price_per_unit" DROP NOT NULL;
