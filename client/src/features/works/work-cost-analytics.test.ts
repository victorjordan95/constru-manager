import { describe, expect, it } from 'vitest'
import { analyzeWorkCosts, filterByStage, type AnalyticsCost } from './work-cost-analytics'

const cost = (over: Partial<AnalyticsCost> & { id: string; amount: number; category: string }): AnalyticsCost => ({
  stageId: null,
  status: 'COMMITTED',
  paidAt: null,
  description: `Custo ${over.id}`,
  ...over,
})

describe('work cost analytics', () => {
  it('accumulates payments month by month', () => {
    const data = analyzeWorkCosts([
      cost({ id: 'a', amount: 10000, category: 'Material', status: 'PAID', paidAt: '2026-08-10T12:00:00Z' }),
      cost({ id: 'b', amount: 5000, category: 'Serviço', status: 'PAID', paidAt: '2026-10-10T12:00:00Z' }),
    ], [], [])
    expect(data.timeline).toEqual([
      { name: '08/2026', paid: 10000, accumulated: 10000 },
      { name: '09/2026', paid: 0, accumulated: 10000 },
      { name: '10/2026', paid: 5000, accumulated: 15000 },
    ])
  })

  it('folds categories past the sixth slot into "Outras"', () => {
    const costs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name, index) =>
      cost({ id: name, amount: (10 - index) * 1000, category: name }))
    const data = analyzeWorkCosts(costs, [], [])
    expect(data.categories.map(row => row.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'Outras'])
    expect(data.categories.at(-1)).toEqual({ name: 'Outras', value: 4000 + 3000, folded: true })
  })

  it('ranks the largest commitments with their share of the recorded cost', () => {
    const data = analyzeWorkCosts([
      cost({ id: 'small', amount: 2500, category: 'Serviço' }),
      cost({ id: 'big', amount: 7500, category: 'Material', stageId: 's1' }),
      cost({ id: 'void', amount: 90000, category: 'Material', status: 'CANCELLED' }),
    ], [], [{ id: 's1', name: 'Fundação' }])
    expect(data.recorded).toBe(10000)
    expect(data.cancelled).toBe(90000)
    expect(data.largest.map(row => [row.id, row.stageName, row.share])).toEqual([
      ['big', 'Fundação', 0.75],
      ['small', 'Sem etapa', 0.25],
    ])
  })

  it('filters by stage and treats unknown stages as "sem etapa"', () => {
    const rows = [{ stageId: 's1' }, { stageId: null }, { stageId: 'removed' }]
    const known = new Set(['s1'])
    expect(filterByStage(rows, 'ALL', known)).toHaveLength(3)
    expect(filterByStage(rows, 's1', known)).toEqual([{ stageId: 's1' }])
    expect(filterByStage(rows, 'NONE', known)).toEqual([{ stageId: null }, { stageId: 'removed' }])
  })

  it('reports zeroed analytics for a work without any cost', () => {
    const data = analyzeWorkCosts([], [], [])
    expect(data).toMatchObject({ paid: 0, committed: 0, recorded: 0, budget: 0, timeline: [], categories: [], largest: [] })
  })
})
