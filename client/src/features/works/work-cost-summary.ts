export type ChartCost = { amount: number; category: string; stageId: string | null; status: string; paidAt: string | null; createdAt?: string; paidAmount?: number; remainingAmount?: number; payments?: Array<{ amount: number; paidAt: string }> }
export type ChartBudget = { amount: number; stageId: string | null }
const paymentMonth = new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' })

export function summarizeWorkCosts(costs: ChartCost[], budget: ChartBudget[], stages: { id: string; name: string }[]) {
  const validStages = new Set(stages.map(stage => stage.id))
  const normalizeStage = <T extends ChartBudget>(row: T): T => ({ ...row, stageId: row.stageId && validStages.has(row.stageId) ? row.stageId : null })
  const active = costs.filter(cost => cost.status !== 'CANCELLED').map(normalizeStage)
  budget = budget.map(normalizeStage)
  const categories = new Map<string, { name: string; paid: number; committed: number }>()
  const monthTotals = new Map<string, number>()
  for (const cost of active) {
    const row = categories.get(cost.category) ?? { name: cost.category, paid: 0, committed: 0 }
    const paidAmount = cost.paidAmount ?? (cost.status === 'PAID' ? cost.amount : 0)
    const committedAmount = cost.remainingAmount ?? (cost.status === 'PAID' ? 0 : cost.amount)
    row.paid += paidAmount
    row.committed += committedAmount
    const payments = cost.payments?.length ? cost.payments : cost.paidAt && paidAmount ? [{ amount: paidAmount, paidAt: cost.paidAt }] : []
    for (const payment of payments) {
        const parts = paymentMonth.formatToParts(new Date(payment.paidAt))
        const month = `${parts.find(part => part.type === 'year')!.value}-${parts.find(part => part.type === 'month')!.value}`
        monthTotals.set(month, (monthTotals.get(month) ?? 0) + payment.amount)
    }
    categories.set(cost.category, row)
  }
  const months: { name: string; paid: number }[] = []
  const keys = [...monthTotals.keys()].sort()
  if (keys.length) {
    const cursor = new Date(`${keys[0]}-01T00:00:00Z`)
    const end = new Date(`${keys[keys.length - 1]}-01T00:00:00Z`)
    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 7)
      months.push({ name: `${key.slice(5)}/${key.slice(0, 4)}`, paid: monthTotals.get(key) ?? 0 })
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }
  }
  const stageIds = new Set([...budget.map(row => row.stageId), ...active.map(row => row.stageId)])
  const stageRows = [...stages.filter(stage => stageIds.has(stage.id)), ...(stageIds.has(null) ? [{ id: null, name: 'Sem etapa' }] : [])]
  return {
    months,
    categories: [...categories.values()].sort((a, b) => b.paid + b.committed - a.paid - a.committed),
    stages: stageRows.map(stage => ({ name: stage.name, budget: budget.filter(row => row.stageId === stage.id).reduce((sum, row) => sum + row.amount, 0), actual: active.filter(row => row.stageId === stage.id).reduce((sum, row) => sum + row.amount, 0) })),
  }
}
