import { buildPendingItems, allowedPendingTypes, type PendingWorkSource } from './pending.rules'

const now = new Date('2026-10-12T01:00:00Z')
const installment = (day: string, paidAmount = 500) => ({ id: 'p', amount: 2000, paidAmount, dueDate: new Date(day + 'T00:00:00Z'), client: { id: 'c', name: 'Maria' }, work: null })
const work = (): PendingWorkSource => ({ id: 'w', workNumber: 1, name: 'Casa', status: 'PAUSED', client: null, financiallyClosed: false, stages: [{ id: 's', name: 'Fundação', status: 'PENDING', dueDate: new Date('2026-10-10') }], budgetLines: [{ stageId: null, amount: 1000 }], costs: [{ id: 'c', stageId: null, description: 'Material', amount: 1200, status: 'COMMITTED', paidAmount: 0, remainingAmount: 1200, receiptFileId: null, incurredAt: null, createdAt: now }] })
it('uses the Brasília day and only the unpaid balance', () => {
  expect(buildPendingItems([], [installment('2026-10-11')], now)).toEqual([])
  expect(buildPendingItems([], [installment('2026-10-10')], now)).toEqual([expect.objectContaining({ id: 'RECEIVABLE_OVERDUE:p', amountCents: 1500, daysOverdue: 1 })])
  expect(buildPendingItems([], [installment('2026-10-10', 2000)], now)).toEqual([])
})
it('respects lifecycle, closure, budget and evidence boundaries', () => {
  const w = work()
  expect(buildPendingItems([w, w], [], now)).toHaveLength(3)
  expect(buildPendingItems([{ ...w, status: 'CANCELLED' }], [], now)).toEqual([])
  expect(buildPendingItems([{ ...w, status: 'COMPLETED', financiallyClosed: true }], [], now)).toEqual([])
  expect(buildPendingItems([{ ...w, status: 'COMPLETED' }], [], now).map(i => i.type)).toEqual(['WORK_OVER_BUDGET', 'MISSING_RECEIPT'])
  expect(buildPendingItems([{ ...w, budgetLines: [], stages: [{ ...w.stages[0], dueDate: null }], costs: [{ ...w.costs[0], status: 'CANCELLED' }] }], [], now)).toEqual([])
  expect(buildPendingItems([{ ...w, budgetLines: [{ stageId: null, amount: 1200 }], stages: [{ ...w.stages[0], status: 'COMPLETED' }], costs: [{ ...w.costs[0], status: 'PAID', receiptFileId: 'file' }] }], [], now)).toEqual([])
  expect(buildPendingItems([{ ...w, costs: [w.costs[0], { ...w.costs[0], id: 'c2', status: 'PAID' }] }], [], now).filter(i => i.type === 'MISSING_RECEIPT')).toHaveLength(2)
  expect(allowedPendingTypes('SALES')).not.toContain('RECEIVABLE_OVERDUE')
})
