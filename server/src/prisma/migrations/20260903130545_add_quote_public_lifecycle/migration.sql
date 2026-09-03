-- CreateEnum
CREATE TYPE "QuoteDecisionType" AS ENUM ('ACCEPTED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "QuoteStatus" ADD VALUE 'SENT';
ALTER TYPE "QuoteStatus" ADD VALUE 'VIEWED';
ALTER TYPE "QuoteStatus" ADD VALUE 'CANCELLED';

-- CreateTable
CREATE TABLE "QuotePublicLink" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstViewedAt" TIMESTAMP(3),
    "lastViewedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotePublicLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteDecision" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "decision" "QuoteDecisionType" NOT NULL,
    "reason" TEXT,
    "source" TEXT NOT NULL DEFAULT 'PUBLIC_LINK',
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuotePublicLink_tokenHash_key" ON "QuotePublicLink"("tokenHash");

-- CreateIndex
CREATE INDEX "QuotePublicLink_quoteId_revokedAt_idx" ON "QuotePublicLink"("quoteId", "revokedAt");

-- CreateIndex
CREATE INDEX "QuoteDecision_quoteId_decidedAt_idx" ON "QuoteDecision"("quoteId", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuoteDecision_quoteId_versionId_key" ON "QuoteDecision"("quoteId", "versionId");

-- AddForeignKey
ALTER TABLE "QuotePublicLink" ADD CONSTRAINT "QuotePublicLink_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotePublicLink" ADD CONSTRAINT "QuotePublicLink_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "QuoteVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteDecision" ADD CONSTRAINT "QuoteDecision_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteDecision" ADD CONSTRAINT "QuoteDecision_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "QuoteVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
