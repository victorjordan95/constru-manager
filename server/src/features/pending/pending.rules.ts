import { businessDay } from '../../lib/business-date'
import { isStageOverdue, type WorkStatus, type WorkStageStatus } from '../works/works.utils'
import { getInstallmentStatus } from '../finance/finance.service'
import { calculateWorkFinancialSummary, type SummaryCost } from '../works/work-financial-summary'
import type { PendingItem, PendingRole, PendingType } from './pending.types'

export type PendingWorkSource = {
  id: string; workNumber: number; name: string; status: WorkStatus
  client: { id: string; name: string } | null; financiallyClosed: boolean
  stages: { id: string; name: string; dueDate: Date | null; status: WorkStageStatus }[]
  budgetLines: { stageId: string | null; amount: number }[]
  costs: (SummaryCost & { id: string; description: string; receiptFileId: string | null; incurredAt: Date | null; createdAt: Date })[]
}
export type PendingInstallmentSource = {
  id: string; amount: number; paidAmount: number; dueDate: Date
  client: { id: string; name: string }; work: { id: string; name: string; code: string } | null
}
export type PendingQuoteSource = {
  id: string; quoteNumber: number; status: string; validUntil: Date | null
  client: { id: string; name: string }; totalCents: number | null
  sentAt: Date; viewed: boolean; lastFollowUpAt: Date | null
}
// Days without contact before a quote with no answer shows up, and how close to
// the end of its validity it becomes urgent.
export const QUOTE_QUIET_DAYS = 3
export const QUOTE_EXPIRING_DAYS = 3
export function allowedPendingTypes(role: PendingRole): PendingType[] {
  const types: PendingType[] = ['STAGE_OVERDUE', 'RECEIVABLE_OVERDUE', 'WORK_OVER_BUDGET', 'MISSING_RECEIPT', 'WHATSAPP_DOCUMENT', 'WHATSAPP_REPLY', 'QUOTE_FOLLOWUP']
  return types.filter(type => role === 'SALES' ? !['RECEIVABLE_OVERDUE', 'WHATSAPP_DOCUMENT'].includes(type) : role === 'FINANCE' ? !['WHATSAPP_REPLY', 'QUOTE_FOLLOWUP'].includes(type) : true)
}
export function buildPendingItems(works: PendingWorkSource[], installments: PendingInstallmentSource[], now: Date, quotes: PendingQuoteSource[] = []): PendingItem[] {
  const items = new Map<string, PendingItem>()
  const day = businessDay(now)
  const date = (value: Date) => value.toISOString().slice(0, 10)
  const overdue = (value: Date) => Math.floor((day.getTime() - Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())) / 86400000)
  const add = (item: PendingItem) => items.set(item.id, item)
  for (const source of works) {
    if (source.status === 'CANCELLED') continue
    const work = { id: source.id, name: source.name, code: `OBR-${String(source.workNumber).padStart(6, '0')}` }
    const base = { work, client: source.client, dueDate: null, referenceDate: null, daysOverdue: null, amountCents: null }
    if (source.status !== 'COMPLETED') for (const stage of source.stages) {
      if (!isStageOverdue(stage, now)) continue
      add({ ...base, id: `STAGE_OVERDUE:${stage.id}`, type: 'STAGE_OVERDUE', priority: 'URGENT', title: stage.name, description: 'Etapa com prazo vencido', dueDate: date(stage.dueDate!), referenceDate: date(stage.dueDate!), daysOverdue: overdue(stage.dueDate!), target: { kind: 'WORK_STAGE', workId: source.id, stageId: stage.id } })
    }
    if (source.financiallyClosed) continue
    const summary = calculateWorkFinancialSummary(source.budgetLines, source.costs, null)
    if (summary.budget > 0 && summary.forecast > summary.budget) add({ ...base, id: `WORK_OVER_BUDGET:${source.id}`, type: 'WORK_OVER_BUDGET', priority: 'URGENT', title: 'Previsão acima do orçamento', description: 'Os custos previstos excedem o orçamento atual da obra', amountCents: summary.forecast - summary.budget, target: { kind: 'WORK_COSTS', workId: source.id } })
    for (const cost of source.costs) if (cost.status !== 'CANCELLED' && !cost.receiptFileId) add({ ...base, id: `MISSING_RECEIPT:${cost.id}`, type: 'MISSING_RECEIPT', priority: 'ATTENTION', title: cost.description, description: 'Custo sem comprovante vinculado', referenceDate: date(cost.incurredAt ?? cost.createdAt), target: { kind: 'WORK_RECEIPT', workId: source.id, costId: cost.id } })
  }
  for (const installment of installments) {
    if (getInstallmentStatus(installment.amount, installment.paidAmount, installment.dueDate, now) !== 'OVERDUE') continue
    add({ id: `RECEIVABLE_OVERDUE:${installment.id}`, type: 'RECEIVABLE_OVERDUE', priority: 'URGENT', title: `Parcela de ${installment.client.name}`, description: 'Parcela vencida com saldo em aberto', client: installment.client, work: installment.work, dueDate: date(installment.dueDate), referenceDate: date(installment.dueDate), daysOverdue: overdue(installment.dueDate), amountCents: Math.max(0, installment.amount - installment.paidAmount), target: { kind: 'RECEIVABLE', installmentId: installment.id } })
  }
  for (const quote of quotes) {
    if (quote.status !== 'SENT' && quote.status !== 'VIEWED') continue
    // validUntil is a calendar day: negative days left means it already expired.
    const daysLeft = quote.validUntil ? -overdue(quote.validUntil) : null
    if (daysLeft !== null && daysLeft < 0) continue
    const lastContact = quote.lastFollowUpAt && quote.lastFollowUpAt > quote.sentAt ? quote.lastFollowUpAt : quote.sentAt
    const quietDays = overdue(businessDay(lastContact))
    const expiring = daysLeft !== null && daysLeft <= QUOTE_EXPIRING_DAYS
    if (quietDays < (expiring ? 1 : QUOTE_QUIET_DAYS)) continue
    const sentDays = overdue(businessDay(quote.sentAt))
    const description = [
      `Enviado há ${sentDays} ${sentDays === 1 ? 'dia' : 'dias'}`,
      quote.viewed ? 'cliente abriu o link' : 'cliente ainda não abriu o link',
      ...(quote.validUntil ? [`vale até ${date(quote.validUntil).split('-').reverse().slice(0, 2).join('/')}`] : []),
    ].join(' · ')
    add({ id: `QUOTE_FOLLOWUP:${quote.id}`, type: 'QUOTE_FOLLOWUP', priority: expiring ? 'URGENT' : 'ATTENTION', title: `Orçamento nº ${quote.quoteNumber} sem resposta`, description, work: null, client: quote.client, dueDate: quote.validUntil ? date(quote.validUntil) : null, referenceDate: date(businessDay(quote.sentAt)), daysOverdue: null, amountCents: quote.totalCents, target: { kind: 'QUOTE', quoteId: quote.id } })
  }
  return [...items.values()]
}
