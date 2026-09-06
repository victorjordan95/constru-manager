# Independent Works Implementation Plan

**Goal:** Cadastrar e acompanhar obras independentemente de orçamentos.
**Architecture:** Evoluir Work e preservar custos existentes; agregações financeiras no painel da obra; navegação agrupada na shell.
**Tech Stack:** Prisma/PostgreSQL, Express/Zod, React/TanStack, Recharts, Jest/Vitest/Playwright.
**Spec:** docs/superpowers/specs/2026-09-05-independent-works-design.md

## Constraints

Preservar alterações locais anteriores. Sem vendas fictícias. Isolamento por organização e permissões existentes. Sem deploy. Testes em 127.0.0.1:5433/constru_manager_test.

## Tasks

- [ ] Cobrir POST /works antes da implementação: criação só com nome, venda ausente, área/tipo/características, cliente externo rejeitado, FINANCE proibido e leitura tenant-safe. Arquivo server/src/features/works/works-independent.integration.test.ts.
- [ ] Alterar schema e migration: workNumber autoincrement único, saleId opcional/SetNull, clientId opcional, propertyType, areaM2 e description. Adaptar works.service.ts, controller/types/routes, resumo comercial nullable e bloqueio de aditivos sem contrato.
- [ ] Implementar WorkCreateForm e WorkPropertyFields; atualizar listagem, detalhe, tipos, API/hooks e relatório para dados independentes.
- [ ] Testar agregação de gastos antes de implementar WorkCostCharts: excluir cancelados, agrupar pagos por paidAt, comparar orçamento e gastos por etapa. Integrar categorias sugeridas e indicadores sem receita.
- [ ] Agrupar AppLayout por seções acessíveis; abrir grupo da rota atual, preservar links por papel e acesso secundário aos modelos.
- [ ] Rodar migrações, Jest direcionado, Vitest, lint/build e E2E de criação manual, custos, características e menu em desktop/mobile. Revisar diff, atualizar wiki e registrar evidências finais.
