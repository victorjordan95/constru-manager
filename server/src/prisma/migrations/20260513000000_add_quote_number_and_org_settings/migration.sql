-- AlterTable Organization: add contact fields and quote counter
ALTER TABLE "Organization" ADD COLUMN "address" TEXT;
ALTER TABLE "Organization" ADD COLUMN "email" TEXT;
ALTER TABLE "Organization" ADD COLUMN "phone" TEXT;
ALTER TABLE "Organization" ADD COLUMN "nextQuoteNumber" INTEGER NOT NULL DEFAULT 400;

-- AlterTable Quote: add quoteNumber and serviceType
-- quoteNumber uses a sequence starting from 1 per org; existing rows get 0 as placeholder
ALTER TABLE "Quote" ADD COLUMN "quoteNumber" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Quote" ADD COLUMN "serviceType" TEXT;

-- Backfill quoteNumber for existing quotes using row_number per org
UPDATE "Quote" q
SET "quoteNumber" = sub.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "organizationId" ORDER BY "createdAt") AS rn
  FROM "Quote"
) sub
WHERE q.id = sub.id;

-- Sync nextQuoteNumber for each org to max existing + 1
UPDATE "Organization" o
SET "nextQuoteNumber" = COALESCE((
  SELECT MAX(q."quoteNumber") + 1
  FROM "Quote" q
  WHERE q."organizationId" = o.id
), 400);
