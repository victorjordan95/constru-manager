-- AlterTable
ALTER TABLE "Sale" ADD COLUMN "paidAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Installment" ADD COLUMN "paidAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CashTransaction" ADD COLUMN "salePaymentId" TEXT;

-- CreateTable
CREATE TABLE "SalePayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "installmentId" TEXT,
    "amount" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "method" TEXT,
    "note" TEXT,
    "idempotencyKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- Backfill the legacy one-row-per-installment cash entries into the new
-- receipt ledger without changing their historical cash origin or amount.
INSERT INTO "SalePayment" (
    "id",
    "organizationId",
    "saleId",
    "installmentId",
    "amount",
    "paidAt",
    "createdAt"
)
SELECT
    'legacy-' || ct."id",
    ct."organizationId",
    s."id",
    i."id",
    ct."amount",
    COALESCE(i."paidAt", ct."date"),
    ct."createdAt"
FROM "CashTransaction" AS ct
INNER JOIN "Installment" AS i ON i."id" = ct."installmentId"
INNER JOIN "Sale" AS s ON s."id" = i."saleId"
INNER JOIN "Quote" AS q ON q."id" = s."quoteId" AND q."organizationId" = ct."organizationId"
WHERE ct."installmentId" IS NOT NULL
  AND ct."type" = 'INCOME'
  AND ct."salePaymentId" IS NULL;

UPDATE "Installment" AS i
SET "paidAmount" = COALESCE((
    SELECT SUM(sp."amount")
    FROM "SalePayment" AS sp
    WHERE sp."installmentId" = i."id"
), 0),
"paidAt" = CASE
    WHEN COALESCE((
        SELECT SUM(sp."amount")
        FROM "SalePayment" AS sp
        WHERE sp."installmentId" = i."id"
    ), 0) >= i."amount"
    THEN COALESCE((
        SELECT MAX(sp."paidAt")
        FROM "SalePayment" AS sp
        WHERE sp."installmentId" = i."id"
    ), i."paidAt")
    ELSE i."paidAt"
END,
"status" = CASE
    WHEN COALESCE((
        SELECT SUM(sp."amount")
        FROM "SalePayment" AS sp
        WHERE sp."installmentId" = i."id"
    ), 0) >= i."amount"
    THEN 'PAID'::"InstallmentStatus"
    ELSE i."status"
END;

UPDATE "Sale" AS s
SET "paidAmount" = COALESCE((
    SELECT SUM(sp."amount")
    FROM "SalePayment" AS sp
    WHERE sp."saleId" = s."id"
), 0);

UPDATE "CashTransaction" AS ct
SET "salePaymentId" = 'legacy-' || ct."id"
WHERE ct."installmentId" IS NOT NULL
  AND ct."type" = 'INCOME'
  AND ct."salePaymentId" IS NULL
  AND EXISTS (
      SELECT 1
      FROM "SalePayment" AS sp
      WHERE sp."id" = 'legacy-' || ct."id"
  );

-- CreateIndex
CREATE UNIQUE INDEX "CashTransaction_salePaymentId_key" ON "CashTransaction"("salePaymentId");
CREATE UNIQUE INDEX "SalePayment_organizationId_idempotencyKey_key" ON "SalePayment"("organizationId", "idempotencyKey");
CREATE INDEX "SalePayment_organizationId_paidAt_idx" ON "SalePayment"("organizationId", "paidAt");
CREATE INDEX "SalePayment_saleId_paidAt_idx" ON "SalePayment"("saleId", "paidAt");
CREATE INDEX "SalePayment_installmentId_paidAt_idx" ON "SalePayment"("installmentId", "paidAt");
CREATE INDEX "AuditEvent_organizationId_createdAt_idx" ON "AuditEvent"("organizationId", "createdAt");
CREATE INDEX "AuditEvent_organizationId_entityType_entityId_createdAt_idx" ON "AuditEvent"("organizationId", "entityType", "entityId", "createdAt");

-- Keep counters and receipt amounts valid even if a future write bypasses the
-- application service.
ALTER TABLE "SalePayment"
ADD CONSTRAINT "SalePayment_amount_positive_check" CHECK ("amount" > 0);
ALTER TABLE "Installment"
ADD CONSTRAINT "Installment_paidAmount_valid_check" CHECK ("paidAmount" >= 0 AND "paidAmount" <= "amount");
ALTER TABLE "Sale"
ADD CONSTRAINT "Sale_paidAmount_valid_check" CHECK ("paidAmount" >= 0 AND "paidAmount" <= "total");

-- AddForeignKey
ALTER TABLE "CashTransaction" ADD CONSTRAINT "CashTransaction_salePaymentId_fkey" FOREIGN KEY ("salePaymentId") REFERENCES "SalePayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "Installment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
