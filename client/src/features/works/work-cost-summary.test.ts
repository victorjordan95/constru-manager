import { describe, expect, it } from 'vitest'
import { summarizeWorkCosts } from './work-cost-summary'

describe('work spending charts', () => {
  it('uses payment month, excludes cancelled costs and retains commitments by category', () => {
    const data = summarizeWorkCosts([
      { amount: 10000, category: 'Material', stageId: null, status: 'PAID', paidAt: '2026-09-05T12:00:00.000Z', createdAt: '2026-08-01T12:00:00.000Z' },
      { amount: 5000, category: 'Serviço', stageId: 's1', status: 'COMMITTED', paidAt: null },
      { amount: 90000, category: 'Material', stageId: null, status: 'CANCELLED', paidAt: null },
    ], [{ amount: 8000, stageId: 's1' }], [{ id: 's1', name: 'Pintura' }])
    expect(data.months).toEqual([{ name: '09/2026', paid: 10000 }])
    expect(data.categories).toEqual([{ name: 'Material', paid: 10000, committed: 0 }, { name: 'Serviço', paid: 0, committed: 5000 }])
    expect(data.stages).toEqual([{ name: 'Pintura', budget: 8000, actual: 5000 }, { name: 'Sem etapa', budget: 0, actual: 10000 }])
  })
  it('fills months without payments and keeps equal stage names separate', () => {
    const data = summarizeWorkCosts([
      { amount: 100, category: 'Material', stageId: 'a', status: 'PAID', paidAt: '2026-01-20T12:00:00Z' },
      { amount: 200, category: 'Material', stageId: 'b', status: 'PAID', paidAt: '2026-03-20T12:00:00Z' },
    ], [], [{ id: 'a', name: 'Pintura' }, { id: 'b', name: 'Pintura' }])
    expect(data.months.map(row => row.paid)).toEqual([100, 0, 200])
    expect(data.stages.map(row => row.actual)).toEqual([100, 200])
  })
  it('returns empty charts without expenses', () => {
    expect(summarizeWorkCosts([], [], [])).toEqual({ months: [], categories: [], stages: [] })
  })
  it('keeps costs visible while a removed stage is being refreshed', () => {
    const data = summarizeWorkCosts([{ amount: 5000, stageId: 'removed', category: 'Serviço', status: 'COMMITTED', paidAt: null }], [], [])
    expect(data.stages).toEqual([{ name: 'Sem etapa', budget: 0, actual: 5000 }])
  })
  it('keeps late evening payments in their Brazilian calendar month', () => {
    const data = summarizeWorkCosts([{ amount: 100, category: 'Serviço', stageId: null, status: 'PAID', paidAt: '2026-10-01T01:00:00Z' }], [], [])
    expect(data.months).toEqual([{ name: '09/2026', paid: 100 }])
  })
  it('splits partial payments by payment month and keeps only the unpaid balance committed', () => {
    const data = summarizeWorkCosts([{
      amount: 15000,
      category: 'Serviço',
      stageId: null,
      status: 'COMMITTED',
      paidAt: null,
      paidAmount: 5000,
      remainingAmount: 10000,
      payments: [{ amount: 2000, paidAt: '2026-08-10T12:00:00Z' }, { amount: 3000, paidAt: '2026-09-10T12:00:00Z' }],
    }], [], [])
    expect(data.months).toEqual([{ name: '08/2026', paid: 2000 }, { name: '09/2026', paid: 3000 }])
    expect(data.categories).toEqual([{ name: 'Serviço', paid: 5000, committed: 10000 }])
  })
})
