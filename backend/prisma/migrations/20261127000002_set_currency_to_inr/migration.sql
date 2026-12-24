ALTER TABLE "restaurants" ALTER COLUMN "currency" SET DEFAULT 'INR';
UPDATE "restaurants" SET "currency" = 'INR' WHERE "currency" <> 'INR';
