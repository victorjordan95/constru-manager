import { summarizeWorkCosts, type ChartBudget, type ChartCost } from './work-cost-summary'

export type AnalyticsCost = ChartCost & {
  id: string
  description: string
  supplierName?: string | null
}

export type StageFilter = string | 'ALL' | 'NONE'

/** Costs and budget lines that belong to the selected stage. 'NONE' isolates work without a stage. */
export function filterByStage<T extends { stageId: string | null }>(rows: T[], stage: StageFilter, knownStageIds: Set<string>): T[] {
  if (stage === 'ALL') return rows
  const normalized = (row: T) => (row.stageId && knownStageIds.has(row.stageId) ? row.stageId : null)
  if (stage === 'NONE') return rows.filter(row => normalized(row) === null)
  return rows.filter(row => normalized(row) === stage)
}

export type CostAnalytics = {
  paid: number
  committed: number
  cancelled: number
  recorded: number
  budget: number
  /** Payments by month plus the running total, for the spending timeline. */
  timeline: { name: string; paid: number; accumulated: number }[]
  /** At most six named categories; anything past that folds into "Outras". */
  categories: { name: string; value: number; folded: boolean }[]
  stages: { name: string; budget: number; actual: number }[]
  /** Largest commitments first, for the "where the money went" ranking. */
  largest: { id: string; description: string; category: string; stageName: string; supplier: string | null; amount: number; paidAmount: number; share: number }[]
}

const CATEGORY_SLOTS = 6

export function analyzeWorkCosts(
  costs: AnalyticsCost[],
  budget: (ChartBudget & { id?: string })[],
  stages: { id: string; name: string }[],
): CostAnalytics {
  const base = summarizeWorkCosts(costs, budget, stages)
  const active = costs.filter(cost => cost.status !== 'CANCELLED')
  const stageName = (id: string | null) => stages.find(stage => stage.id === id)?.name ?? 'Sem etapa'

  let running = 0
  const timeline = base.months.map(month => {
    running += month.paid
    return { name: month.name, paid: month.paid, accumulated: running }
  })

  const ranked = base.categories.map(row => ({ name: row.name, value: row.paid + row.committed }))
  const named = ranked.slice(0, CATEGORY_SLOTS)
  const rest = ranked.slice(CATEGORY_SLOTS)
  const categories = [
    ...named.map(row => ({ ...row, folded: false })),
    ...(rest.length ? [{ name: 'Outras', value: rest.reduce((sum, row) => sum + row.value, 0), folded: true }] : []),
  ].filter(row => row.value > 0)

  const recorded = active.reduce((sum, cost) => sum + cost.amount, 0)
  const largest = [...active]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8)
    .map(cost => ({
      id: cost.id,
      description: cost.description,
      category: cost.category,
      stageName: stageName(cost.stageId),
      supplier: cost.supplierName ?? null,
      amount: cost.amount,
      paidAmount: cost.paidAmount ?? (cost.status === 'PAID' ? cost.amount : 0),
      share: recorded > 0 ? cost.amount / recorded : 0,
    }))

  return {
    paid: base.categories.reduce((sum, row) => sum + row.paid, 0),
    committed: base.categories.reduce((sum, row) => sum + row.committed, 0),
    cancelled: costs.filter(cost => cost.status === 'CANCELLED').reduce((sum, cost) => sum + cost.amount, 0),
    recorded,
    budget: budget.reduce((sum, row) => sum + row.amount, 0),
    timeline,
    categories,
    stages: base.stages,
    largest,
  }
}
