# Radar da Obra: central de pendências Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o Radar da Obra, que transforma atrasos, estouro de orçamento e comprovantes faltantes em briefing, próximas ações e jornadas de resolução.

**Architecture:** Um endpoint autenticado deriva pendências e projeções de Radar dos dados existentes, com autorização por categoria e isolamento por organização. Regras puras organizam briefing, até três ações e concentração por obra. React Query alimenta Radar/Foco/Lista, com consulta individual para verificar resolução sem depender da paginação.

**Tech Stack:** TypeScript, Express 5, Prisma 6/PostgreSQL, Zod, React 19, TanStack Router/Query, Jest, Vitest e Playwright já instalados.

**Spec:** `docs/superpowers/specs/2026-10-11-central-pendencias-design.md`.

**Estado:** execução autorizada pelo pedido “implemente” em 11/10/2026 e implementada na branch `codex/radar-da-obra`, partindo de `09e1c74`. As seis entregas foram realizadas em worktree isolado. Os checklists abaixo preservam o roteiro original; o registro efetivo de execução, comandos, resultados e revisão está em [evidências](../../audit-evidence/central-pendencias-2026-10-11.md).

**Revisão 2:** atende ao pedido “seja mais criativo”. A tarefa 2 inclui projeção de ações por papel; tarefa 4 ganha briefing e modo foco. As quatro regras originais continuam como base. Evoluções futuras estão separadas na spec e não são tarefas do MVP.

## Global Constraints

- Dia civil de negócio: `America/Sao_Paulo`, via `businessDay()` existente; valores em centavos inteiros.
- MVP: quatro regras fixas, página `/pending`, ADMIN/SALES/FINANCE, sem SUPER_ADMIN.
- `organizationId` vem exclusivamente da sessão validada. A central também passa pelo guard de assinatura ativa.
- SALES não recebe recebíveis, seus valores ou contadores; FINANCE não ganha edição de etapa nem upload/vínculo de comprovante.
- Sem migração prevista. Sem nova dependência, cron, fila, websocket, tabela de alertas ou envio externo.
- Filtros: type, priority, workId, q, page e pageSize; regras, totais e paginação no servidor. view=radar|focus|all é estado da interface.
- Radar: briefing factual por templates, até três próximas ações executáveis pelo papel e quadro de até seis obras, projetados antes da paginação.
- Pular ação no modo foco não resolve pendência nem persiste dispensa. Só declarar resolução depois de verificar a condição exata da origem.
- Prioridades: URGENT para atraso/estouro; ATTENTION para comprovante faltante.
- Obra sem orçamento não gera estouro. Entrada/à vista sem prazo não geram atraso.
- Preservar alterações locais preexistentes de LandingPage e documento HTML. Não incluir esses arquivos em commits desta feature.

## Review Focus

1. Parcela devida hoje às 22h de Brasília não está vencida apesar da data UTC seguinte — testes da tarefa 1.
2. SALES usa busca e parâmetros de tipo para inferir recebíveis de terceiros — resposta filtrada e 403 na tarefa 2.
3. Universo com mais de 100 registros perde pendências por limite do financeiro — fixture e paginação na tarefa 2.
4. Arquivo de outra obra ou vínculo em obra fechada altera comprovante — validação/lock na tarefa 3.
5. Link direto encontra item fora do mês atual ou escondido em seção colapsada — jornada da tarefa 5.

## Preparação da execução

- [ ] Ler spec e plano completos; conferir `git status --short`, HEAD e instruções atuais. Se o código mudou desde `09e1c74`, atualizar somente as referências afetadas antes de implementar.
- [ ] Usar checkout isolado conforme o fluxo de worktree do projeto ao iniciar código; documentação não exige checkout novo.
- [ ] Confirmar banco local isolado antes de testes de integração. Não imprimir `.env` nem usar credenciais/banco de produção.
- [ ] Estabelecer baseline com builds e testes atuais. Registrar falhas preexistentes separadamente.

## Contratos entre tarefas

`server/src/features/pending/pending.types.ts` define o contrato de domínio; `client/src/features/pending/types.ts` espelha apenas o DTO público, sem importar runtime do servidor.

