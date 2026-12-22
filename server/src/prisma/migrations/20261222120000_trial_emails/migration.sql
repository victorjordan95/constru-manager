-- CreateEnum
CREATE TYPE "TrialEmailKind" AS ENUM ('D1', 'D5', 'D7');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "trialEmailsOptOutAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TrialEmail" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "TrialEmailKind" NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TrialEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrialEmail_organizationId_kind_key" ON "TrialEmail"("organizationId", "kind");

-- AddForeignKey
ALTER TABLE "TrialEmail" ADD CONSTRAINT "TrialEmail_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
