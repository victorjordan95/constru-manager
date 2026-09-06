-- CreateEnum
CREATE TYPE "WorkCostStatus" AS ENUM ('COMMITTED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ChangeOrderStatus" AS ENUM ('DRAFT', 'SHARED', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "CashTransaction" ADD COLUMN     "workCostId" TEXT;

-- CreateTable
CREATE TABLE "WorkBudgetLine" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "stageId" TEXT,
    "description" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "requestKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkBudgetLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkCost" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "stageId" TEXT,
    "receiptFileId" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3),
    "status" "WorkCostStatus" NOT NULL DEFAULT 'COMMITTED',
    "paidAt" TIMESTAMP(3),
    "requestKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkChangeOrder" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "additionalDays" INTEGER NOT NULL DEFAULT 0,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "status" "ChangeOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "tokenHash" TEXT,
    "snapshot" JSONB,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkChangeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkBudgetLine_workId_idx" ON "WorkBudgetLine"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkBudgetLine_workId_requestKey_key" ON "WorkBudgetLine"("workId", "requestKey");

-- CreateIndex
CREATE INDEX "WorkCost_workId_status_idx" ON "WorkCost"("workId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WorkCost_workId_requestKey_key" ON "WorkCost"("workId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "WorkChangeOrder_tokenHash_key" ON "WorkChangeOrder"("tokenHash");

-- CreateIndex
CREATE INDEX "WorkChangeOrder_workId_createdAt_idx" ON "WorkChangeOrder"("workId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CashTransaction_workCostId_key" ON "CashTransaction"("workCostId");

-- AddForeignKey
ALTER TABLE "CashTransaction" ADD CONSTRAINT "CashTransaction_workCostId_fkey" FOREIGN KEY ("workCostId") REFERENCES "WorkCost"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkBudgetLine" ADD CONSTRAINT "WorkBudgetLine_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkBudgetLine" ADD CONSTRAINT "WorkBudgetLine_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "WorkStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkCost" ADD CONSTRAINT "WorkCost_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkCost" ADD CONSTRAINT "WorkCost_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "WorkStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkCost" ADD CONSTRAINT "WorkCost_receiptFileId_fkey" FOREIGN KEY ("receiptFileId") REFERENCES "WorkFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkChangeOrder" ADD CONSTRAINT "WorkChangeOrder_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
