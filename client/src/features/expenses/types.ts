export interface Expense {
  id: string
  name: string
  amount: number
  isRecurring: boolean
  dueDay: number | null
  dueDate: string | null
  category: string | null
  isActive: boolean
  endsAt: string | null
}

export interface CreateExpensePayload {
  isRecurring: boolean
  name: string
  amount: number
  dueDay?: number | null
  dueDate?: string | null
  category?: string
  endsAt?: string | null
}

export type UpdateExpensePayload = Partial<Omit<CreateExpensePayload, 'isRecurring'>>