```ts
export type PendingType = 'STAGE_OVERDUE' | 'RECEIVABLE_OVERDUE'
  | 'WORK_OVER_BUDGET' | 'MISSING_RECEIPT'
export type PendingPriority = 'URGENT' | 'ATTENTION'
export type PendingRole = 'ADMIN' | 'SALES' | 'FINANCE'
export type PendingQuery = {
  type?: PendingType; priority?: PendingPriority; q?: string; workId?: string
  page: number; pageSize: number
}
export type PendingTarget =
  | { kind: 'WORK_STAGE'; workId: string; stageId: string }
  | { kind: 'RECEIVABLE'; installmentId: string }
  | { kind: 'WORK_COSTS'; workId: string }
  | { kind: 'WORK_RECEIPT'; workId: string; costId: string }
export type PendingItem = {
  id: string; type: PendingType; priority: PendingPriority
  title: string; description: string
  work: { id: string; name: string; code: string } | null
  client: { id: string; name: string } | null
  dueDate: string | null; referenceDate: string | null
  daysOverdue: number | null; amountCents: number | null
  target: PendingTarget
}
export type PendingResponse = {
  generatedAt: string; businessDate: string; availableTypes: PendingType[]
  summary: { total: number; urgent: number; attention: number
    byType: Partial<Record<PendingType, number>> }
  radar: PendingRadar
  items: PendingItem[]; page: number; pageSize: number
  total: number; hasMore: boolean
}
export type PendingMission = {
  item: PendingItem; headline: string; whyNow: string
  steps: string[]; relatedCount: number
}
export type PendingWorkSignal = {
  work: NonNullable<PendingItem['work']>; urgent: number; attention: number
  overdueStages: number; maxDaysOverdue: number
  overdueBalanceCents: number | null; forecastExcessCents: number; missingReceipts: number
}
export type PendingRadar = {
  schedule: { overdueStages: number; maxDaysOverdue: number }
  receivables?: { overdueCount: number; overdueBalanceCents: number }
  budget: { overBudgetWorks: number; forecastExcessCents: number }
  evidence: { missingReceipts: number }
  missions: PendingMission[]; workSignals: PendingWorkSignal[]
  totalWorksWithPending: number
}
export type PendingItemState =
  | {state: 'OPEN'; item: PendingItem}
  | {state: 'RESOLVED'; item: null}
```

Não criar soma monetária global nem expor campos adicionais das origens. `amountCents` representa saldo da parcela ou excesso de previsão; fica null para etapas/comprovantes. `referenceDate` é prazo para atrasos, `incurredAt` ou `createdAt` do custo para comprovantes e null para estouro.

## Task 1 — Cálculo compartilhado e regras de domínio

**Arquivos**

- Criar `server/src/features/works/work-financial-summary.ts` e `.test.ts`.
- Modificar `server/src/features/works/work-commercial.service.ts` somente na construção do summary.
- Criar `server/src/features/pending/pending.types.ts`, `pending.rules.ts`, `pending.rules.test.ts`.
- Consumir `server/src/features/works/works.utils.ts`, `server/src/features/finance/finance.service.ts` e `server/src/lib/business-date.ts`.

**Interfaces**

```ts
// work-financial-summary.ts
export type SummaryCost = {
  stageId: string | null; amount: number; status: 'COMMITTED' | 'PAID' | 'CANCELLED'
  paidAmount: number; remainingAmount: number
}
export function calculateWorkFinancialSummary(
  budgetLines: { stageId: string | null; amount: number }[],
  costs: SummaryCost[], revenue: number | null,
): { revenue: number | null; budget: number; paid: number; committed: number
  cancelled: number; recorded: number; forecast: number
  margin: number | null; marginPercent: number | null }

// pending.rules.ts: tipos de fonte mínimos, sem payloads completos de Prisma.
export type PendingWorkSource = {
  id: string; workNumber: number; name: string
  status: 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'
  client: { id: string; name: string } | null; financiallyClosed: boolean
  stages: { id: string; name: string; dueDate: Date | null
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' }[]
  budgetLines: { stageId: string | null; amount: number }[]
  costs: (SummaryCost & { id: string; description: string
    receiptFileId: string | null; incurredAt: Date | null; createdAt: Date })[]
}
export type PendingInstallmentSource = {
  id: string; amount: number; paidAmount: number; dueDate: Date
  client: { id: string; name: string }
  work: { id: string; name: string; code: string } | null
}
export function allowedPendingTypes(role: PendingRole): PendingType[]
export function buildPendingItems(
  works: PendingWorkSource[], installments: PendingInstallmentSource[], now: Date,
): PendingItem[]
```

- [ ] Escrever teste de caracterização do summary atual, incluindo custo parcialmente pago, cancelado com histórico pago, etapa null, receita null e orçamento vazio. Copiar os valores esperados da fórmula atual, não trocar o significado de recorded/forecast.
- [ ] Escrever o teste de regra abaixo, que deve falhar antes da implementação:

```ts
import { buildPendingItems, type PendingInstallmentSource } from './pending.rules'

const installment = (dueDate: string, paidAmount = 500): PendingInstallmentSource => ({
  id: 'parcel-1', amount: 2000, paidAmount,
  dueDate: new Date(`${dueDate}T00:00:00.000Z`),
  client: { id: 'client-1', name: 'Maria' }, work: null,
})

it('respeita o dia de Brasília e mostra somente o saldo em aberto', () => {
  const now = new Date('2026-10-12T01:00:00.000Z') // 11/10, 22h
  expect(buildPendingItems([], [installment('2026-10-11')], now)).toEqual([])
  expect(buildPendingItems([], [installment('2026-10-10')], now)).toEqual([
    expect.objectContaining({
      id: 'RECEIVABLE_OVERDUE:parcel-1', amountCents: 1500, daysOverdue: 1,
    }),
  ])
  expect(buildPendingItems([], [installment('2026-10-10', 2000)], now)).toEqual([])
})
```

- [ ] Rodar `npm --prefix server test -- --runInBand work-financial-summary pending.rules`; confirmar falha por módulos ausentes.
- [ ] Extrair o cálculo do summary sem alterar fórmulas. `financialState()` continua carregando dados e calculando blockers; apenas delega a construção de summary.

