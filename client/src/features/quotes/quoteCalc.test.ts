import { describe, expect, it } from 'vitest'
import { buildQuoteItems, quoteDisplayTotal, sumQuoteItems, type QuoteCalcItem } from './quoteCalc'

const productPriceMap = new Map([['tile', 1000]]) // R$ 10,00 / m²
const kitPriceMap = new Map([['kit-a', 5000]])

function row(partial: Partial<QuoteCalcItem>): QuoteCalcItem {
  return { type: 'product', productId: '', kitId: '', quantity: '1', ...partial }
}

describe('sumQuoteItems', () => {
  it('multiplies unit price by a fractional quantity, rounded to the nearest cent', () => {
    const total = sumQuoteItems([row({ productId: 'tile', quantity: '12,5' })], productPriceMap, kitPriceMap)
    expect(total).toBe(12500) // 12.5 m² × R$ 10,00
  })

  it('skips a row whose quantity is still invalid/empty instead of crashing', () => {
    const total = sumQuoteItems(
      [row({ productId: 'tile', quantity: '' }), row({ productId: 'tile', quantity: '2' })],
      productPriceMap,
      kitPriceMap,
    )
    expect(total).toBe(2000)
  })

  it('sums kit rows using the kit price map', () => {
    const total = sumQuoteItems([row({ type: 'kit', kitId: 'kit-a', quantity: '2' })], productPriceMap, kitPriceMap)
    expect(total).toBe(10000)
  })
})

describe('buildQuoteItems', () => {
  it('sends the decimal quantity through untouched (no parseInt truncation)', () => {
    const result = buildQuoteItems([row({ productId: 'tile', quantity: '12,5' })])
    expect(result.error).toBeNull()
    expect(result.items).toEqual([{ productId: 'tile', quantity: 12.5 }])
  })

  it('skips rows with nothing selected', () => {
    const result = buildQuoteItems([row({ productId: '', quantity: '' })])
    expect(result.error).toBeNull()
    expect(result.items).toEqual([])
  })

  it('blocks the whole save with a clear message when a selected row has an invalid quantity', () => {
    const result = buildQuoteItems([
      row({ productId: 'tile', quantity: '2' }),
      row({ productId: 'tile', quantity: '0' }),
    ])
    expect(result.items).toEqual([])
    expect(result.error).toMatch(/quantidade válida/)
  })
})

describe('quoteDisplayTotal', () => {
  it('uses the sale total once the quote has been sold', () => {
    expect(quoteDisplayTotal({ activeVersion: { total: 10000 }, sale: { total: 9500 } })).toBe(9500)
  })
  it('falls back to the proposal total before a sale exists', () => {
    expect(quoteDisplayTotal({ activeVersion: { total: 10000 }, sale: null })).toBe(10000)
  })
  it('returns 0 when there is neither a sale nor an active version', () => {
    expect(quoteDisplayTotal({ activeVersion: null, sale: null })).toBe(0)
  })
})
