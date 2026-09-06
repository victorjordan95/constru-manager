ALTER TABLE "Work" DROP CONSTRAINT "Work_saleId_fkey";
ALTER TABLE "Work" ALTER COLUMN "saleId" DROP NOT NULL;
ALTER TABLE "Work" ADD COLUMN "workNumber" SERIAL NOT NULL,
  ADD COLUMN "clientId" TEXT,
  ADD COLUMN "propertyType" TEXT,
  ADD COLUMN "areaM2" DOUBLE PRECISION,
  ADD COLUMN "description" TEXT;
CREATE UNIQUE INDEX "Work_workNumber_key" ON "Work"("workNumber");
ALTER TABLE "Work" ADD CONSTRAINT "Work_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Work" ADD CONSTRAINT "Work_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Work" ADD CONSTRAINT "Work_areaM2_positive" CHECK ("areaM2" IS NULL OR ("areaM2" > 0 AND "areaM2" <= 100000000));
UPDATE "Work" w SET "clientId" = q."clientId" FROM "Sale" s JOIN "Quote" q ON q.id = s."quoteId" WHERE w."saleId" = s.id;