```ts
const summary = calculateWorkFinancialSummary(budgetLines, detailedCosts, work.sale?.total ?? null)
```

- [ ] Implementar quatro regras conforme tabela da spec. Usar `isStageOverdue`, `getInstallmentStatus` e o helper de summary; identidade `tipo:id`; código da obra `OBR-${String(workNumber).padStart(6, '0')}` conforme padrão atual.
- [ ] Implementar allowedPendingTypes por papel e deduplicação por identidade no conjunto derivado. Filtro, ordem, projeção de Radar e paginação ficam na tarefa 2.
- [ ] Adicionar fixtures de obra COMPLETED/CANCELLED/PAUSED, ausência de prazo, orçamento vazio, previsão igual ao orçamento, etapa concluída e fechamento ativo/reaberto. Validar recibo null em custos COMMITTED e PAID; excluir CANCELLED.
- [ ] Testar mesma identidade uma vez, dois custos distintos na mesma obra e valores corretos de cada ocorrência. Testes de totais/ordem/paginação pertencem à tarefa 2.
- [ ] Rodar testes novos e `npm --prefix server test -- --runInBand works.utils works-independent work-commercial`; verificar arquivos de teste correspondentes existentes antes do comando.
- [ ] Fazer commit apenas dos arquivos desta tarefa: `feat(pending): define pending rules and share work financial summary`.

## Task 2 — Endpoint com isolamento, filtros e totais completos

**Arquivos**

- Criar `server/src/features/pending/pending.service.ts`, `pending.controller.ts`, `pending.routes.ts`, `pending.query.ts`.
- Criar `server/src/features/pending/pending.feed.ts`, `pending.feed.test.ts` para filtro, ordenação e paginação da resposta.
- Criar `pending.service.test.ts`, `pending.routes.test.ts`, `pending.integration.test.ts` no mesmo diretório.
- Modificar `server/src/app.ts` para registrar `/pending`.

**Interfaces**

`getPending(organizationId: string, role: PendingRole, query: PendingQuery, now?: Date): Promise<PendingResponse>` consome tarefa 1. `pendingQuerySchema` parseia req.query com Zod estrito, defaults page=1/pageSize=25. Controller resolve papel e organização da sessão; não recebe identidade da query.

`paginatePendingItems(items: PendingItem[], query: PendingQuery, availableTypes: PendingType[], now: Date, role: PendingRole): PendingResponse`, em pending.feed.ts, filtra/ordena o conjunto autorizado, projeta Radar antes do slice e monta a resposta completa. Consome buildPendingRadar definido nesta tarefa.

- [ ] Escrever teste de autenticação:

```ts
import request from 'supertest'
import app from '../../app'

it('não expõe pendências sem sessão', async () => {
  const response = await request(app).get('/pending')
  expect(response.status).toBe(401)
})
```

- [ ] Em `pending.integration.test.ts`, criar duas organizações e tokens via `signAccessToken`, seguindo `works-independent.integration.test.ts`; limpar somente IDs dessas organizações no afterAll. Criar 101 parcelas vencidas na organização A e uma na B. ADMIN A deve obter `total=101`, 25 itens na página 1 e um item na página 5, sem identidade da B. Como seed de parcelas exige venda/orçamento/cliente, criar uma venda parcelada com quote ACCEPTED e paidAmount=0; datas calculadas por `businessDay()` menos dois dias.
- [ ] Adicionar o teste executável de papel abaixo após criar o token sales na fixture. Não testar somente a visibilidade do botão:

```ts
const response = await request(app).get('/pending')
  .set('Authorization', `Bearer ${salesToken}`)
expect(response.status).toBe(200)
expect(response.body.availableTypes).not.toContain('RECEIVABLE_OVERDUE')
expect(response.body.summary.byType).not.toHaveProperty('RECEIVABLE_OVERDUE')
expect(response.body.items.some((item: { type: string }) => item.type === 'RECEIVABLE_OVERDUE')).toBe(false)
const forbidden = await request(app).get('/pending?type=RECEIVABLE_OVERDUE')
  .set('Authorization', `Bearer ${salesToken}`)
expect(forbidden.status).toBe(403)
```

