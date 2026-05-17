import { api } from '@/lib/axios'
import type { Clause, CreateClausePayload, UpdateClausePayload } from './types'

export async function listClauses(): Promise<Clause[]> {
  const { data } = await api.get<Clause[]>('/clauses')
  return data
}

export async function createClause(payload: CreateClausePayload): Promise<Clause> {
  const { data } = await api.post<Clause>('/clauses', payload)
  return data
}

export async function updateClause(id: string, payload: UpdateClausePayload): Promise<Clause> {
  const { data } = await api.put<Clause>(`/clauses/${id}`, payload)
  return data
}

export async function deleteClause(id: string): Promise<void> {
  await api.delete(`/clauses/${id}`)
}
