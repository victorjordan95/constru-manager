/**
 * Decimal quantity utilities for pt-BR (e.g. "12,5" m², "0,75" m³), up to 3 decimal places.
 * Mirrors the mask/parse/format split already used for money in `currencyInput.ts`.
 */

const MAX_DECIMALS = 3

/** Masks free text while typing: digits, a single separator, up to 3 decimal places. */
export function maskQuantityInput(rawInput: string): string {
  const cleaned = rawInput.replace(/[^0-9.,]/g, '').replace(/\./g, ',')
  const firstComma = cleaned.indexOf(',')
  if (firstComma === -1) return cleaned
  const intPart = cleaned.slice(0, firstComma)
  const decPart = cleaned.slice(firstComma + 1).replace(/,/g, '').slice(0, MAX_DECIMALS)
  return `${intPart},${decPart}`
}

/** Parses a pt-BR decimal quantity. Throws with a user-facing message when empty, non-numeric, zero or negative. */
export function parseQuantity(value: string): number {
  const normalized = value.trim().replace(/\./g, '').replace(',', '.')
  const quantity = Number(normalized)
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Informe uma quantidade válida.')
  return Math.round(quantity * 1000) / 1000
}

/** Same as parseQuantity, but returns null instead of throwing — for live previews that must skip an
 *  item still being typed instead of crashing the render. */
export function tryParseQuantity(value: string): number | null {
  try {
    return parseQuantity(value)
  } catch {
    return null
  }
}

/** Value of a saved quantity as it goes back into a form field: comma decimal, no thousands
 *  separator (parseQuantity reads a dot as a thousands separator, so "12.5" would become 125). */
export function toQuantityInput(value: number): string {
  return String(value).replace('.', ',')
}

/** Stock level typed by the user: like parseQuantity, but zero is allowed. */
export function parseStock(value: string): number {
  const stock = Number(value.trim().replace(/\./g, '').replace(',', '.'))
  if (value.trim() === '' || !Number.isFinite(stock) || stock < 0) throw new Error('Informe um estoque válido (zero ou mais).')
  return Math.round(stock * 1000) / 1000
}

/** Line total in cents, rounded once (half up) from integer thousandths, same as the server. */
export function lineTotalCents(quantity: number, unitPriceCents: number): number {
  return Math.round((Math.round(quantity * 1000) * unitPriceCents) / 1000)
}

/** Formats a decimal quantity for display: pt-BR separators, up to 3 decimals, no trailing zeros. */
export function formatQuantity(value: number): string {
  return value.toLocaleString('pt-BR')
}
