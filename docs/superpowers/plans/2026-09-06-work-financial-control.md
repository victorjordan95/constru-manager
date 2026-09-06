# Work Financial Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar gastos detalhados, pagamentos parciais, orçamento versionado e fechamento financeiro auditável por obra.

**Architecture:** Manter `WorkCost` como compromisso e criar registros filhos para pagamentos. Criar snapshots separados para revisões de orçamento e fechamento, reutilizando o painel, upload privado, Livro Caixa e auditoria existentes.

**Tech Stack:** PostgreSQL, Prisma, Express, Zod, React, TanStack Query, jsPDF, Vitest e Jest/Supertest.

**Spec:** `docs/superpowers/specs/2026-09-06-work-financial-control-design.md`

## Global Constraints

- Valores monetários permanecem em centavos inteiros.
- Toda leitura e escrita deve validar `organizationId` pela obra.
- Rotas atuais de custo e pagamento integral permanecem compatíveis.
- Nenhum fechamento é alterado depois de criado.

---

### Task 1: Gastos detalhados e pagamentos parciais

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Create: `server/src/prisma/migrations/20260906100000_work_financial_control/migration.sql`
- Modify: `server/src/features/works/work-commercial.service.ts`
- Modify: `server/src/features/works/work-commercial.routes.ts`
- Test: `server/src/features/works/work-commercial.integration.test.ts`

**Interfaces:**
- Consumes: obra, gasto, arquivo privado e Livro Caixa existentes.
- Produces: `WorkCostPayment`, `addCostPayment()` e `removeCostPayment()`.

- [ ] Escrever integração que cria gasto detalhado e falha porque os novos campos ainda não são persistidos.
- [ ] Executar `npm test -- work-commercial.integration.test.ts --runInBand` no servidor e confirmar a falha esperada.
- [ ] Adicionar schema, migração, validação e resposta dos campos detalhados.
- [ ] Escrever integração de dois pagamentos, excesso, idempotência e estorno e confirmar a falha.
- [ ] Implementar os pagamentos transacionais com uma saída de caixa por pagamento e status derivado.
- [ ] Reexecutar a integração e confirmar aprovação.

### Task 2: Orçamento versionado e fechamento

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Modify: `server/src/prisma/migrations/20260906100000_work_financial_control/migration.sql`
- Modify: `server/src/features/works/work-commercial.service.ts`
- Modify: `server/src/features/works/work-commercial.routes.ts`
- Test: `server/src/features/works/work-commercial.integration.test.ts`

**Interfaces:**
- Consumes: linhas de orçamento, gastos e pagamentos.
- Produces: `createBudgetRevision()`, `getClosingCheck()`, `createFinancialClosure()` e snapshots retornados em `getCosts()`.

- [ ] Escrever integrações de versão-base, revisão, bloqueios do fechamento e snapshot imutável.
- [ ] Executar o teste direcionado e confirmar as falhas por rotas ausentes.
- [ ] Implementar snapshots transacionais e cálculo da conferência.
- [ ] Reexecutar o teste e confirmar aprovação.

### Task 3: Vínculo comercial posterior

**Files:**
- Modify: `server/src/features/works/work-commercial.service.ts`
- Modify: `server/src/features/works/work-commercial.routes.ts`
- Test: `server/src/features/works/work-commercial.integration.test.ts`

**Interfaces:**
- Consumes: `Work.saleId`, `Sale.work` e organização da venda.
- Produces: `linkWorkSale()`.

- [ ] Escrever integração para vínculo válido e conflitos entre empresas, obra/venda já vinculadas e orçamento não aceito.
- [ ] Executar o teste e confirmar falha por rota ausente.
- [ ] Implementar o vínculo transacional e o evento de auditoria.
- [ ] Reexecutar a integração e confirmar aprovação.

### Task 4: Painel, comprovante e exportações

**Files:**
- Modify: `client/src/features/works/WorkCostsPanel.tsx`
- Modify: `client/src/features/works/work-commercial.css`
- Modify: `client/src/features/works/workReportPdf.ts`
- Modify: `client/src/features/works/work-csv.ts`
- Test: `client/src/features/works/work-cost-summary.test.ts`
- Test: `client/src/features/works/workReportPdf.test.ts`
- Modify: `e2e/specs/works-independent.spec.ts`

**Interfaces:**
- Consumes: resposta ampliada de `GET /works/:id/costs` e upload de `WorkFile`.
- Produces: formulário detalhado, modal de pagamento, versões, conferência, fechamento e exports completos.

- [ ] Escrever testes dos cálculos de total, saldo e bloqueios e confirmar falha.
- [ ] Implementar helpers puros e reexecutar os testes até aprovarem.
- [ ] Atualizar painel e PDF/CSV com os novos dados e ações.
- [ ] Atualizar a jornada E2E para pagar em duas partes e fechar financeiramente.
- [ ] Executar testes frontend, lint, build e E2E direcionado.

### Task 5: Regressão e documentação

**Files:**
- Modify: `C:/freela/contenta-ui/contenta/wiki/Cantrus Fluxo de Obra e Lacunas 2026-09.md`
- Modify: `C:/freela/contenta-ui/contenta/log.md`

**Interfaces:**
- Consumes: implementação e evidências das tarefas anteriores.
- Produces: registro durável do comportamento entregue.

- [ ] Executar suítes completas de backend e frontend, `git diff --check` e revisar a migração.
- [ ] Registrar resultados e limitações reais na wiki.
- [ ] Revisar o diff final e informar arquivos, testes e riscos materiais.
