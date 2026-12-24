ALTER TABLE "daily_closings"
  ALTER COLUMN "variance_percent" TYPE DECIMAL(12,4);

ALTER TABLE "closing_sessions"
  ALTER COLUMN "cash_variance_percent" TYPE DECIMAL(12,4);
