import type {
  CashBookFilters,
  CashBookTotals,
  CashBookTransaction,
} from './cashBook.types'

export function buildCashBookQueryString(filters: CashBookFilters): string {
  const params = new URLSearchParams()

  params.set('startDate', filters.startDate)
  params.set('endDate', filters.endDate)

  if (filters.type !== 'ALL') {
    params.set('type', filters.type)
  }

  if (filters.origin !== 'ALL') {
    params.set('origin', filters.origin)
  }

  return params.toString()
}

export function calculateCashBookTotals(
  transactions: CashBookTransaction[],
): CashBookTotals {
  return transactions.reduce<CashBookTotals>(
    (totals, transaction) => {
      if (transaction.type === 'INCOME') {
        totals.income += transaction.amount
        totals.balance += transaction.amount
      } else {
        totals.expense += transaction.amount
        totals.balance -= transaction.amount
      }

      return totals
    },
    { income: 0, expense: 0, balance: 0 },
  )
}

export function canManageCashBookTransaction(
  transaction: CashBookTransaction,
): boolean {
  return transaction.editable && transaction.origin === 'MANUAL'
}

export function filterCashBookTransactions(
  transactions: CashBookTransaction[],
  filters: CashBookFilters,
): CashBookTransaction[] {
  const start = filters.startDate ? `${filters.startDate}T00:00:00` : null
  const end = filters.endDate ? `${filters.endDate}T23:59:59` : null

  return transactions.filter((transaction) => {
    const transactionDate = `${transaction.date}T12:00:00`

    if (start && transactionDate < start) {
      return false
    }

    if (end && transactionDate > end) {
      return false
    }

    if (filters.type !== 'ALL' && transaction.type !== filters.type) {
      return false
    }

    if (filters.origin !== 'ALL' && transaction.origin !== filters.origin) {
      return false
    }

    return true
  })
}

export function formatCashBookDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')
}

export function formatLocalDateInputValue(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function getCurrentMonthCashBookFilters(now = new Date()): CashBookFilters {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const lastDay = new Date(year, now.getMonth() + 1, 0).getDate()

  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
    type: 'ALL',
    origin: 'ALL',
  }
}
