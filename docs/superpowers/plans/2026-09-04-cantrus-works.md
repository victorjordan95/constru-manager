# Plano de Implementação: Cantrus Fase 4 — Obras e cronograma

> **Para execução:** use a skill `superpowers:executing-plans` e avance tarefa por tarefa, mantendo o ciclo RED → GREEN → REFACTOR. Não marque uma tarefa como concluída sem executar o comando de verificação indicado.

**Objetivo:** entregar acompanhamento de obras nascido de vendas aceitas, com etapas, modelos, progresso, atraso, observações, histórico, permissões e telas responsivas.

**Arquitetura:** Prisma/PostgreSQL no servidor, Express + Zod por domínio, TanStack Query no cliente, TanStack Router, e `AuditEvent` para histórico. O worktree é `.worktrees/codex/cantrus-pr7-works`.

**Regra de domínio:** `Work.saleId` único; aceite de orçamento cria Sale + Work na mesma transação; cliente e total são derivados de Quote/Sale.

## Tarefa 1: Registrar baseline, spec e detector visual

**Arquivos:** `docs/superpowers/specs/2026-09-04-cantrus-works-design.md`, este plano, `.impeccable/` somente se houver artefato solicitado pelo detector.

1. Confirmar a árvore/branch e rodar `git diff --check`.
2. Rodar o detector Impeccable disponível sobre `client/src/features/finance/FinanceDashboardPage.tsx`, `client/src/features/finance/ReceivePaymentModal.tsx` e `client/src/features/finance/CashBookPage.tsx`. Se o CLI `critique` não existir, registrar a limitação e complementar com inspeção de navegador.
3. Preservar os artefatos já existentes no diretório principal (`PRODUCT.md`, `.impeccable/`, `changelog.html`, `.claude/settings.local.json`).

**Verificação:** detector executado ou limitação documentada; `git diff --check` sem saída.

## Tarefa 2: Criar o modelo Prisma e a migração

**Arquivos:** `server/src/prisma/schema.prisma`, `server/src/prisma/migrations/<timestamp>_add_works/migration.sql`.

1. Escrever primeiro testes de serviço que esperem `Work`, `WorkStage`, modelo, nota e seus estados.
2. Adicionar enums:

```prisma
enum WorkStatus { PLANNING IN_PROGRESS PAUSED COMPLETED CANCELLED }
enum WorkStageStatus { PENDING IN_PROGRESS COMPLETED CANCELLED }
```

3. Adicionar relações inversas em `Organization`, `User` e `Sale`.
4. Criar os cinco modelos com FKs, cascatas apropriadas, `Work.saleId @unique`, índices de organização/status/prazo e unicidade `(workId, order)` e `(templateId, order)`.
5. Gerar a migração SQL; a migração deve ser segura para banco existente e não inserir obras para vendas históricas sem decisão explícita.
6. Gerar o cliente Prisma e confirmar que o TypeScript reconhece os novos enums/modelos.

**Verificação:** `npx prisma validate`, `npx prisma generate`, teste de migração limpa via banco E2E quando a infraestrutura estiver disponível.

## Tarefa 3: Implementar regras puras de progresso e atraso com TDD

**Arquivos:** `server/src/features/works/works.utils.ts`, `server/src/features/works/works.utils.test.ts`.

1. RED: escrever testes para `calculateProgress`, `isStageOverdue`, `isWorkOverdue` e `getNextStage` cobrindo lista vazia, canceladas, etapa concluída, prazo hoje e prazo passado.
2. GREEN: implementar funções puras sem consultar Prisma:

```ts
export function calculateProgress(stages: Array<{ status: WorkStageStatus }>): number
export function isStageOverdue(stage: { dueDate: Date | null; status: WorkStageStatus }, now: Date): boolean
export function isWorkOverdue(input: { plannedEndAt: Date | null; status: WorkStatus; stages: Array<{ dueDate: Date | null; status: WorkStageStatus }> }, now: Date): boolean
export function getNextStage(stages: Array<{ order: number; dueDate: Date | null; status: WorkStageStatus }>): ...
```

3. REFACTOR: centralizar comparação no início do dia e manter resultado percentual inteiro entre 0 e 100.

**Verificação:** `npm test -- works.utils.test.ts` no diretório `server`.

## Tarefa 4: Definir contratos, serviço e rotas de consulta

**Arquivos:** `server/src/features/works/works.types.ts`, `works.service.ts`, `works.controller.ts`, `works.routes.ts`, `server/src/app.ts`.

1. RED: adicionar testes de rota para lista/detalhe, `404` cross-tenant e validação Zod.
2. Criar schemas Zod:

