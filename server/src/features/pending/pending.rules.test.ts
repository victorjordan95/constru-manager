import { buildPendingItems, allowedPendingTypes, type PendingWorkSource, type PendingQuoteSource } from './pending.rules'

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

const quote = (over: Partial<PendingQuoteSource> = {}): PendingQuoteSource => ({ id: 'q', quoteNumber: 7, status: 'SENT', validUntil: null, client: { id: 'c', name: 'Maria' }, totalCents: 5000, sentAt: new Date('2026-10-08T12:00:00Z'), viewed: false, lastFollowUpAt: null, ...over })
const quoteItems = (over: Partial<PendingQuoteSource> = {}) => buildPendingItems([], [], now, [quote(over)])
const calendar = (day: string) => new Date(day + 'T00:00:00Z')

it('flags a quote with no answer after three quiet days', () => {
  // "now" is still 2026-10-11 in Brasília.
  expect(quoteItems()).toEqual([expect.objectContaining({ id: 'QUOTE_FOLLOWUP:q', priority: 'ATTENTION', amountCents: 5000, description: 'Enviado há 3 dias · cliente ainda não abriu o link', target: { kind: 'QUOTE', quoteId: 'q' } })])
  expect(quoteItems({ sentAt: new Date('2026-10-09T12:00:00Z') })).toEqual([])
  expect(quoteItems({ lastFollowUpAt: new Date('2026-10-10T12:00:00Z') })).toEqual([])
  expect(quoteItems({ lastFollowUpAt: new Date('2026-10-08T13:00:00Z') })).toHaveLength(1)
  for (const status of ['PENDING_REVIEW', 'ACCEPTED', 'CLIENT_ACCEPTED', 'REJECTED', 'NO_RESPONSE', 'EXPIRED', 'CANCELLED']) expect(quoteItems({ status })).toEqual([])
})
it('turns urgent close to the end of the validity and drops expired quotes', () => {
  expect(quoteItems({ status: 'VIEWED', viewed: true, sentAt: new Date('2026-10-10T12:00:00Z'), validUntil: calendar('2026-10-14') })).toEqual([expect.objectContaining({ priority: 'URGENT', description: 'Enviado há 1 dia · cliente abriu o link · vale até 14/10' })])
  expect(quoteItems({ validUntil: calendar('2026-10-11') })[0].priority).toBe('URGENT')
  expect(quoteItems({ validUntil: calendar('2026-10-10') })).toEqual([])
  expect(quoteItems({ sentAt: now, validUntil: calendar('2026-10-12') })).toEqual([])
  expect(allowedPendingTypes('SALES')).toContain('QUOTE_FOLLOWUP')
  expect(allowedPendingTypes('FINANCE')).not.toContain('QUOTE_FOLLOWUP')
})
