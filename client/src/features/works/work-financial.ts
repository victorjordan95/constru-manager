import { formatCurrency } from '@/lib/format'
import { parseMoney } from './work-csv'

export type ClosingBlocker = { code: string; count: number; amount?: number }

export function parseQuantity(value: string) {
  const normalized = value.trim().replace(/\./g, '').replace(',', '.')
  const quantity = Number(normalized)
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Informe uma quantidade válida.')
  return quantity
}

export function costAmountFromForm(total: string, quantity: string, unitPrice: string) {
  if (total.trim()) return parseMoney(total)
  if (!quantity.trim() || !unitPrice.trim()) throw new Error('Informe o valor total ou a quantidade com valor unitário.')
  return Math.round(parseQuantity(quantity) * parseMoney(unitPrice))
}

export function closingBlockerLabel(blocker: ClosingBlocker) {
  if (blocker.code === 'WORK_NOT_COMPLETED') return 'Marque a obra como concluída'
  if (blocker.code === 'PENDING_PAYMENT') return `${blocker.count} ${blocker.count === 1 ? 'pagamento pendente' : 'pagamentos pendentes'}${blocker.amount ? ` (${formatCurrency(blocker.amount)})` : ''}`
  if (blocker.code === 'MISSING_RECEIPT') return `${blocker.count} ${blocker.count === 1 ? 'gasto sem comprovante' : 'gastos sem comprovante'}`
  return 'Existe uma pendência financeira'
}
