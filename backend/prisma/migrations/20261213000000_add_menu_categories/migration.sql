CREATE TABLE "menu_categories" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "menu_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "menu_categories_restaurant_id_name_key"
ON "menu_categories"("restaurant_id", "name");

CREATE INDEX "menu_categories_restaurant_id_sort_order_idx"
ON "menu_categories"("restaurant_id", "sort_order");

WITH default_categories("name", "sort_order") AS (
    VALUES
        ('Soups', 0),
        ('Starters', 1),
        ('Mains', 2),
        ('Desserts', 3),
        ('Coffee', 4),
        ('Cold Brew', 5),
        ('Matcha - Hot', 6),
        ('Matcha - Cold', 7),
        ('Tea', 8),
        ('Hot Chocolate', 9),
        ('Iced Tea', 10),
        ('Refreshers', 11)
), category_values AS (
    SELECT restaurants."id" AS "restaurant_id", default_categories."name", default_categories."sort_order"
    FROM "restaurants" AS restaurants
    CROSS JOIN default_categories
    UNION ALL
    SELECT DISTINCT "restaurant_id", BTRIM("category") AS "name", 1000
    FROM "menu_items"
    WHERE "category" IS NOT NULL AND BTRIM("category") <> ''
), deduplicated_categories AS (
    SELECT DISTINCT ON ("restaurant_id", "name")
        "restaurant_id", "name", "sort_order"
    FROM category_values
    ORDER BY "restaurant_id", "name", "sort_order"
)
INSERT INTO "menu_categories" ("restaurant_id", "name", "sort_order", "updated_at")
SELECT "restaurant_id", "name", "sort_order", CURRENT_TIMESTAMP
FROM deduplicated_categories;

UPDATE "menu_items"
SET "category" = NULLIF(BTRIM("category"), '')
WHERE "category" IS NOT NULL;

ALTER TABLE "menu_categories"
ADD CONSTRAINT "menu_categories_restaurant_id_fkey"
FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "menu_items_restaurant_id_category_idx"
ON "menu_items"("restaurant_id", "category");

ALTER TABLE "menu_items"
ADD CONSTRAINT "menu_items_restaurant_id_category_fkey"
FOREIGN KEY ("restaurant_id", "category")
REFERENCES "menu_categories"("restaurant_id", "name")
ON DELETE RESTRICT ON UPDATE CASCADE;
