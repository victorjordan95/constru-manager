import { businessDay } from '../../lib/business-date'
import { buildPendingRadar } from './pending.radar'
import type { PendingItem, PendingQuery, PendingResponse, PendingRole, PendingType } from './pending.types'

export function paginatePendingItems(items: PendingItem[], query: PendingQuery, availableTypes: PendingType[], now: Date, role: PendingRole): PendingResponse {
  if (query.type && !availableTypes.includes(query.type)) throw Object.assign(new Error('FORBIDDEN'), { code: 'FORBIDDEN', statusCode: 403 })
  const text = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
  const q = text(query.q ?? '')
  const filtered = items.filter(item => availableTypes.includes(item.type) && (!query.type || item.type === query.type) && (!query.priority || item.priority === query.priority) && (!query.workId || item.work?.id === query.workId) && (!q || text([item.title, item.description, item.work?.name, item.work?.code, item.client?.name].join(' ')).includes(q)))
    .sort((a, b) => (a.priority === 'URGENT' ? 0 : 1) - (b.priority === 'URGENT' ? 0 : 1) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.type.localeCompare(b.type) || a.id.localeCompare(b.id))
  const byType: Partial<Record<PendingType, number>> = {}
  for (const type of availableTypes) byType[type] = filtered.filter(item => item.type === type).length
  const start = (query.page - 1) * query.pageSize
  return { generatedAt: now.toISOString(), businessDate: businessDay(now).toISOString().slice(0, 10), availableTypes, summary: { total: filtered.length, urgent: filtered.filter(i => i.priority === 'URGENT').length, attention: filtered.filter(i => i.priority === 'ATTENTION').length, byType }, radar: buildPendingRadar(filtered, role), items: filtered.slice(start, start + query.pageSize), page: query.page, pageSize: query.pageSize, total: filtered.length, hasMore: start + query.pageSize < filtered.length }
}
