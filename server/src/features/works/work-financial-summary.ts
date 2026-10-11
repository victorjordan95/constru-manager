export type SummaryCost = {
  stageId: string | null; amount: number; status: 'COMMITTED' | 'PAID' | 'CANCELLED'
  paidAmount: number; remainingAmount: number
}
export function calculateWorkFinancialSummary(budgetLines: { stageId: string | null; amount: number }[], costs: SummaryCost[], revenue: number | null) {
  const total = (rows: { amount: number }[]) => rows.reduce((sum, row) => sum + row.amount, 0)
  const groups = new Set([...budgetLines, ...costs].map(row => row.stageId))
  const paid = costs.reduce((sum, row) => sum + row.paidAmount, 0)
  const committed = costs.reduce((sum, row) => sum + row.remainingAmount, 0)
  const cancelled = total(costs.filter(row => row.status === 'CANCELLED'))
  const forecast = [...groups].reduce((sum, stageId) => sum + Math.max(total(budgetLines.filter(row => row.stageId === stageId)), total(costs.filter(row => row.stageId === stageId && row.status !== 'CANCELLED'))), 0)
  return { revenue, budget: total(budgetLines), paid, committed, cancelled, recorded: paid + committed, forecast, margin: revenue === null ? null : revenue - forecast, marginPercent: revenue ? (revenue - forecast) / revenue * 100 : null }
}
