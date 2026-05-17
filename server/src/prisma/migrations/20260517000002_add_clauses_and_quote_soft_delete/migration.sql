-- Make Client.taxId nullable
ALTER TABLE "Client" ALTER COLUMN "taxId" DROP NOT NULL;

-- Add soft-delete and clause text fields to Quote
ALTER TABLE "Quote" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Quote" ADD COLUMN "customClausesText" TEXT;

-- Create Clause table
CREATE TABLE "Clause" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    CONSTRAINT "Clause_pkey" PRIMARY KEY ("id")
);

-- Create QuoteSelectedClause join table
CREATE TABLE "QuoteSelectedClause" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "clauseId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "QuoteSelectedClause_pkey" PRIMARY KEY ("id")
);

-- Foreign keys for Clause
ALTER TABLE "Clause" ADD CONSTRAINT "Clause_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Foreign keys for QuoteSelectedClause
ALTER TABLE "QuoteSelectedClause" ADD CONSTRAINT "QuoteSelectedClause_quoteId_fkey"
    FOREIGN KEY ("quoteId") REFERENCES "Quote"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuoteSelectedClause" ADD CONSTRAINT "QuoteSelectedClause_clauseId_fkey"
    FOREIGN KEY ("clauseId") REFERENCES "Clause"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Unique constraint and index
CREATE UNIQUE INDEX "QuoteSelectedClause_quoteId_clauseId_key"
    ON "QuoteSelectedClause"("quoteId", "clauseId");

CREATE INDEX "Clause_organizationId_idx" ON "Clause"("organizationId");
CREATE INDEX "QuoteSelectedClause_clauseId_idx" ON "QuoteSelectedClause"("clauseId");
CREATE INDEX "Quote_organizationId_isActive_idx" ON "Quote"("organizationId", "isActive");
