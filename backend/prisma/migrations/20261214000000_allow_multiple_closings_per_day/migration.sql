-- Allow up to 5 closing sessions per restaurant per day (was 1).
-- Drop the unique constraints on both tables and replace with plain indexes.

-- ClosingSession: was @@unique([restaurantId, closingDate])
DROP INDEX IF EXISTS "closing_sessions_restaurant_id_closing_date_key";

-- DailyClosing: was @@unique([restaurantId, itemId, closingDate])
DROP INDEX IF EXISTS "daily_closings_restaurant_id_item_id_closing_date_key";

-- The plain performance indexes already exist from the init migration, so no new indexes needed.
