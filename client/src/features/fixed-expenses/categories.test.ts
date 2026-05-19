import { describe, it, expect } from 'vitest'
import { isOtherCategory, FIXED_EXPENSE_CATEGORIES } from './categories'

describe('isOtherCategory', () => {
  it('returns false for null', () => {
    expect(isOtherCategory(null)).toBe(false)
  })
  it('returns false for empty string', () => {
    expect(isOtherCategory('')).toBe(false)
  })
  it('returns false for every known category', () => {
    FIXED_EXPENSE_CATEGORIES.forEach((cat) => {
      expect(isOtherCategory(cat)).toBe(false)
    })
  })
  it('returns true for a free-text category not in the list', () => {
    expect(isOtherCategory('Boleto de Compra')).toBe(true)
    expect(isOtherCategory('Internet')).toBe(true)
  })
})