```ts
export const workQuerySchema = z.object({ status: z.enum([...]).optional(), search: z.string().trim().max(120).optional() })
export const updateWorkSchema = z.object({ name: z.string().trim().min(1).max(120), address: z.string().trim().max(240).nullable(), responsibleUserId: z.string().nullable(), plannedStartAt: z.coerce.date().nullable(), plannedEndAt: z.coerce.date().nullable(), status: workStatusSchema })
export const createStageSchema = z.object({ name: z.string().trim().min(1).max(120), responsibleUserId: z.string().nullable().optional(), dueDate: z.coerce.date().nullable().optional() })
```

3. Implementar `listWorks(organizationId, filters)` e `getWork(id, organizationId)` com `include` consistente e DTO que contém `clientName`, `quoteNumber`, `total`, `paidAmount`, `progress`, `nextStage`, `overdue`.
4. Verificar responsável na organização antes de salvar. Datas finais anteriores ao início retornam erro de validação de domínio.
5. Conectar `worksRouter` em `/works` depois de autenticação e assinatura ativa.
6. Autorizar leitura para `ADMIN`, `SALES`, `FINANCE`; escrita operacional para `ADMIN`, `SALES`.

**Verificação:** testes de rota vermelhos antes da implementação, depois verdes; `npm test -- works.routes.test.ts`.

## Tarefa 5: Criar Obra atomicamente no aceite do orçamento

**Arquivos:** `server/src/features/quotes/quotes.service.ts`, `server/src/features/quotes/quotes.routes.test.ts` ou novo teste de integração de aceite, `works.service.test.ts` se necessário.

1. RED: testar que aceitar um orçamento cria uma obra com `saleId`, `name`, status `PLANNING`, e que falha de criação da obra reverte a venda/aceite.
2. Dentro da transação existente, logo depois de criar `sale`, criar `work` com `organizationId`, `saleId`, `name: quote.name ?? \`Obra #${quote.quoteNumber}\`` e status `PLANNING`.
3. Registrar `WORK_CREATED` em `AuditEvent` com `quoteId` e `saleId`.
4. Manter o retorno atual do aceite compatível, adicionando o detalhe da obra apenas se o contrato do cliente já suportar; não quebrar consumidores de `quote`/`stockWarnings`.
5. Garantir o erro `ALREADY_ACCEPTED` antes da criação evita duplicação.

**Verificação:** teste de aceite focado; suíte completa de quotes; consulta posterior em `GET /works`.

## Tarefa 6: Implementar mutações de obra e etapas

**Arquivos:** `works.types.ts`, `works.service.ts`, `works.controller.ts`, `works.routes.ts`, testes de serviço/rotas.

1. RED: cobrir atualização de obra, criação de etapa, conclusão, reordenação, remoção de etapa não iniciada, bloqueio de remoção de etapa iniciada e cross-tenant.
2. Implementar funções:

```ts
updateWork(id: string, organizationId: string, actorUserId: string, input: UpdateWorkInput)
createStage(workId: string, organizationId: string, actorUserId: string, input: CreateStageInput)
updateStage(workId: string, stageId: string, organizationId: string, actorUserId: string, input: UpdateStageInput)
reorderStages(workId: string, organizationId: string, actorUserId: string, stageIds: string[])
deleteStage(workId: string, stageId: string, organizationId: string, actorUserId: string)
```

3. Usar transação para mutações que alteram `order`; exigir que a lista de reordenação contenha exatamente as etapas atuais.
4. Ao mudar status da etapa para `COMPLETED`, preencher `completedAt`; ao reabrir, limpar `completedAt`.
5. Registrar eventos de auditoria com metadados mínimos e sem dados sensíveis.

**Verificação:** testes de serviço/rota focados; `npm run build` no servidor.

## Tarefa 7: Implementar modelos e observações

**Arquivos:** `works.service.ts`, `works.controller.ts`, `works.routes.ts`, testes.

1. RED: testar criação/edição/desativação de modelo, ordenação de suas etapas, aplicação à obra com `defaultDays`, nota vazia rejeitada e modelo cross-tenant rejeitado.
2. Implementar contratos:

```ts
createTemplate(organizationId: string, actorUserId: string, input: TemplateInput)
updateTemplate(id: string, organizationId: string, actorUserId: string, input: TemplateInput)
deactivateTemplate(id: string, organizationId: string, actorUserId: string)
applyTemplate(workId: string, templateId: string, organizationId: string, actorUserId: string)
addWorkNote(workId: string, organizationId: string, actorUserId: string, body: string)
listTemplates(organizationId: string)
```

3. A aplicação cria cópias independentes, em uma transação, calculando prazo relativo apenas quando a obra possui `plannedStartAt`; caso contrário o prazo fica nulo.
4. Retornar histórico combinando `AuditEvent` da entidade `Work`/`WorkStage`/`WorkNote`, ordenado do mais recente.

