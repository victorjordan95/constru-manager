-- AlterTable
ALTER TABLE "Quote" ADD COLUMN "lastFollowUpAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "signupSource" TEXT,
ADD COLUMN "signupMedium" TEXT,
ADD COLUMN "signupCampaign" TEXT;
