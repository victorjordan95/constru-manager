export interface InstallmentPreview {
  index: number    // 1-based
  dueDate: string  // "YYYY-MM-DD"
  amount: number   // integer cents
}

/**
 * Calculate equal monthly installments for a given remaining amount.
 * The last installment absorbs any rounding remainder.
 *
 * @param remaining - total amount in cents to split
 * @param count     - number of installments (must be >= 1)
 * @param firstDate - "YYYY-MM-DD" date of first installment
 */
export function calculateInstallments(
  remaining: number,
  count: number,
  firstDate: string,
): InstallmentPreview[] {
  if (count <= 0 || remaining <= 0) return []

  const base = Math.floor(remaining / count)
  const remainder = remaining - base * count
  const [year, month, day] = firstDate.split('-').map(Number)

  return Array.from({ length: count }, (_, i) => {
    // Clamp to the target month's last day without drifting subsequent months.
    const lastDay = new Date(Date.UTC(year, month + i, 0)).getUTCDate()
    const d = new Date(Date.UTC(year, month - 1 + i, Math.min(day, lastDay)))
    const dueDate = d.toISOString().slice(0, 10)
    const amount = i === count - 1 ? base + remainder : base
    return { index: i + 1, dueDate, amount }
  })
}