- [ ] Rodar `npm --prefix server test -- --runInBand pending.routes pending.integration`; confirmar falha antes de criar a rota.
- [ ] Implementar `/pending` seguindo montagem do app: `app.use('/pending', authenticate, activeSubCheck, pendingRouter)`; dentro do router, `authorize('ADMIN', 'SALES', 'FINANCE')` e `GET '/'`. Organização null -> 403 `NO_ORGANIZATION`.
- [ ] Dentro de uma transação RepeatableRead, capturar `now` uma vez. Carregar obras não canceladas em lote, com select de etapas/custos/budgetLines e somente presença de fechamento ativo (`reopenedAt: null`, select id, take 1). Normalizar pagamentos em paidAmount/remainingAmount iguais ao financeiro atual. Não carregar arquivos binários, token público, snapshots ou histórico inteiro.
- [ ] Só consultar parcelas se o papel permite. Selecionar `dueDate < businessDay(now)` e relação `sale.quote.organizationId`; aplicar saldo pela regra, independentemente do status persistido. Projetar cliente do orçamento e obra opcional da venda; validar que qualquer obra projetada pertence à organização da sessão.
- [ ] Projetar cliente da obra usando client atual, com fallback para cliente de sale.quote quando necessário. Aplicar a mesma proteção de organização às relações. Toda seleção nasce do tenant; não juntar arrays de todas as organizações para filtrar depois.
- [ ] Validar filtros: q trim <=100, workId 1..100 caracteres, enums do contrato, page 1..100000, pageSize 1..100, arrays/propriedades extras rejeitados. Pesquisa não inclui recebíveis não autorizados. Tipo proibido ->403; inválido ->400 `VALIDATION_ERROR`; workId alheio/inexistente ->conjunto vazio, sem revelar existência.
- [ ] Retornar cache privado sem armazenamento. Erro de banco vai ao errorHandler existente, sem transformar em array vazio.
- [ ] Implementar pending.feed: busca em textos autorizados, workId/type/priority, ordem conforme spec, totais e Radar sobre conjunto completo e slice da página. Testar empate, null ao final, contador antes de paginar e type proibido antes de filtrar.
- [ ] Testar q sem resultados, prioridade, tipo permitido, números inválidos, organização null, SUPER_ADMIN 403, paginação fora do intervalo, totais de filtro e quantidade de consultas que não cresce linearmente com o número de obras.
- [ ] Concluir a projeção e verificação individual abaixo antes de finalizar esta tarefa; ambos fazem parte do contrato de API entregue.

### Continuação da tarefa 2: ações sugeridas e concentração por obra

Fecha a propriedade radar da resposta na mesma entrega de API, sem IA nem nova persistência.

**Arquivos**

- Criar `server/src/features/pending/pending.radar.ts`, `pending.radar.test.ts`.
- Modificar `pending.feed.ts`, `pending.service.ts`, `pending.controller.ts`, `pending.routes.ts` e testes de pending.

**Interfaces**

`buildPendingRadar(filteredItems: PendingItem[], role: PendingRole): PendingRadar` recebe conjunto autorizado, filtrado e ordenado. `isPendingActionable(type: PendingType, role: PendingRole): boolean`: ADMIN todos; SALES todos exceto RECEIVABLE_OVERDUE; FINANCE somente RECEIVABLE_OVERDUE. Consulta de custo/etapa não vira sugestão de edição.

`getPendingItemState(org: string, role: PendingRole, type: PendingType, sourceId: string, now?: Date): Promise<PendingItemState | null>` verifica origem própria e usa buildPendingItems. null representa origem inexistente/alheia, nunca prova resolução.

- [ ] Escrever teste de projeção:

```ts
import { buildPendingRadar } from './pending.radar'
import type { PendingItem } from './pending.types'

const receipt = (id: string): PendingItem => ({
  id: `MISSING_RECEIPT:${id}`, type: 'MISSING_RECEIPT', priority: 'ATTENTION',
  title: 'Comprovante da concretagem', description: 'Custo sem comprovante vinculado',
  work: {id: 'w-1', name: 'Casa Oliveira', code: 'OBR-000001'}, client: null,
  dueDate: null, referenceDate: '2026-10-11', daysOverdue: null, amountCents: null,
  target: {kind: 'WORK_RECEIPT', workId: 'w-1', costId: id},
})

it('resume o universo completo e evita três sugestões da mesma obra', () => {
  const radar = buildPendingRadar(Array.from({length: 101}, (_, i) => receipt(String(i))), 'SALES')
  expect(radar.evidence.missingReceipts).toBe(101)
  expect(radar.missions).toHaveLength(1)
  expect(radar.missions[0].relatedCount).toBe(100)
  expect(radar.receivables).toBeUndefined()
  expect(radar.workSignals[0].missingReceipts).toBe(101)
})
it('não sugere vínculo de comprovante ao financeiro', () => {
  expect(buildPendingRadar([receipt('c-1')], 'FINANCE').missions).toEqual([])
})
```

