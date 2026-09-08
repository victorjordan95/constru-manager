export type CashBookTransactionType = 'INCOME' | 'EXPENSE'

export type CashBookOrigin = 'MANUAL' | 'INSTALLMENT' | 'FIXED_EXPENSE' | 'SALE_PAYMENT' | 'WORK_COST'

export type CashBookTypeFilter = 'ALL' | CashBookTransactionType

export type CashBookOriginFilter = 'ALL' | CashBookOrigin

export interface CashBookTransaction {
  id: string
  type: CashBookTransactionType
  amount: number
  date: string
  origin: CashBookOrigin
  description: string | null
  category: string | null
  createdAt: string
  editable: boolean
}

export interface CashBookFilters {
  from: string
  to: string
  type: CashBookTypeFilter
  origin: CashBookOriginFilter
}

export interface CashBookTotals {
  income: number
  expense: number
  balance: number
}

export interface CashBookTransactionPayload {
  type: CashBookTransactionType
  amount: number
  date: string
  description: string
  category?: string
}
