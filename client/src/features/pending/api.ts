import { api } from '@/lib/axios'
import type { PendingItemState, PendingQuery, PendingResponse, PendingType } from './types'
export async function getPending(query: PendingQuery) { return (await api.get<PendingResponse>('/pending', { params: query })).data }
export async function getPendingItemState(type: PendingType, sourceId: string, signal?: AbortSignal) { return (await api.get<PendingItemState>(`/pending/items/${type}/${encodeURIComponent(sourceId)}`, { signal })).data }
