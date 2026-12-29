-- Índice para achar as saídas de estoque de um orçamento (exclusão do orçamento).
-- Reverter: DROP INDEX CONCURRENTLY IF EXISTS "StockMovement_quoteId_idx";
CREATE INDEX CONCURRENTLY IF NOT EXISTS "StockMovement_quoteId_idx" ON "StockMovement"("quoteId");