**Verificação:** testes de serviço e rotas; build do servidor.

## Tarefa 8: Criar API/hooks/tipos do cliente

**Arquivos:** `client/src/features/works/types.ts`, `api.ts`, `hooks.ts`.

1. RED: testes de funções de formatação/filtragem e hooks com o padrão existente do React Query.
2. Criar tipos de resposta e funções Axios para todos os endpoints.
3. Invalidar `['works']` após qualquer mutação; invalidar `['works', id]` para detalhe.
4. Preservar datas em strings ISO na fronteira API e formatar somente na UI.

**Verificação:** `npm test -- works` no diretório `client` e TypeScript sem erros.

## Tarefa 9: Construir painel e detalhe com os guardrails visuais

**Arquivos:** `client/src/features/works/WorksListPage.tsx`, `WorkDetailPage.tsx`, `WorkStageEditor.tsx`, `WorkStatusBadge.tsx`, `WorksTemplatesPage.tsx`, `client/src/styles/tokens.scss` ou `App.css` somente quando necessário.

1. RED: testes de componente para loading/erro/vazio, filtro, card atrasado, atualização de status, conclusão de etapa, nota e aplicação de modelo.
2. Implementar `/works` com quatro métricas, busca, filtros e tabela responsiva que se torna cards em viewport estreita.
3. Implementar `/works/$id` com breadcrumb, cabeçalho, timeline vertical, edição inline e painel de detalhes.
4. Usar texto + ícone + cor para atraso/status; garantir foco visível, labels associados e botões com estados disabled/loading.
5. Implementar `/works/templates` para ADMIN; no detalhe, botão “Aplicar modelo” usa `select`/painel inline e não bloqueia a leitura da obra.
6. Usar `usePageTitle`, `PageLoading`, `EmptyState`, `useToast` e padrões existentes; não introduzir dependência de ícones ou biblioteca visual nova.
7. Atualizar `router/index.tsx`, `router/permissions.ts` e `AppLayout.tsx`; adicionar item “Obras” na seção Operacional para `ADMIN`, `SALES`, `FINANCE` e subitem de modelos para `ADMIN`.

**Verificação:** testes Vitest, `npm run lint`, `npm run build`; detector Impeccable no novo markup.

## Tarefa 10: E2E dos fluxos e análise visual no navegador

**Arquivos:** `e2e/specs/works.spec.ts`, `e2e/auth.setup.ts` se precisar de storage state, `e2e/global-setup.ts` somente para dados determinísticos.

1. Criar fixture determinística que aceite um orçamento admin e obtenha a obra criada.
2. E2E desktop: login → aceitar orçamento → abrir Obras → ver cliente/valor/progresso → editar endereço/datas → criar duas etapas → reordenar → concluir → verificar progresso/“Concluída” sugerida → adicionar nota.
3. E2E atraso: criar etapa com prazo anterior e verificar texto “Atrasada” e filtro de atrasadas.
4. E2E modelo: criar modelo ADMIN → aplicar na obra → verificar cópia das etapas; login FINANCE → consultar lista/detalhe e confirmar ausência de controles de edição.
5. E2E mobile 390px: abrir lista/detalhe, garantir `document.body.scrollWidth <= window.innerWidth`, usar cards/timeline e concluir uma etapa.
6. Capturar screenshots de referência em desktop/mobile quando a análise visual exigir; revisar hierarquia, overflow, foco, erro, vazio e estados de carregamento.
7. Rodar `npm run e2e` e, se falhar, aplicar `superpowers:systematic-debugging` antes de alterar código.

**Verificação:** `npx playwright test --config e2e/playwright.config.ts e2e/specs/works.spec.ts`; depois suíte E2E completa.

## Tarefa 11: Verificação final e documentação durável

1. Rodar servidor: testes focados, suíte completa e `npm run build`.
2. Rodar cliente: testes focados, suíte completa, lint e build.
3. Rodar E2E completo, migration limpa e `git diff --check`.
4. Rodar `npx impeccable detect --json` no novo conjunto de telas e registrar a crítica manual baseada em evidência do navegador.
5. Revisar permissões, cross-tenant, duplicidade de aceite e regressões de Financeiro/Orçamentos.
6. Atualizar wiki `Cantrus Fase 4 Obras 2026-09.md`, `wiki/index.md` e `log.md`, com links para Fase 3, vendas e decisões de produto.
7. Só então preparar commit da branch `codex/cantrus-pr7-works`; não fazer merge/deploy sem a validação do usuário.

**Critério de saída:** todos os testes e builds verdes, E2E desktop/mobile verde, crítica visual sem achados bloqueadores e documentação atualizada.