- [ ] Rodar `npm --prefix server test -- --runInBand pending.radar`; confirmar falha antes da implementação.
- [ ] Agregar indicadores separados. Saldo soma amountCents apenas de RECEIVABLE_OVERDUE; excesso soma apenas WORK_OVER_BUDGET; documentos contam custos. Omitir radar.receivables e usar overdueBalanceCents=null no quadro para SALES. Não somar saldo e excesso entre si.
- [ ] Escolher até três missões executáveis em ordem existente, com uma por `work:<id>`, ou `client:<id>` sem obra, ou `item:<id>` sem ambos. relatedCount conta outros itens autorizados/filtrados do contexto. Missão carrega item completo, mesmo fora da página atual.
- [ ] Gerar headline/whyNow/steps por switch dos quatro tipos conforme spec. Explicar prazo real ou condição financeira/documental; não inventar dependência entre etapas, lucro recuperável ou duração da tarefa.
- [ ] Agregar workSignals somente com obra, ordenar urgent desc/maxDaysOverdue desc/work.id asc; retornar seis linhas e totalWorksWithPending completo. Parcelas sem obra permanecem nos demais indicadores. “Sem dados” não vira “saudável”.
- [ ] Montar radar antes de paginar, no mesmo array filtrado de summary. Testar página 5, sete obras (seis exibidas/total sete), q/workId/type, dois tipos monetários separados e ausência de dados proibidos em whyNow/steps.
- [ ] Implementar GET `/pending/items/:type/:sourceId` com guards iguais à lista e enum/ID validados. Validar origem própria antes da regra: stage por relação work.organizationId; custo por work.organizationId; orçamento por Work.id+organizationId; parcela por sale.quote.organizationId. Carregar apenas o contexto necessário, incluindo origem cancelada/concluída para distinguir condição resolvida de remoção. Reusar as quatro regras e projeções, não recalcular em JSX.
- [ ] Retornar 200 OPEN com item, 200 RESOLVED com item:null, 404 se inexistente/alheio, 403 para tipo não autorizado e 400 para tipo/ID inválido. Não aplicar filtros de interface nessa consulta. Testar parcela paga, etapa concluída, documento vinculado, orçamento ajustado, custo removido e tenant alheio.
- [ ] Rodar todos os testes pending/build. Commit: `feat(pending): expose work radar and verify individual resolution`.

## Task 3 — Resolver comprovante de custo já existente

**Arquivos**

- Modificar `server/src/features/works/work-commercial.service.ts`, `work-commercial.routes.ts`.
- Criar `server/src/features/works/work-cost-receipt.integration.test.ts`.
- Modificar `client/src/features/works/api.ts`, `WorkCostsPage.tsx`, `commercial-error.ts`.
- Criar `client/src/features/works/WorkReceiptForm.tsx`.

**Interfaces**

`linkCostReceipt(workId: string, costId: string, org: string, actor: string, receiptFileId: string): Promise<{ id: string; receiptFileId: string }>`; cliente `linkWorkCostReceipt(workId, costId, receiptFileId)` faz PATCH da mesma resposta. `WorkReceiptForm({ workId, costId, onSaved }: {workId: string; costId: string; onSaved: () => void})` usa o upload privado e arquivos existentes de categoria RECEIPT.

- [ ] Criar fixture com obra, custo e WorkFile RECEIPT metadata-only, sem chamar ImageKit; testar vínculo na mesma obra, repetição sem segunda auditoria, arquivo de outra obra/empresa, categoria PHOTO, FINANCE 403, custo cancelado e fechamento ativo 409.
- [ ] Rodar `npm --prefix server test -- --runInBand work-cost-receipt`; confirmar falha antes do endpoint.
- [ ] Implementar schema estrito `{ receiptFileId: z.string().min(1).max(100) }` e PATCH autorizado somente ADMIN/SALES. Dentro de transação, usar `lockedOpen()`; buscar custo por `{id: costId, workId}`; inexistente -> 404; cancelado -> 409 `COST_CANCELLED`; arquivo fora da obra/tenant/categoria -> 400 `INVALID_RECEIPT`.

```ts
const file = await db.workFile.findFirst({
  where: { id: receiptFileId, workId, organizationId: org, category: 'RECEIPT' },
  select: { id: true },
})
if (!file) commercialError('INVALID_RECEIPT')
// Depois da validação e lock: se o ID já está vinculado, retornar sem update/audit.
// Caso contrário atualizar só receiptFileId e auditar WORK_COST_RECEIPT_LINKED.
```

- [ ] Adicionar formulário de vínculo em cada custo não cancelado e sem fechamento ativo, visível para ADMIN/SALES; escolher comprovante já enviado ou arquivo novo. Após upload, memorizar o ID para tentar o PATCH novamente se falhar, sem repetir upload e sem apagar arquivo.
- [ ] Preservar saldo/pagamentos/status, não tornar arquivo clientVisible e não oferecer controles a FINANCE. Vínculo não exige pagar o custo antes.
- [ ] Ao salvar invalidar `['works']`, `['work-costs', workId]` e `['pending']`. Erros mostram a causa e preservam formulário/arquivo para nova tentativa.
- [ ] Testar leitura do novo comprovante e retirada do item MISSING_RECEIPT pela API; exclusão posterior do arquivo faz o item retornar na consulta seguinte, quando a obra não está fechada.
- [ ] Rodar teste da tarefa e builds server/client. O fluxo visual com upload é validado na tarefa 6 usando mock do provedor/ambiente E2E atual.
- [ ] Commit: `feat(works): link receipts to existing work costs`.

## Task 4: Radar, briefing, modo foco e consulta completa

**Arquivos**

- Criar `client/src/features/pending/types.ts`, `api.ts`, `hooks.ts`, `pending.utils.ts`, `pending.utils.test.ts`.
- Criar `PendingPage.tsx`, `PendingItemCard.tsx`, `pending.css` no mesmo diretório.
- Criar `RadarBriefing.tsx`, `NextMoves.tsx`, `WorkSignalsTable.tsx`, `FocusSession.tsx`, `radar-copy.ts`, `radar-copy.test.ts`, `focus-session.ts`, `focus-session.test.ts`, `focusSessionStore.ts` no diretório `client/src/features/pending/`.
- Modificar `client/src/stores/authStore.ts` no encerramento de sessão para limpar o estado em memória do modo foco; cobrir no teste existente de authStore.
- Modificar `client/src/router/index.tsx`, `permissions.ts`, `permissions.test.ts`, `client/src/layouts/AppLayout.tsx`.

