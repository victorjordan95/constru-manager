-- Índice criado sem bloquear escritas (CONCURRENTLY) e repetível (IF NOT EXISTS).
-- CONCURRENTLY não roda dentro de transação: por isso um único comando por migration.
-- Reverter: DROP INDEX CONCURRENTLY IF EXISTS "FixedExpense_organizationId_isActive_name_idx";
CREATE INDEX CONCURRENTLY IF NOT EXISTS "FixedExpense_organizationId_isActive_name_idx" ON "FixedExpense"("organizationId", "isActive", "name");
