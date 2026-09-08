import { describe, expect, it } from 'vitest'
import {
  buildCashBookQueryString,
  calculateCashBookTotals,
  canManageCashBookTransaction,
  formatLocalDateInputValue,
  getCashBookPrintRows,
} from './cashBook.utils'
import type { CashBookFilters, CashBookTransaction } from './cashBook.types'

function makeTransaction(overrides: Partial<CashBookTransaction>): CashBookTransaction {
  return {
    id: 'tx-1',
    type: 'INCOME',
    amount: 10000,
    date: '2026-08-24',
    origin: 'MANUAL',
    description: 'Recebimento',
    category: 'Servicos',
    createdAt: '2026-08-24T12:00:00.000Z',
    editable: true,
    ...overrides,
  }
}

describe('buildCashBookQueryString', () => {
  it('builds ordered date range and optional filters', () => {
    const filters: CashBookFilters = {
      from: '2026-08-01',
      to: '2026-08-31',
      type: 'EXPENSE',
      origin: 'MANUAL',
    }

    expect(buildCashBookQueryString(filters)).toBe(
      'from=2026-08-01&to=2026-08-31&type=EXPENSE&origin=MANUAL',
    )
  })

  it('omits empty optional filters', () => {
    const filters: CashBookFilters = {
      from: '2026-08-01',
      to: '2026-08-31',
      type: 'ALL',
      origin: 'ALL',
    }

    expect(buildCashBookQueryString(filters)).toBe(
      'from=2026-08-01&to=2026-08-31',
    )
  })
})

describe('formatLocalDateInputValue', () => {
  it('keeps the local calendar date for late local times', () => {
    const lateLocalDate = new Date(2026, 7, 24, 23, 45, 0)

    expect(formatLocalDateInputValue(lateLocalDate)).toBe('2026-08-24')
  })
})

describe('calculateCashBookTotals', () => {
  it('sums income, expense, and balance in cents', () => {
    const totals = calculateCashBookTotals([
      makeTransaction({ id: 'income-1', type: 'INCOME', amount: 150000 }),
      makeTransaction({ id: 'expense-1', type: 'EXPENSE', amount: 42500 }),
      makeTransaction({ id: 'income-2', type: 'INCOME', amount: 9900 }),
    ])

    expect(totals).toEqual({
      income: 159900,
      expense: 42500,
      balance: 117400,
    })
  })

  it('returns zeroed totals for an empty list', () => {
    expect(calculateCashBookTotals([])).toEqual({
      income: 0,
      expense: 0,
      balance: 0,
    })
  })
})

describe('canManageCashBookTransaction', () => {
  it('allows manual editable transactions only', () => {
    expect(
      canManageCashBookTransaction(
        makeTransaction({ origin: 'MANUAL', editable: true }),
      ),
    ).toBe(true)

    expect(
      canManageCashBookTransaction(
        makeTransaction({ origin: 'INSTALLMENT', editable: false }),
      ),
    ).toBe(false)

    expect(
      canManageCashBookTransaction(
        makeTransaction({ origin: 'MANUAL', editable: false }),
      ),
    ).toBe(false)
  })
})

describe('getCashBookPrintRows', () => {
  it('maps the selected transactions to traditional list rows', () => {
    expect(getCashBookPrintRows([
      makeTransaction({
        type: 'EXPENSE',
        amount: 42500,
        date: '2026-08-24',
        origin: 'FIXED_EXPENSE',
        description: 'Aluguel',
        category: 'Operacional',
      }),
    ])).toEqual([
      {
        date: '24/08/2026',
        type: 'Saída',
        description: 'Aluguel',
        category: 'Operacional',
        origin: 'Despesa fixa',
        amount: '-R$\u00a0425,00',
      },
    ])
  })

  it('labels work cost payments and falls back to the raw origin when unknown', () => {
    const [workCost, unknown] = getCashBookPrintRows([
      makeTransaction({ origin: 'WORK_COST' }),
      // A coluna origin é texto livre no banco: uma origem nova não pode quebrar a tela.
      makeTransaction({ origin: 'SOMETHING_NEW' as CashBookTransaction['origin'] }),
    ])

    expect(workCost.origin).toBe('Custo de obra')
    expect(unknown.origin).toBe('SOMETHING_NEW')
  })
})
