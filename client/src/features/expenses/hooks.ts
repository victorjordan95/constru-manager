import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { listExpenses, getExpense, createExpense, updateExpense, deleteExpense } from './api'
import type { CreateExpensePayload, UpdateExpensePayload } from './types'

export function useExpenses() {
  return useQuery({ queryKey: ['expenses'], queryFn: listExpenses })
}

export function useExpense(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['expenses', id],
    queryFn: () => getExpense(id),
    enabled: (options?.enabled ?? true) && Boolean(id),
  })
}

export function useCreateExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateExpensePayload) => createExpense(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}

export function useUpdateExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateExpensePayload }) =>
      updateExpense(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}

export function useDeleteExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteExpense(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}
