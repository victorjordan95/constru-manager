import { describe, expect, it, vi } from 'vitest'
import { resolveAttemptKey } from './paymentAttempt'

describe('resolveAttemptKey', () => {
  it('mints a new key when there is no current attempt', () => {
    const makeKey = vi.fn(() => 'key-1')
    const result = resolveAttemptKey(null, 'INSTALLMENT', 'inst-1', 1000, makeKey)
    expect(result).toEqual({ key: 'key-1', targetKind: 'INSTALLMENT', targetId: 'inst-1', amount: 1000 })
    expect(makeKey).toHaveBeenCalledTimes(1)
  })

  it('reuses the same key on a retry with the same target and amount', () => {
    const makeKey = vi.fn(() => 'should-not-be-used')
    const current = { key: 'key-1', targetKind: 'INSTALLMENT' as const, targetId: 'inst-1', amount: 1000 }
    const result = resolveAttemptKey(current, 'INSTALLMENT', 'inst-1', 1000, makeKey)
    expect(result).toBe(current)
    expect(makeKey).not.toHaveBeenCalled()
  })

  it('mints a new key when the amount changes', () => {
    const makeKey = vi.fn(() => 'key-2')
    const current = { key: 'key-1', targetKind: 'INSTALLMENT' as const, targetId: 'inst-1', amount: 1000 }
    const result = resolveAttemptKey(current, 'INSTALLMENT', 'inst-1', 1500, makeKey)
    expect(result).toEqual({ key: 'key-2', targetKind: 'INSTALLMENT', targetId: 'inst-1', amount: 1500 })
  })

  it('mints a new key when the target changes', () => {
    const makeKey = vi.fn(() => 'key-2')
    const current = { key: 'key-1', targetKind: 'INSTALLMENT' as const, targetId: 'inst-1', amount: 1000 }
    const result = resolveAttemptKey(current, 'SALE', 'sale-1', 1000, makeKey)
    expect(result).toEqual({ key: 'key-2', targetKind: 'SALE', targetId: 'sale-1', amount: 1000 })
  })
})
