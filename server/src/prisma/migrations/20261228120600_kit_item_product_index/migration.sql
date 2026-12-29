-- Índice criado sem bloquear escritas (CONCURRENTLY) e repetível (IF NOT EXISTS).
-- CONCURRENTLY não roda dentro de transação: por isso um único comando por migration.
-- Reverter: DROP INDEX CONCURRENTLY IF EXISTS "KitItem_productId_idx";
CREATE INDEX CONCURRENTLY IF NOT EXISTS "KitItem_productId_idx" ON "KitItem"("productId");
