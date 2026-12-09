import { z } from 'zod'

// Quantities (m², m, kg...) carry up to 3 decimal places. They are stored as
// double precision so the API keeps returning plain JSON numbers, and every
// calculation goes through integer thousandths to avoid float drift.
export const QUANTITY_SCALE = 1000
export const MAX_QUANTITY = 1_000_000

/** Integer thousandths of a quantity that already has at most 3 decimals. */
export function toMilli(quantity: number): number {
  return Math.round(quantity * QUANTITY_SCALE)
}

export function fromMilli(milli: number): number {
  return milli / QUANTITY_SCALE
}

export function hasAtMostThreeDecimals(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value * QUANTITY_SCALE - toMilli(value)) < 1e-6
}

/** Positive quantity with at most 3 decimal places (e.g. 12.5 m²). */
export const quantitySchema = z
  .number()
  .positive('quantity must be greater than 0')
  .max(MAX_QUANTITY)
  .refine(hasAtMostThreeDecimals, 'quantity must have at most 3 decimal places')

/** Non-negative stock level with at most 3 decimal places. */
export const stockQuantitySchema = z
  .number()
  .min(0)
  .max(MAX_QUANTITY * 1000)
  .refine(hasAtMostThreeDecimals, 'stock must have at most 3 decimal places')

// a * b / divisor rounded half up, in BigInt so large prices never lose precision.
function mulDivRoundHalfUp(a: number, b: number, divisor: number): number {
  const product = BigInt(a) * BigInt(b)
  const d = BigInt(divisor)
  const negative = product < 0n
  const abs = negative ? -product : product
  const rounded = (abs * 2n + d) / (2n * d)
  return Number(negative ? -rounded : rounded)
}

/** Line total in cents: quantity × unit price, rounded once (half up). */
export function lineTotalCents(quantity: number, unitPriceCents: number): number {
  return mulDivRoundHalfUp(toMilli(quantity), unitPriceCents, QUANTITY_SCALE)
}

/** Quantity of a kit component for `quoteQuantity` kits, rounded to 3 decimals (half up). */
export function multiplyQuantities(left: number, right: number): number {
  return fromMilli(mulDivRoundHalfUp(toMilli(left), toMilli(right), QUANTITY_SCALE))
}

/** Exact sum of quantities with at most 3 decimals each. */
export function addQuantities(...values: number[]): number {
  return fromMilli(values.reduce((sum, value) => sum + toMilli(value), 0))
}

type StockClient = { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<number> }

/**
 * Adds `delta` (negative to deduct) to a product's stock in one atomic update,
 * keeping the stored value at 3 decimals so repeated fractional moves never drift.
 * Returns how many rows changed (0 when the product is not in the organization).
 */
export function adjustProductStock(db: StockClient, productId: string, organizationId: string, delta: number): Promise<number> {
  return db.$executeRaw`
    UPDATE "Product"
    SET "stockQty" = ROUND(("stockQty"::numeric + ${delta}::numeric), 3)::double precision
    WHERE "id" = ${productId} AND "organizationId" = ${organizationId}
  `
}
