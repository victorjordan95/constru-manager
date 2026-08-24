ALTER TABLE "CashTransaction"
ADD COLUMN "organizationId" TEXT,
ADD COLUMN "category" TEXT,
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "CashTransaction" AS ct
SET "organizationId" = q."organizationId"
FROM "Installment" AS i
JOIN "Sale" AS s ON s."id" = i."saleId"
JOIN "Quote" AS q ON q."id" = s."quoteId"
WHERE ct."installmentId" = i."id"
  AND ct."organizationId" IS NULL;

UPDATE "CashTransaction" AS ct
SET "organizationId" = e."organizationId"
FROM "FixedExpenseLog" AS log
JOIN "FixedExpense" AS e ON e."id" = log."fixedExpenseId"
WHERE ct."fixedExpenseLogId" = log."id"
  AND ct."organizationId" IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "CashTransaction" WHERE "organizationId" IS NULL) THEN
    RAISE EXCEPTION 'CashTransaction organization backfill failed for one or more legacy rows';
  END IF;
END $$;

ALTER TABLE "CashTransaction"
ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "CashTransaction"
ADD CONSTRAINT "CashTransaction_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "CashTransaction_organizationId_date_idx"
ON "CashTransaction"("organizationId", "date");

CREATE INDEX "CashTransaction_organizationId_type_date_idx"
ON "CashTransaction"("organizationId", "type", "date");
