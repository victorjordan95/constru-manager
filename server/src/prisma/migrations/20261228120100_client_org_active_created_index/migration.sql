-- Índice criado sem bloquear escritas (CONCURRENTLY) e repetível (IF NOT EXISTS).
-- CONCURRENTLY não roda dentro de transação: por isso um único comando por migration.
-- Reverter: DROP INDEX CONCURRENTLY IF EXISTS "Client_organizationId_isActive_createdAt_idx";
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Client_organizationId_isActive_createdAt_idx" ON "Client"("organizationId", "isActive", "createdAt");
