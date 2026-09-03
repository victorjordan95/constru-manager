# Cantrus Fase 3 — Plano de implementação

> Executar este plano na branch `codex/cantrus-pr6-finance`, partindo de `8c5fec4`. Cada tarefa segue TDD: primeiro teste que falha, depois implementação mínima, depois verificação focalizada.

## 1. Baseline e contratos

- [ ] Confirmar migrações/seed/build herdados da PR5 em banco de teste limpo.
- [ ] Criar testes vermelhos para soma de parcelas, saldo de recebimentos, status vencido, idempotência e reconciliação.
- [ ] Registrar a fórmula do painel no design aprovado em `docs/superpowers/specs/2026-09-03-cantrus-finance-design.md`.

Comandos: `npx prisma migrate status`, `npm run build` em `server/` e `npm test -- --run` em `client/`.

## 2. Modelo e migração financeira

- [ ] Adicionar `Sale.paidAmount`, `Installment.paidAmount`, `SalePayment`, `CashTransaction.salePaymentId` e `AuditEvent` ao Prisma.
- [ ] Adicionar relações/índices por organização e chaves de idempotência.
- [ ] Criar migration reversível/compatível; valores existentes começam com `paidAmount = 0` e nenhum caixa histórico é reclassificado.
- [ ] Gerar Prisma Client e testar `migrate deploy` em PostgreSQL.

Arquivos principais: `server/src/prisma/schema.prisma`, `server/src/prisma/migrations/*`.

## 3. Conversão de orçamento e auditoria

- [ ] Completar a validação de entrada, parcelas e total no service de quotes.
- [ ] Manter lock da quote, criação de sale/parcelas, estoque e auditoria na mesma transação.
- [ ] Tornar a resposta concorrente determinística (`200` + `ALREADY_ACCEPTED`, sem `500`).
- [ ] Adicionar helper transacional de auditoria com actor opcional e propagar `userId` do controller.

Testes: aceite concorrente, total incompatível, entrada maior, ausência de parcela, isolamento e evento de conversão.

## 4. Recebimentos parciais e idempotentes

- [ ] Criar schemas para valor/data/método/observação e validar `Idempotency-Key`.
- [ ] Implementar lock do alvo, busca da chave existente, limite pelo saldo, criação de `SalePayment` + `CashTransaction` e atualização de saldos em uma transação.
- [ ] Refatorar `payInstallment` para usar o mesmo domínio, preservando o endpoint legado.
- [ ] Adicionar rotas/controller de pagamento por parcela e por venda.
- [ ] Cobrir repetição, concorrência, pagamento parcial/final, pagamento acima do saldo, tenant e falha transacional.

Arquivos principais: `server/src/features/finance/*`, `server/src/lib/*`, `server/src/features/quotes/quotes.controller.ts`.

## 5. Despesas, vencidos e reconciliação

- [ ] Auditar criação/edição/desativação de despesas, pagamento de `ExpenseLog`, saldo inicial e lançamentos manuais.
- [ ] Calcular saldo restante/status derivado sem contar pagamento duas vezes.
- [ ] Criar `GET /finance/receivables` com filtros de período, cliente e situação.
- [ ] Expandir `GET /finance/summary` com `metrics` e linhas de recebíveis; preservar o contrato legado usado pela tela atual.
- [ ] Criar `GET /finance/audit` com paginação/limite seguro e escopo por organização.
- [ ] Testar métricas contra lançamentos reais e verificar que despesas fixas/avulsas não duplicam previsão.

## 6. Layout e fluxo frontend

- [ ] Atualizar tipos/API/hooks de financeiro.
- [ ] Reestruturar `FinanceDashboardPage` com filtros, cards de métricas, recebíveis e despesas usando a direção Impeccable aprovada.
- [ ] Criar modal de recebimento parcial com valor restante, chave de idempotência por tentativa e feedback acessível.
- [ ] Manter Livro caixa e telas existentes funcionando; atualizar invalidação de queries após pagamento.
- [ ] Adicionar rota/tela compacta de auditoria se o contrato final exigir consulta visual.
- [ ] Cobrir utilitários e layout em viewport estreito; executar auditoria visual Impeccable nos arquivos alterados.

## 7. Verificação e gate

- [ ] Server: testes focados financeiros, suíte completa, build TypeScript.
- [ ] Client: testes completos, lint e build Vite.
- [ ] E2E: conversão, parcela parcial/final, idempotência, filtros/reconciliação, despesas e mobile 390px.
- [ ] `git diff --check`, status da migration e revisão independente antes de merge.
- [ ] Atualizar baseline/wiki/log com evidências; só depois decidir integração e produção.
