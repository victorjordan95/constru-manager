import { calculateWorkFinancialSummary } from './work-financial-summary'

it('preserves historical payments, cancelled costs and stage forecasts', () => {
  const result = calculateWorkFinancialSummary([{ stageId: 's', amount: 1000 }], [
    { stageId: 's', amount: 1200, status: 'COMMITTED', paidAmount: 200, remainingAmount: 1000 },
    { stageId: null, amount: 300, status: 'PAID', paidAmount: 300, remainingAmount: 0 },
    { stageId: 's', amount: 900, status: 'CANCELLED', paidAmount: 100, remainingAmount: 0 },
  ], 2000)
  expect(result).toEqual({ revenue: 2000, budget: 1000, paid: 600, committed: 1000, cancelled: 900, recorded: 1600, forecast: 1500, margin: 500, marginPercent: 25 })
  expect(calculateWorkFinancialSummary([], [], null)).toEqual({ revenue: null, budget: 0, paid: 0, committed: 0, cancelled: 0, recorded: 0, forecast: 0, margin: null, marginPercent: null })
})
