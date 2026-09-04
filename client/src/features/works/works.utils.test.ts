import { describe, expect, it } from 'vitest'
import { filterWorks, formatWorkStatus, formatWorkStageStatus, formatWorkFileCategory, formatWorkFileSize } from './works.utils'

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

  it('formats file categories and sizes for the work evidence panel', () => {
    expect(formatWorkFileCategory('PHOTO')).toBe('Foto')
    expect(formatWorkFileCategory('CONTRACT')).toBe('Contrato')
    expect(formatWorkFileSize(0)).toBe('0 B')
    expect(formatWorkFileSize(1536)).toBe('1,5 KB')
    expect(formatWorkFileSize(2 * 1024 * 1024)).toBe('2 MB')
  })
})
