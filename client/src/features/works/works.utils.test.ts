import { describe, expect, it } from 'vitest'
import { filterWorks, formatWorkStatus, formatWorkStageStatus } from './works.utils'

const works = [
  { name: 'Reforma Centro', clientName: 'Cliente A', status: 'IN_PROGRESS' as const, overdue: true },
  { name: 'Casa Norte', clientName: 'Cliente B', status: 'COMPLETED' as const, overdue: false },
]

describe('works UI helpers', () => {
  it('filters by name, client and status without losing overdue matches', () => {
    expect(filterWorks(works, { search: 'cliente a' })).toHaveLength(1)
    expect(filterWorks(works, { status: 'COMPLETED' })).toEqual([works[1]])
    expect(filterWorks(works, { onlyOverdue: true })).toEqual([works[0]])
  })

  it('translates work and stage statuses to Brazilian labels', () => {
    expect(formatWorkStatus('IN_PROGRESS')).toBe('Em andamento')
    expect(formatWorkStatus('PAUSED')).toBe('Pausada')
    expect(formatWorkStageStatus('COMPLETED')).toBe('Concluída')
  })
})
