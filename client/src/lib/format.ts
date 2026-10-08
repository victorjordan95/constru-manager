export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100)
}

/** Today's date in the user's timezone as "YYYY-MM-DD", for date inputs. */
export function todayInputValue(): string {
  // toISOString() is UTC: after 21h in Brasília it already returns tomorrow.
  return new Date().toLocaleDateString('en-CA')
}