**Interfaces**

`getPending(query: PendingQuery): Promise<PendingResponse>` usa axios atual; `usePending(query)` deriva organização/papel do authStore. `pendingQueryKey(org, role, query)` retorna `['pending', org, role, query]`. `pendingTargetUrl(target: PendingTarget): string` e `pendingActionLabel(type: PendingType, role: PendingRole): string` são helpers puros do cliente.

`buildRadarBriefing(radar: PendingRadar, businessDate: string, filtered: boolean, now: Date): string` usa templates PT-BR e hora de Brasília. `nextFocusItem(queue: PendingMission[], currentId: string | null, skippedIds: Set<string>): PendingMission | null` escolhe próximo item da fila sem alterar dados. `getPendingItemState(type, sourceId): Promise<PendingItemState>` consulta endpoint individual da tarefa 2; 404 vira indisponível, não resolvido.

`focusSessionStore.ts` usa Zustand já instalado, sem persist/localStorage: scopeKey(org/role/filtros), queue, currentId e skippedIds. Mudança de contexto/reinício limpa estado. Navegação à origem e retorno preserva estado em memória. Nenhuma mutation de tarefa/dispensa é introduzida.

- [ ] Escrever testes Vitest de key e alvo:

```ts
import { expect, it } from 'vitest'
import { pendingTargetUrl } from './pending.utils'

it('leva ao custo correto sem executar uma alteração', () => {
  expect(pendingTargetUrl({kind: 'WORK_RECEIPT', workId: 'work-1', costId: 'cost-2'}))
    .toBe('/works/work-1/costs?costId=cost-2&action=receipt')
})
```

- [ ] Rodar `npm --prefix client test -- src/features/pending/pending.utils.test.ts`; confirmar falha.
- [ ] Espelhar DTO e implementar GET /pending pelo `api` de `@/lib/axios`. Não distribuir regras financeiras no cliente; apenas formatar valores/datas e rótulos.
- [ ] Implementar query com enabled somente ADMIN/SALES/FINANCE e organização presente; staleTime 15000, refetchInterval 60000, refetchIntervalInBackground false, refetchOnWindowFocus true. Query não pode reutilizar dados do usuário anterior nem mascarar 403 com estado vazio.
- [ ] Registrar rota lazy `/pending` com guard e validateSearch conforme contrato e view=radar|focus|all; não enviar view ao GET nem query key. Acrescentar `'/pending': ['ADMIN', 'SALES', 'FINANCE']` e item “Radar da Obra” junto de Painel. SUPER_ADMIN não recebe item.
- [ ] Implementar briefing por papel, indicadores separados e “Seu próximo movimento” numerado com até três ações. Mostrar whyNow/relatedCount e roteiro breve, com botão explícito para origem. Testar templates sem recebíveis para SALES, singular/plural/zero, filtros e cumprimento noturno em Brasília.
- [ ] Implementar quadro de obras com texto/valor além de cor e “6 de N” quando parcial; SALES não recebe coluna de recebimento. Clique aplica workId e page=1. Mobile agrupa valores sob nome de obra, sem nested cards.
- [ ] Implementar modo foco com fila capturada, evidência/roteiro, abrir origem, pular e retornar. Reconsultar endpoint individual ao voltar. Só OPEN->RESOLVED permite anunciar resolução; 404 informa indisponível; erro mantém posição com Retry. Não remover porque item sumiu de missions ou página.
- [ ] Testar nextFocusItem e store: skip não reduz contador nem dispensa, permite revisitar; todas puladas mostram fim da sessão com reinício; refresh não move missão atual; novo filtro/papel/org e logout limpam fila. Usar live region para retorno resolvido e respeitar reduced-motion.
- [ ] Implementar consulta completa com filtros, chip removível de workId, busca 300 ms, paginação de 25 itens e URL de retorno. Filtros sempre page=1. Briefing/quadro usam o mesmo contexto, inclusive página 5.
- [ ] Implementar listagem desktop/cartões mobile com texto de prioridade, contexto, prazo e valores nomeados. `amountCents` não é um total monetário genérico. SALES não vê opção Recebíveis nem números dessa categoria.
- [ ] Loading inicial com PageLoading; falha inicial com Retry; falha de refresh mantém dados anteriores com aviso; vazio sem filtro e sem resultado de filtro têm mensagens diferentes. Não carregar itens antigos ao trocar role/org.
- [ ] Usar tokens, números tabulares e contraste corporal alvo 7:1 conforme PRODUCT.md; foco de teclado e toque >=44 px no mobile. Lista aria-label “Pendências”; anúncio discreto de atualização. Transições <=250 ms com reduced-motion; sem cronômetro, score opaco ou movimento decorativo.
- [ ] Rodar Vitest do novo domínio e `permissions.test.ts`, lint e build do cliente.
- [ ] Commit: `feat(pending): add work radar briefing and focus mode`.

