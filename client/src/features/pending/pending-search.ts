import { pendingLabels } from './pending.utils'
import type { PendingType, PendingPriority } from './types'
export type PendingSearch = { type?: PendingType; priority?: PendingPriority; workId?: string; q?: string; page?: number; view?: 'radar' | 'focus' | 'all' }
export function validatePendingSearch(search: Record<string, unknown>): PendingSearch {
  return { type: typeof search.type === 'string' && Object.hasOwn(pendingLabels, search.type) ? search.type as PendingType : undefined, priority: search.priority === 'URGENT' || search.priority === 'ATTENTION' ? search.priority : undefined, workId: typeof search.workId === 'string' && search.workId.length <= 100 ? search.workId : undefined, q: typeof search.q === 'string' ? search.q.trim().slice(0, 100) : undefined, page: Number.isInteger(Number(search.page)) && Number(search.page) > 0 && Number(search.page) <= 100000 ? Number(search.page) : 1, view: search.view === 'all' || search.view === 'focus' ? search.view : 'radar' }
}
