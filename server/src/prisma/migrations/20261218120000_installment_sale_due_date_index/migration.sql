-- Índice criado sem bloquear escritas (CONCURRENTLY) e repetível (IF NOT EXISTS).
-- CONCURRENTLY não roda dentro de transação: por isso um único comando por migration.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Installment_saleId_dueDate_idx" ON "Installment"("saleId", "dueDate");
