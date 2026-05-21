import { api } from '@/lib/axios'
import type { Expense, CreateExpensePayload, UpdateExpensePayload } from './types'

export async function listExpenses(): Promise<Expense[]> {
  const { data } = await api.get<Expense[]>('/expenses')
  return data
}

export async function getExpense(id: string): Promise<Expense> {
  const { data } = await api.get<Expense>(`/expenses/${id}`)
  return data
}

export async function createExpense(payload: CreateExpensePayload): Promise<Expense> {
  const { data } = await api.post<Expense>('/expenses', payload)
  return data
}

export async function updateExpense(id: string, payload: UpdateExpensePayload): Promise<Expense> {
  const { data } = await api.put<Expense>(`/expenses/${id}`, payload)
  return data
}

export async function deleteExpense(id: string): Promise<void> {
  await api.delete(`/expenses/${id}`)
}
