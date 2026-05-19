export const FIXED_EXPENSE_CATEGORIES = [
  'Imposto',
  'Financiamento',
  'Contabilidade',
  'Utilidades',
  'Mensalidade',
  'Aluguel',
  'Pessoal',
  'Seguro',
] as const

export type FixedExpenseCategory = typeof FIXED_EXPENSE_CATEGORIES[number] | 'Outros'

export function isOtherCategory(cat: string | null | undefined): boolean {
  if (!cat) return false
  return !(FIXED_EXPENSE_CATEGORIES as readonly string[]).includes(cat)
}
