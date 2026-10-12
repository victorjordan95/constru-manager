import type { WorkStatus } from './works.utils'
import type { SortKey, TriageTone } from './works-triage'

/** Obras list state lives in the URL so Back from an obra returns to the same view. */
export type WorksSearch = {
  q?: string
  situacao?: WorkStatus
  foco?: Extract<TriageTone, 'late' | 'soon' | 'ready'>
  ordem?: SortKey
  encerradas?: boolean
}

const STATUSES: WorkStatus[] = ['PLANNING', 'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'CANCELLED']
const FOCUS = ['late', 'soon', 'ready'] as const
const SORTS: SortKey[] = ['action', 'deadline', 'contract', 'name']

export function validateWorksSearch(search: Record<string, unknown>): WorksSearch {
  const q = typeof search.q === 'string' ? search.q.trim().slice(0, 100) : ''
  return {
    q: q || undefined,
    situacao: STATUSES.includes(search.situacao as WorkStatus) ? (search.situacao as WorkStatus) : undefined,
    foco: FOCUS.includes(search.foco as (typeof FOCUS)[number]) ? (search.foco as (typeof FOCUS)[number]) : undefined,
    ordem: SORTS.includes(search.ordem as SortKey) && search.ordem !== 'action' ? (search.ordem as SortKey) : undefined,
    encerradas: search.encerradas === true || search.encerradas === 'true' ? true : undefined,
  }
}
