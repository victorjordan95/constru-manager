-- CreateTable
CREATE TABLE "WhatsappIntegration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "connectionKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "leaseUntil" TIMESTAMP(3),

    CONSTRAINT "WhatsappIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsappChat" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "chatJid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "followUpHours" INTEGER NOT NULL DEFAULT 24,
    "financialDocuments" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastOutboundAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),

    CONSTRAINT "WhatsappChat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsappMessage" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "remoteId" TEXT NOT NULL,
    "remoteUpdatedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3) NOT NULL,
    "fromMe" BOOLEAN NOT NULL,
    "text" TEXT,
    "mediaName" TEXT,
    "hasMedia" BOOLEAN NOT NULL,
    "type" TEXT NOT NULL,
    "remoteStatus" TEXT NOT NULL,
    "kind" TEXT,
    "reviewStatus" TEXT NOT NULL DEFAULT 'OPEN',
    "snoozedUntil" TIMESTAMP(3),
    "linkedCostId" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsappMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappIntegration_organizationId_key" ON "WhatsappIntegration"("organizationId");

-- CreateIndex
CREATE INDEX "WhatsappChat_workId_active_idx" ON "WhatsappChat"("workId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappChat_integrationId_chatJid_key" ON "WhatsappChat"("integrationId", "chatJid");

-- CreateIndex
CREATE INDEX "WhatsappMessage_chatId_reviewStatus_kind_idx" ON "WhatsappMessage"("chatId", "reviewStatus", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappMessage_integrationId_keyId_key" ON "WhatsappMessage"("integrationId", "keyId");

-- AddForeignKey
ALTER TABLE "WhatsappIntegration" ADD CONSTRAINT "WhatsappIntegration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsappChat" ADD CONSTRAINT "WhatsappChat_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "WhatsappIntegration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsappChat" ADD CONSTRAINT "WhatsappChat_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsappMessage" ADD CONSTRAINT "WhatsappMessage_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "WhatsappIntegration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsappMessage" ADD CONSTRAINT "WhatsappMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "WhatsappChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsappMessage" ADD CONSTRAINT "WhatsappMessage_linkedCostId_fkey" FOREIGN KEY ("linkedCostId") REFERENCES "WorkCost"("id") ON DELETE SET NULL ON UPDATE CASCADE;
