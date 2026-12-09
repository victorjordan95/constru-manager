-- Versão do link público de arquivo: 0 mantém os tokens já emitidos válidos.
ALTER TABLE "WorkFile" ADD COLUMN "linkVersion" INTEGER NOT NULL DEFAULT 0;

-- Valor abatido pelo desconto à vista escolhido no aceite (centavos).
ALTER TABLE "Sale" ADD COLUMN "cashDiscountAmount" INTEGER NOT NULL DEFAULT 0;
