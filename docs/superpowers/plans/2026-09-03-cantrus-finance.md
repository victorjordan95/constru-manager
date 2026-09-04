# Cantrus Fase 3 — Plano de implementação

> Executar este plano na branch `codex/cantrus-pr6-finance`, partindo do PR5 endurecido em `f376484`. Cada tarefa segue TDD: primeiro teste que falha, depois implementação mínima, depois verificação focalizada.

## 1. Baseline e contratos

- [x] Confirmar migrações/seed/build herdados da PR5 em banco de teste limpo.
- [x] Criar testes vermelhos para soma de parcelas, saldo de recebimentos, status vencido, idempotência e reconciliação.
- [x] Registrar a fórmula do painel no design aprovado em `docs/superpowers/specs/2026-09-03-cantrus-finance-design.md`.

Comandos: `npx prisma migrate status`, `npm run build` em `server/` e `npm test -- --run` em `client/`.

## 2. Modelo e migração financeira

- [x] Adicionar `Sale.paidAmount`, `Installment.paidAmount`, `SalePayment`, `CashTransaction.salePaymentId` e `AuditEvent` ao Prisma.
- [x] Adicionar relações/índices por organização e chaves de idempotência.
- [x] Criar migration compatível; recebimentos legados são backfillados no ledger, contadores novos começam em zero e nenhum caixa histórico é reclassificado.
- [x] Gerar Prisma Client e testar `migrate deploy` em PostgreSQL.

Arquivos principais: `server/src/prisma/schema.prisma`, `server/src/prisma/migrations/*`.

## 3. Conversão de orçamento e auditoria

- [x] Completar a validação de entrada, parcelas e total no service de quotes.
- [x] Manter lock da quote, criação de sale/parcelas, estoque e auditoria na mesma transação.
- [x] Tornar a resposta concorrente determinística (`200` + `ALREADY_ACCEPTED`, sem `500`).
- [x] Adicionar helper transacional de auditoria com actor opcional e propagar `userId` do controller.

Testes: aceite concorrente, total incompatível, entrada maior, ausência de parcela, isolamento e evento de conversão.

## 4. Recebimentos parciais e idempotentes

- [x] Criar schemas para valor/data/método/observação e validar `Idempotency-Key`.
- [x] Implementar lock do alvo, busca da chave existente, limite pelo saldo, criação de `SalePayment` + `CashTransaction` e atualização de saldos em uma transação.
- [x] Refatorar `payInstallment` para usar o mesmo domínio, preservando o endpoint legado.
- [x] Adicionar rotas/controller de pagamento por parcela e por venda.
- [x] Cobrir repetição, concorrência entre alvos, pagamento parcial/final, pagamento acima do saldo, tenant e falha transacional.

Arquivos principais: `server/src/features/finance/*`, `server/src/lib/*`, `server/src/features/quotes/quotes.controller.ts`.

## 5. Despesas, vencidos e reconciliação

- [x] Auditar criação/edição/desativação de despesas, pagamento de `ExpenseLog`, saldo inicial e lançamentos manuais.
- [x] Calcular saldo restante/status derivado sem contar pagamento duas vezes.
- [x] Criar `GET /finance/receivables` com filtros de período, cliente e situação.
- [x] Expandir `GET /finance/summary` com `metrics` e linhas de recebíveis; preservar o contrato legado usado pela tela atual.
- [x] Criar `GET /finance/audit` com paginação/limite seguro e escopo por organização.
- [x] Testar métricas contra lançamentos reais e verificar que despesas fixas/avulsas não duplicam previsão.

## 6. Layout e fluxo frontend

- [x] Atualizar tipos/API/hooks de financeiro.
- [x] Reestruturar `FinanceDashboardPage` com filtros, cards de métricas, recebíveis e despesas usando a direção Impeccable aprovada.
- [x] Criar modal de recebimento parcial com valor restante, chave de idempotência por tentativa e feedback acessível.
- [x] Manter Livro caixa e telas existentes funcionando; atualizar invalidação de queries após pagamento.
- [x] Manter a consulta de auditoria como endpoint seguro; a tela compacta fica fora do escopo visual desta fase.
- [x] Cobrir layout em viewport estreito e executar detecção Impeccable focada nos arquivos alterados.

## 7. Verificação e gate

- [x] Server: testes focados financeiros, suíte completa, build TypeScript.
- [x] Client: testes completos, lint e build Vite.
- [x] E2E: conversão, parcela parcial/final, idempotência, filtros/reconciliação, despesas e mobile 390px.
- [x] `git diff --check`, migration limpa e revisão independente antes de merge.
- [x] Atualizar baseline/wiki/log com evidências; só depois decidir integração e produção.

### Evidência do gate — 2026-09-03

- Server: 25 suítes, 307 testes; build TypeScript aprovado.
- Finance focalizado: 11 testes, incluindo intervalo de despesas em múltiplos meses e concorrência entre venda/parcela.
- Client: 9 arquivos, 54 testes; lint e build Vite aprovados.
- E2E: 21 cenários aprovados em banco PostgreSQL recriado, com seed, conversão, pagamentos, despesas, caixa, links públicos e viewport 390px.
- Migration: 23 migrations aplicadas sem pendências em banco limpo; backfill legado e constraints financeiros incluídos.
- Impeccable: `npx impeccable detect --json client/src/features/finance` retornou `[]`.
- Revisão independente: nenhum P0; achados de concorrência, escopo multiempresa, filtros, API e invariantes foram corrigidos e cobertos.
