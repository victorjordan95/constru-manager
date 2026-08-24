import { api } from '@/lib/axios'
import type {
  CashBookFilters,
  CashBookTransaction,
  CashBookTransactionPayload,
} from './cashBook.types'
import { buildCashBookQueryString } from './cashBook.utils'

export async function listCashBookTransactions(
  filters: CashBookFilters,
): Promise<CashBookTransaction[]> {
  const query = buildCashBookQueryString(filters)
  const path = query ? `/finance/transactions?${query}` : '/finance/transactions'
  const { data } = await api.get<CashBookTransaction[]>(path)
  return data
}

export async function createCashBookTransaction(
  payload: CashBookTransactionPayload,
): Promise<CashBookTransaction> {
  const { data } = await api.post<CashBookTransaction>('/finance/transactions', payload)
  return data
}

export async function updateCashBookTransaction(
  id: string,
  payload: CashBookTransactionPayload,
): Promise<CashBookTransaction> {
  const { data } = await api.put<CashBookTransaction>(`/finance/transactions/${id}`, payload)
  return data
}

export async function deleteCashBookTransaction(id: string): Promise<void> {
  await api.delete(`/finance/transactions/${id}`)
}
