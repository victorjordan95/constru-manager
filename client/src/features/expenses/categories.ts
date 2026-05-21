export const EXPENSE_CATEGORIES = [
  'Imposto',
  'Financiamento',
  'Contabilidade',
  'Utilidades',
  'Mensalidade',
  'Aluguel',
  'Pessoal',
  'Seguro',
] as const

export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number] | 'Outros'

export function isOtherCategory(cat: string | null | undefined): boolean {
  if (!cat) return false
  return !(EXPENSE_CATEGORIES as readonly string[]).includes(cat)
}
