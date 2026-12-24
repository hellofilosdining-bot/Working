ALTER TYPE "InventoryUnit" ADD VALUE IF NOT EXISTS 'can';
ALTER TYPE "InventoryUnit" ADD VALUE IF NOT EXISTS 'pkt';

DROP INDEX IF EXISTS "inventory_items_restaurant_id_name_key";
CREATE UNIQUE INDEX "inventory_items_restaurant_id_name_unit_key"
ON "inventory_items" ("restaurant_id", "name", "unit");