## Task 5 — Links que localizam a origem e atualização após resolver

**Arquivos**

- Modificar `client/src/router/index.tsx`, `client/src/features/works/WorkDetailPage.tsx`, `WorkCostsPage.tsx`, `WorkSection.tsx`, `hooks.ts`.
- Modificar `client/src/features/finance/FinanceDashboardPage.tsx`, `api.ts`, `hooks.ts` e `client/src/features/quotes/hooks.ts` nas mutations relevantes.
- Modificar `server/src/features/finance/finance.service.ts`, `finance.controller.ts`, `finance.routes.ts`.
- Criar `server/src/features/finance/finance.receivable-detail.integration.test.ts`.
- Criar `client/src/features/pending/invalidation.ts` e `.test.ts`.

**Interfaces**

`invalidatePending(queryClient: QueryClient): Promise<void>` invalida prefixo `['pending']`. `getInstallmentReceivable(organizationId: string, id: string): Promise<ReceivableResponse | null>` usa `loadSaleForReceivables({quote: {organizationId}, installments: {some: {id}}})` e `buildSaleReceivables()`, selecionando a linha INSTALLMENT com o ID exato. Endpoint `GET /finance/receivables/installment/:id`, somente ADMIN/FINANCE, retorna DTO existente ou 404.

`WorkSection` recebe prop opcional `forceOpen?: boolean`, preservando a preferência armazenada quando não há foco solicitado. Se forceOpen é true, corpo e aria-expanded ficam abertos; não gravar a preferência só por ter recebido link.

- [ ] Criar teste API com 101 parcelas e filtro mensal que excluiria o alvo; GET dedicado ainda retorna a parcela exata da organização. SALES -> 403; outro tenant -> 404; parcela paga -> DTO PAID para mensagem de resolução, não novo pagamento.
- [ ] Rodar teste acima para verificar falha; implementar endpoint e cliente `getInstallmentReceivable(id)` sem mudar o GET paginado existente nem endpoint de Pix.
- [ ] Validar parâmetros search: stageId na obra; costId e action='receipt' nos custos; receivableId no financeiro. Usar IDs codificados nos helpers de URL.
- [ ] Para etapa, abrir Cronograma com forceOpen, criar ID DOM estável e foco tabIndex=-1 no registro. Se FINANCE, exibir contexto sem botão de edição. Não iniciar mutation ao montar.
- [ ] Para custo, resetar filtros locais que escondam o alvo, abrir seção de custos e destacar registro. Montar WorkReceiptForm só quando ADMIN/SALES, custo válido e obra financeiramente aberta; FINANCE recebe consulta. Link de estouro abre o resumo integral sem filtro de etapa.
- [ ] Para recebível, carregar a linha individual por query key `['finance','receivable', id]`; mostrar contexto do alvo fora da lista limitada, com botão explícito de recebimento usando ReceivePaymentModal atual. Parcela paga -> “Este recebível já foi quitado”; inexistente -> “Recebível indisponível”; erro transitório -> Retry.
- [ ] Após sucesso de mutation, revalidar alvo individual e pending. Não confiar no saldo da lista para confirmar pagamento: manter a validação do servidor e idempotência existentes.
- [ ] Adicionar `invalidatePending()` às mutations: updateWork/updateStage/create/deleteStage/applyTemplate/deleteWorkFile; mutations comerciais de orçamento/custo/pagamento/cancelamento/fechamento/reabertura; linkReceipt; recebimento de parcela/venda e aceite de orçamento autenticado. Chamada direta de upload em WorkCostsPage precisa invalidação quando o vínculo é salvo, não apenas quando arquivo sobe.
- [ ] Verificar que link público/alteração de outra sessão chega no próximo refresh de 60s ou ao foco. A central não depende de invalidar cache em servidor ou webhook.
- [ ] Escrever teste do invalidator com fake QueryClient e observar prefixo, mantendo org/role nas keys de consulta. Não escrever testes que apenas copiem textos JSX; usar jornadas de origem na tarefa 6.
- [ ] Rodar testes financeiros novos, utilitários de cliente e builds. Commit: `feat(pending): focus source records and refresh resolved items`.

## Task 6 — Jornadas, desempenho e liberação

**Arquivos**

- Criar `e2e/specs/pending.spec.ts`.
- Criar `docs/audit-evidence/central-pendencias-2026-10-11.md` quando houver execução real, com data real da evidência.
- Atualizar status de spec/plano e wiki depois dos resultados reais.

- [ ] Criar fixture isolada com uma etapa vencida, uma parcela parcialmente paga e vencida, orçamento menor que previsão e custo sem comprovante. Datas relativas ao dia civil de Brasília; usar fixtures ADMIN/SALES/FINANCE existentes. Não presumir dados de produção.
- [ ] Executar jornada de abertura da central:

```ts
import { test, expect } from '../fixtures/index'

test('central preserva acesso e layout no celular', async ({ financePage: page }) => {
  await page.goto('/pending')
  await expect(page.getByRole('heading', {level: 1, name: 'Radar da Obra', exact: true})).toBeVisible()
  await page.setViewportSize({width: 390, height: 844})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
```

