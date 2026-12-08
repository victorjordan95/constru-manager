import { describe, expect, it } from 'vitest'
import { formatQuantity, maskQuantityInput, parseQuantity, tryParseQuantity } from './quantity'

describe('quantity', () => {
  it('parses pt-BR decimals', () => {
    expect(parseQuantity('12,5')).toBe(12.5)
    expect(parseQuantity('1')).toBe(1)
    expect(parseQuantity('0,125')).toBe(0.125)
  })

  it('rounds to at most 3 decimal places', () => {
    expect(parseQuantity('1,23456')).toBe(1.235)
  })

  it('rejects zero, negative, empty and non-numeric input with a clear message', () => {
    expect(() => parseQuantity('0')).toThrow('Informe uma quantidade válida.')
    expect(() => parseQuantity('-5')).toThrow()
    expect(() => parseQuantity('')).toThrow()
    expect(() => parseQuantity('abc')).toThrow()
  })

  it('tryParseQuantity returns null instead of throwing', () => {
    expect(tryParseQuantity('12,5')).toBe(12.5)
    expect(tryParseQuantity('')).toBeNull()
    expect(tryParseQuantity('0')).toBeNull()
  })

  it('masks free text while typing, capped at 3 decimals', () => {
    expect(maskQuantityInput('125')).toBe('125')
    expect(maskQuantityInput('12,5')).toBe('12,5')
    expect(maskQuantityInput('12,51234')).toBe('12,512')
    expect(maskQuantityInput('12.5')).toBe('12,5')
    expect(maskQuantityInput('abc12,5')).toBe('12,5')
  })

  it('formats a decimal quantity for pt-BR display, trimming trailing zeros', () => {
    expect(formatQuantity(12)).toBe('12')
    expect(formatQuantity(12.5)).toBe('12,5')
    expect(formatQuantity(0.125)).toBe('0,125')
  })
})
