# Cantrus PR6 — Baseline de entrega financeira

**Data:** 2026-09-03  
**Branch:** `codex/cantrus-pr6-finance`  
**Base funcional:** PR5 endurecido em `f376484`

## Escopo entregue

- Ledger imutável de `SalePayment`, saldos de venda/parcela e um lançamento de caixa por recebimento.
- Pagamento parcial/final, idempotência por organização, locks por venda e validação de limite contratual.
- Backfill de recebimentos legados com restauração de contadores, `paidAt`/`PAID` e vínculo ao caixa histórico sem reclassificar a origem.
- Auditoria de venda, recebimentos, despesas, saldo inicial e lançamentos manuais.
- Recebíveis tenant-safe, filtros de período/cliente/situação e métricas reconciliadas.
- Painel financeiro com modal acessível, Livro caixa compatível, estados de erro e layout 390px.

## Evidências

- Server focalizado: 11 testes aprovados.
- Server completo: 25 suítes / 307 testes aprovados.
- Server build TypeScript: aprovado.
- Client: 9 arquivos / 54 testes aprovados.
- Client lint: aprovado.
- Client build Vite: aprovado.
- E2E: 21 cenários aprovados em banco PostgreSQL limpo, incluindo migração, seed, conversão, pagamentos, despesas, caixa, links públicos e viewport 390px.
- Migration: 23 migrations aplicadas com sucesso; constraints de valor positivo e limites de saldo aplicadas.
- Impeccable focado: `npx impeccable detect --json client/src/features/finance` retornou `[]`.

## Revisão independente

Faraday encontrou inicialmente riscos de backfill legado, corrida entre pagamento de venda/parcela, bypass de entrada, filtros, escopo por organização, null em vencimento e tratamento de erro no frontend. Todos foram tratados no código e nos testes desta fase; a revisão não apontou P0.

## Próxima fase

O próximo ciclo é a Fase 4: entidade Obra vinculada à venda, etapas, progresso, responsáveis, prazos e dashboard de obras atrasadas/em andamento/concluídas. Ver [[Cantrus Fase 4 Obras 2026-09]] quando criada.
