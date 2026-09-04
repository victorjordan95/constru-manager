-- CreateEnum
CREATE TYPE "WorkFileCategory" AS ENUM ('CONTRACT', 'PROJECT', 'RECEIPT', 'PHOTO', 'INVOICE', 'OTHER');

-- CreateTable
CREATE TABLE "WorkFile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "diaryEntryId" TEXT,
    "originalName" TEXT NOT NULL,
    "storagePublicId" TEXT NOT NULL,
    "storageResourceType" TEXT NOT NULL,
    "storageFormat" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "category" "WorkFileCategory" NOT NULL,
    "description" TEXT,
    "uploadedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkDiaryEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "body" TEXT NOT NULL,
    "happenedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkDiaryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkFile_organizationId_workId_createdAt_idx" ON "WorkFile"("organizationId", "workId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkFile_workId_category_createdAt_idx" ON "WorkFile"("workId", "category", "createdAt");

-- CreateIndex
CREATE INDEX "WorkFile_diaryEntryId_idx" ON "WorkFile"("diaryEntryId");

-- CreateIndex
CREATE INDEX "WorkDiaryEntry_organizationId_workId_happenedAt_idx" ON "WorkDiaryEntry"("organizationId", "workId", "happenedAt");

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_diaryEntryId_fkey" FOREIGN KEY ("diaryEntryId") REFERENCES "WorkDiaryEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkFile" ADD CONSTRAINT "WorkFile_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDiaryEntry" ADD CONSTRAINT "WorkDiaryEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDiaryEntry" ADD CONSTRAINT "WorkDiaryEntry_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDiaryEntry" ADD CONSTRAINT "WorkDiaryEntry_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
