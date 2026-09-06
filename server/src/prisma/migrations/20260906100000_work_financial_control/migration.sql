ALTER TABLE "WorkCost"
  ADD COLUMN "supplierName" TEXT,
  ADD COLUMN "quantity" DECIMAL(12,3),
  ADD COLUMN "unit" TEXT,
  ADD COLUMN "unitAmount" INTEGER,
  ADD COLUMN "incurredAt" TIMESTAMP(3);

ALTER TABLE "WorkCost"
  ADD CONSTRAINT "WorkCost_quantity_check" CHECK ("quantity" IS NULL OR "quantity" > 0),
  ADD CONSTRAINT "WorkCost_unitAmount_check" CHECK ("unitAmount" IS NULL OR "unitAmount" > 0);

CREATE TABLE "WorkCostPayment" (
  "id" TEXT NOT NULL,
  "workCostId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "requestKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkCostPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkCostPayment_amount_check" CHECK ("amount" > 0)
);

ALTER TABLE "WorkCostPayment" ADD CONSTRAINT "WorkCostPayment_workCostId_fkey"
  FOREIGN KEY ("workCostId") REFERENCES "WorkCost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "WorkCostPayment_workCostId_requestKey_key" ON "WorkCostPayment"("workCostId", "requestKey");
CREATE INDEX "WorkCostPayment_workCostId_paidAt_idx" ON "WorkCostPayment"("workCostId", "paidAt");

ALTER TABLE "CashTransaction" ADD COLUMN "workCostPaymentId" TEXT;
DROP INDEX IF EXISTS "CashTransaction_workCostId_key";
CREATE INDEX "CashTransaction_workCostId_idx" ON "CashTransaction"("workCostId");
CREATE UNIQUE INDEX "CashTransaction_workCostPaymentId_key" ON "CashTransaction"("workCostPaymentId");
ALTER TABLE "CashTransaction" ADD CONSTRAINT "CashTransaction_workCostPaymentId_fkey"
  FOREIGN KEY ("workCostPaymentId") REFERENCES "WorkCostPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "WorkCostPayment" ("id", "workCostId", "amount", "paidAt", "requestKey", "createdAt")
SELECT 'legacy_' || md5(random()::text || "id"), "id", "amount", COALESCE("paidAt", "updatedAt"), 'legacy-full-payment', "updatedAt"
FROM "WorkCost" WHERE "status" = 'PAID';

UPDATE "CashTransaction" AS cash_row
SET "workCostPaymentId" = payment."id"
FROM "WorkCostPayment" payment
WHERE cash_row."workCostId" = payment."workCostId" AND payment."requestKey" = 'legacy-full-payment';

CREATE TABLE "WorkBudgetRevision" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "note" TEXT,
  "total" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "requestKey" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkBudgetRevision_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "WorkBudgetRevision" ADD CONSTRAINT "WorkBudgetRevision_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkBudgetRevision" ADD CONSTRAINT "WorkBudgetRevision_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "WorkBudgetRevision_workId_version_key" ON "WorkBudgetRevision"("workId", "version");
CREATE UNIQUE INDEX "WorkBudgetRevision_workId_requestKey_key" ON "WorkBudgetRevision"("workId", "requestKey");
CREATE INDEX "WorkBudgetRevision_workId_createdAt_idx" ON "WorkBudgetRevision"("workId", "createdAt");

CREATE TABLE "WorkFinancialClosure" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "requestKey" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkFinancialClosure_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "WorkFinancialClosure" ADD CONSTRAINT "WorkFinancialClosure_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkFinancialClosure" ADD CONSTRAINT "WorkFinancialClosure_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "WorkFinancialClosure_workId_requestKey_key" ON "WorkFinancialClosure"("workId", "requestKey");
CREATE INDEX "WorkFinancialClosure_workId_createdAt_idx" ON "WorkFinancialClosure"("workId", "createdAt");