- [ ] Acrescentar jornadas com assertivas do conjunto de IDs da fixture: ADMIN vê quatro tipos; SALES não chama GET /finance nem vê recebíveis; FINANCE consulta etapa e custo sem controles proibidos. Testar URL manual de tipo proibido, além de menu.
- [ ] Validar Radar com mais de 100 ocorrências: briefing/indicadores não mudam só porque página mudou; três missões não são três itens da mesma obra; “6 de N” é verdadeiro. workId filtra todo Radar; SALES não recebe frase/valor oculto. Pagamento de parcial altera a evidência, sem declarar resolução antes da quitação.
- [ ] Modo foco: pular mantém contador; abrir e retornar preserva fila; ação resolvida em outra sessão é confirmada por GET individual; registro removido informa indisponível. Simular erro individual e garantir que não avança como resolvido. Role/org/logout reiniciam sessão.
- [ ] Concluir a etapa pelo link, retornar à URL filtrada anterior e confirmar retirada do item/contador. Reprogramar prazo para hoje também remove atraso; não precisa marcar concluída.
- [ ] Receber só parte da parcela e confirmar saldo residual na central; quitar e confirmar retirada. Não usar o valor total da parcela como saldo restante.
- [ ] Vincular comprovante existente pelo link do custo, confirmar retirada, excluir o arquivo e confirmar retorno. Para upload novo, usar configuração E2E/mock de storage vigente; não enviar arquivo ao provedor de produção. Verificar falha após upload e nova tentativa sem segundo upload.
- [ ] Revisar orçamento até previsão e confirmar retirada do estouro. Validar obra sem orçamento, obra sem venda e fechamento/reabertura com dados adequados, sem alterar fontes financeiras para esconder alerta.
- [ ] Colapsar Cronograma e custos antes de seguir links; o alvo fica visível. Testar parcela antiga fora do mês e após 100 itens; retornar preserva filtros. Se alvo foi resolvido em outra sessão, mensagem contextual e refresh substituem ação antiga.
- [ ] Simular GET /pending 500 em refresh com route interception do Playwright; manter dados anteriores e aviso; erro inicial oferece retry; zero resultados com filtros não usa a mensagem de ausência global de pendências.
- [ ] Medir endpoint em fixture isolada com 100 obras/1000 etapas/2000 custos/1000 parcelas; registrar hardware/ambiente, número de queries e p95 de 20 consultas aquecidas. Meta <=1000 ms; se exceder, otimizar sem truncar universo e repetir somente a medição afetada.
- [ ] Rodar validação final, a partir da raiz:

```powershell
npm --prefix server test -- --runInBand
npm --prefix server run build
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build
npm run e2e:local -- e2e/specs/pending.spec.ts
npm run e2e:local
```

- [ ] Verificar visualmente desktop 1440 px e mobile 390 px; salvar capturas e resultados reais. Não declarar passing a partir de código de teste escrito ou commits anteriores.
- [ ] Registrar limitações remanescentes, status efetivo, comandos/resultados e rollback: retirar item/rota do cliente e montagem de /pending do servidor. Extensão de vínculo é aditiva e pode permanecer; não existe migration para reverter.
- [ ] Commit: `test(pending): cover pending resolution permissions and mobile`.
- [ ] Revisão final de diff: nenhuma alteração de LandingPage, dependência, banco de produção ou envio externo. Preparar PR/artefato revisável se solicitado no fluxo de implementação; publicar somente após autorização aplicável.

## Cobertura da spec e handoff

| Requisito | Tarefas |
|---|---|
| Quatro regras, fuso, saldo parcial, cancelamento/fechamento | 1, 2, 6 |
| Permissões, assinatura ativa e tenant | 2, 3, 4, 6 |
| Contrato, pesquisa, totais completos e paginação | 1, 2, 4, 6 |
| Briefing factual, missões por papel e quadro por obra | 2, 4, 6 |
| Modo foco, skip sem dispensa e resolução individual | 2, 4, 5, 6 |
| Vínculo posterior de comprovante com auditoria | 3, 5, 6 |
| Página, navegação, mobile, vazio e erros | 4, 6 |
| Foco no registro correto, filtros antigos e alvo resolvido | 5, 6 |
| Atualização ao resolver, papel/org e outras sessões | 4, 5, 6 |
| Desempenho, evidência e rollback | 2, 6 |

Estimativa de planejamento: seis entregas revisáveis. 1 define regras; 2 entrega API, projeção de Radar e verificação individual; 3 habilita comprovantes; 4 monta briefing/foco/quadro/lista; 5 integra ações; 6 prova o conjunto. Ordem: 1 -> 2 -> 3 -> 4 -> 5 -> 6. Não fixar prazo em dias sem medir baseline e disponibilidade.

Execução concluída localmente nas seis entregas. A publicação permanece uma etapa posterior. Ver [evidências de execução](../../audit-evidence/central-pendencias-2026-10-11.md) para resultados reais e ajustes feitos após a revisão.

