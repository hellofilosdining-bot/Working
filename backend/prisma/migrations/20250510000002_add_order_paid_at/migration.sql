-- Add paid_at timestamp to orders
-- Records the exact moment an order transitions to payment_status = 'paid'.
-- Using paidAt instead of updatedAt prevents revenue misattribution when
-- a paid order's status is later updated (e.g., delivered after payment).

ALTER TABLE "orders" ADD COLUMN "paid_at" TIMESTAMP(3);

-- Backfill existing paid orders: use updatedAt as the best available approximation.
-- All new payments will have accurate paidAt from the updatePaymentStatus transition.
UPDATE "orders" SET "paid_at" = "updated_at" WHERE "payment_status" = 'paid' AND "paid_at" IS NULL;

CREATE INDEX "orders_restaurant_id_paid_at_idx" ON "orders"("restaurant_id", "paid_at");
