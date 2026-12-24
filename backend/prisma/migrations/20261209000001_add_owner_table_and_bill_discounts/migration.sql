ALTER TABLE "tables"
ADD COLUMN IF NOT EXISTS "is_owner_table" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "tables_one_owner_table_per_restaurant"
ON "tables" ("restaurant_id")
WHERE "is_owner_table" = true;

ALTER TABLE "orders"
ADD COLUMN IF NOT EXISTS "is_owner_table" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "bill_generated_at" TIMESTAMP(3);
