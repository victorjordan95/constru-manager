/** Total after a cash (à vista) discount, in cents. Integer-only formula — matches the server
 *  exactly so the preview, the PDF and the accepted sale never differ by a cent from rounding. */
export function applyCashDiscount(totalCents: number, percent: number): number {
  return Math.round((totalCents * (100 - percent)) / 100)
}

/** Amount deducted by the cash discount, in cents. */
export function cashDiscountAmount(totalCents: number, percent: number): number {
  return totalCents - applyCashDiscount(totalCents, percent)
}
