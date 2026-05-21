-- AlterEnum
ALTER TYPE "QuoteStatus" ADD VALUE 'CLIENT_ACCEPTED';

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "publicToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Quote_publicToken_key" ON "Quote"("publicToken");
