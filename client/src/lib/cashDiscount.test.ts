import { describe, expect, it } from 'vitest'
import { applyCashDiscount, cashDiscountAmount } from './cashDiscount'

describe('applyCashDiscount', () => {
  it('applies the exact integer formula, matching the server', () => {
    expect(applyCashDiscount(10000, 5)).toBe(9500)
    expect(applyCashDiscount(10001, 5)).toBe(9501)
    expect(applyCashDiscount(333, 10)).toBe(300)
  })
  it('returns the same total when percent is 0', () => {
    expect(applyCashDiscount(12345, 0)).toBe(12345)
  })
  it('computes the deducted amount as the difference', () => {
    expect(cashDiscountAmount(10001, 5)).toBe(500)
    expect(cashDiscountAmount(333, 10)).toBe(33)
  })
})
