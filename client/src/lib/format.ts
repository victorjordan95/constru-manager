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

/** Portuguese noun for a count: pluralWord(1, 'etapa', 'etapas') -> "etapa". No "(s)" in the UI. */
export function pluralWord(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

/** Count plus noun: plural(3, 'parcela vencida', 'parcelas vencidas') -> "3 parcelas vencidas". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${pluralWord(count, one, many)}`
}
