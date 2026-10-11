import { paginatePendingItems } from './pending.feed'
import { pendingQuerySchema } from './pending.query'
import type { PendingItem } from './pending.types'

const receipt = (id: number, workId = 'w'): PendingItem => ({ id: `MISSING_RECEIPT:${id}`, type: 'MISSING_RECEIPT', priority: 'ATTENTION', title: 'Concreto', description: 'Sem comprovante', work: { id: workId, name: 'Casa', code: 'OBR-000001' }, client: null, dueDate: null, referenceDate: null, amountCents: null, daysOverdue: null, target: { kind: 'WORK_RECEIPT', workId, costId: String(id) } })
it('projects the complete universe before pagination and deduplicates mission contexts', () => {
  const result = paginatePendingItems(Array.from({ length: 101 }, (_, i) => receipt(i)), { page: 5, pageSize: 25 }, ['MISSING_RECEIPT'], new Date(), 'SALES')
  expect(result.total).toBe(101); expect(result.items).toHaveLength(1)
  expect(result.radar.evidence.missingReceipts).toBe(101)
  expect(result.radar.missions).toHaveLength(1)
  expect(result.radar.missions[0].relatedCount).toBe(100)
  expect(result.radar.receivables).toBeUndefined()
  expect(result.radar.workSignals[0].overdueBalanceCents).toBeNull()
  expect(paginatePendingItems([receipt(1)], { page: 1, pageSize: 25, q: 'xxx' }, ['MISSING_RECEIPT'], new Date(), 'FINANCE').total).toBe(0)
})
it('limits work signals and suggests only executable actions', () => {
  const items = Array.from({ length: 7 }, (_, i) => receipt(i, String(i)))
  const result = paginatePendingItems(items, { page: 1, pageSize: 1 }, ['MISSING_RECEIPT'], new Date(), 'FINANCE')
  expect(result.radar.workSignals).toHaveLength(6); expect(result.radar.totalWorksWithPending).toBe(7)
  expect(result.radar.missions).toEqual([])
})
it('rejects arrays, unknown identity fields and unbounded query values', () => {
  for (const query of [{ type: ['MISSING_RECEIPT'] }, { organizationId: 'other' }, { page: '0' }, { pageSize: '101' }, { q: 'x'.repeat(101) }, { page: ['1'] }]) expect(pendingQuerySchema.safeParse(query).success).toBe(false)
  expect(pendingQuerySchema.parse({ q: ' casa ', page: '2' })).toMatchObject({ q: 'casa', page: 2, pageSize: 25 })
})
it('orders urgency, due dates, types and identity deterministically and keeps money separated', () => {
  const excess: PendingItem = { ...receipt(1), id: 'WORK_OVER_BUDGET:w', type: 'WORK_OVER_BUDGET', priority: 'URGENT', amountCents: 200, target: { kind: 'WORK_COSTS', workId: 'w' } }
  const installment: PendingItem = { ...receipt(2), id: 'RECEIVABLE_OVERDUE:p', type: 'RECEIVABLE_OVERDUE', priority: 'URGENT', dueDate: '2026-10-01', daysOverdue: 10, amountCents: 1500, target: { kind: 'RECEIVABLE', installmentId: 'p' } }
  const items = [receipt(3), excess, installment, receipt(2)]
  const query = { page: 1, pageSize: 2 }
  const types = ['MISSING_RECEIPT', 'WORK_OVER_BUDGET', 'RECEIVABLE_OVERDUE'] as const
  const result = paginatePendingItems(items, query, [...types], new Date(), 'ADMIN')
  expect(result.items.map(item => item.id)).toEqual([installment.id, excess.id])
  expect(result.summary).toMatchObject({ total: 4, urgent: 2, attention: 2 })
  expect(result.radar.receivables?.overdueBalanceCents).toBe(1500)
  expect(result.radar.budget.forecastExcessCents).toBe(200)
  expect(paginatePendingItems(items, { ...query, workId: 'w', priority: 'ATTENTION' }, [...types], new Date(), 'ADMIN').total).toBe(2)
  expect(() => paginatePendingItems(items, { ...query, type: 'RECEIVABLE_OVERDUE' }, ['MISSING_RECEIPT'], new Date(), 'SALES')).toThrow('FORBIDDEN')
})
