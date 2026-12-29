-- Liga a saída de estoque ao orçamento que a gerou, em vez de achar pelo texto do "reason".
-- Aditiva: coluna nova, opcional, sem FK (o orçamento pode ser excluído depois).
-- Reverter: ALTER TABLE "StockMovement" DROP COLUMN IF EXISTS "quoteId";
ALTER TABLE "StockMovement" ADD COLUMN IF NOT EXISTS "quoteId" TEXT;

-- Preenche as saídas antigas a partir do texto gravado pela aprovação ("Aprovação do orçamento <id>").
-- Idempotente: pode rodar de novo sem efeito colateral.
UPDATE "StockMovement"
SET "quoteId" = substring("reason" FROM '^Aprovação do orçamento (.+)$')
WHERE "quoteId" IS NULL
  AND "type" = 'OUTFLOW'
  AND "reason" LIKE 'Aprovação do orçamento %';
