ALTER TABLE "WorkDiaryEntry" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "WorkFile" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "WorkPortalLink" (
  "id" TEXT NOT NULL,
  "workId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "showFinancial" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "lastViewedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkPortalLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkPortalLink_tokenHash_key" ON "WorkPortalLink"("tokenHash");
CREATE INDEX "WorkPortalLink_workId_revokedAt_idx" ON "WorkPortalLink"("workId", "revokedAt");
ALTER TABLE "WorkPortalLink" ADD CONSTRAINT "WorkPortalLink_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
