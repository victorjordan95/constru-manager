import { lineTotalCents, parseQuantity, tryParseQuantity } from '@/lib/quantity'

/** Value to show for a quote: once sold, the sale total (post cash-discount if applied);
 *  otherwise the current proposal total. */
export function quoteDisplayTotal(quote: { activeVersion: { total: number } | null; sale: { total: number } | null }): number {
  return quote.sale ? quote.sale.total : quote.activeVersion?.total ?? 0
}

export interface QuoteCalcItem {
  type: 'product' | 'kit'
  productId: string
  kitId: string
  quantity: string
}

const INVALID_QUANTITY_MESSAGE =
  'Informe uma quantidade válida (maior que zero, até 3 casas decimais) em todos os itens.'

/**
 * Sum of (unit price × quantity), in cents, for rows with a valid, positive quantity. A row still
 * being typed (invalid quantity) is skipped here — buildQuoteItems is what blocks the save.
 */
export function sumQuoteItems(
  rows: QuoteCalcItem[],
  productPriceMap: Map<string, number>,
  kitPriceMap: Map<string, number>,
): number {
  return rows.reduce((sum, row) => {
    const qty = tryParseQuantity(row.quantity)
    if (qty === null) return sum
    const unitPrice =
      row.type === 'product' ? productPriceMap.get(row.productId) ?? 0 : kitPriceMap.get(row.kitId) ?? 0
    return sum + lineTotalCents(qty, unitPrice)
  }, 0)
}

export interface BuiltQuoteItem {
  productId?: string
  kitId?: string
  quantity: number
}

export interface BuildQuoteItemsResult {
  items: BuiltQuoteItem[]
  error: string | null
}

/**
 * Validates every row that has a product/kit selected. A row with nothing selected is skipped
 * (incomplete, not yet filled in); a row with a selection but an invalid quantity blocks the whole
 * save with a clear message instead of being silently dropped.
 */
export function buildQuoteItems(rows: QuoteCalcItem[]): BuildQuoteItemsResult {
  const items: BuiltQuoteItem[] = []
  for (const row of rows) {
    const hasSelection = row.type === 'product' ? Boolean(row.productId) : Boolean(row.kitId)
    if (!hasSelection) continue
    try {
      const quantity = parseQuantity(row.quantity)
      items.push(row.type === 'product' ? { productId: row.productId, quantity } : { kitId: row.kitId, quantity })
    } catch {
      return { items: [], error: INVALID_QUANTITY_MESSAGE }
    }
  }
  return { items, error: null }
}
