import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { listClauses, createClause, updateClause, deleteClause } from './api'
import type { CreateClausePayload, UpdateClausePayload } from './types'

export function useClauses() {
  return useQuery({ queryKey: ['clauses'], queryFn: listClauses })
}

export function useCreateClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateClausePayload) => createClause(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}

export function useUpdateClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateClausePayload }) => updateClause(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}

export function useDeleteClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteClause(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}
