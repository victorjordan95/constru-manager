-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "validUntil" TIMESTAMP(3),
ALTER COLUMN "quoteNumber" DROP DEFAULT;
