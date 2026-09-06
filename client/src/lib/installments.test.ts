import { describe, it, expect } from 'vitest'
import { calculateInstallments } from './installments'

describe('calculateInstallments', () => {
  it('splits evenly', () => {
    const rows = calculateInstallments(30000, 3, '2026-06-01')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toEqual({ index: 1, dueDate: '2026-06-01', amount: 10000 })
    expect(rows[1]).toEqual({ index: 2, dueDate: '2026-07-01', amount: 10000 })
    expect(rows[2]).toEqual({ index: 3, dueDate: '2026-08-01', amount: 10000 })
  })

  it('puts remainder in last installment', () => {
    const rows = calculateInstallments(10000, 3, '2026-06-01')
    expect(rows[0].amount).toBe(3333)
    expect(rows[1].amount).toBe(3333)
    expect(rows[2].amount).toBe(3334) // 10000 - 3333 - 3333
  })

  it('returns empty array for zero remaining', () => {
    expect(calculateInstallments(0, 3, '2026-06-01')).toEqual([])
  })

  it('returns empty array for zero count', () => {
    expect(calculateInstallments(10000, 0, '2026-06-01')).toEqual([])
  })

  it('advances months correctly', () => {
    const rows = calculateInstallments(20000, 2, '2026-01-31')
    expect(rows[0].dueDate).toBe('2026-01-31')
    expect(rows[1].dueDate).toBe('2026-02-28')
  })

  it('restores the original day after a shorter month and supports leap years', () => {
    expect(calculateInstallments(30000, 3, '2028-01-31').map(row => row.dueDate))
      .toEqual(['2028-01-31', '2028-02-29', '2028-03-31'])
  })
})
