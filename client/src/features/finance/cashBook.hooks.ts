import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createCashBookTransaction,
  deleteCashBookTransaction,
  listCashBookTransactions,
  updateCashBookTransaction,
} from './cashBook.api'
import type { CashBookFilters, CashBookTransactionPayload } from './cashBook.types'

export function useCashBookTransactions(filters: CashBookFilters) {
  return useQuery({
    queryKey: ['cash-book', filters],
    queryFn: () => listCashBookTransactions(filters),
  })
}

function useCashBookInvalidation() {
  const queryClient = useQueryClient()

  return async () => {
    await queryClient.invalidateQueries({ queryKey: ['cash-book'] })
    await queryClient.invalidateQueries({ queryKey: ['finance'] })
  }
}

export function useCreateCashBookTransaction() {
  const invalidate = useCashBookInvalidation()

  return useMutation({
    mutationFn: (payload: CashBookTransactionPayload) => createCashBookTransaction(payload),
    onSuccess: invalidate,
  })
}

export function useUpdateCashBookTransaction() {
  const invalidate = useCashBookInvalidation()

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CashBookTransactionPayload }) =>
      updateCashBookTransaction(id, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteCashBookTransaction() {
  const invalidate = useCashBookInvalidation()

  return useMutation({
    mutationFn: (id: string) => deleteCashBookTransaction(id),
    onSuccess: invalidate,
  })
}
