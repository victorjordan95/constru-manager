import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { businessDay } from '../../lib/business-date'
import { allowedPendingTypes, buildPendingItems, type PendingWorkSource, type PendingInstallmentSource, type PendingQuoteSource } from './pending.rules'
import { paginatePendingItems } from './pending.feed'
import { whatsappPending, getEvidence, evidencePending } from '../whatsapp/whatsapp.service'
import type { PendingItemState, PendingQuery, PendingRole, PendingType } from './pending.types'

async function workSources(db: Prisma.TransactionClient, organizationId: string, where: Prisma.WorkWhereInput): Promise<PendingWorkSource[]> {
  const rows = await db.work.findMany({ where: { AND: [{ organizationId }, where] }, select: {
    id: true, name: true, workNumber: true, status: true,
    client: { select: { id: true, name: true, organizationId: true } },
    sale: { select: { quote: { select: { organizationId: true, client: { select: { id: true, name: true, organizationId: true } } } } } },
    stages: { select: { id: true, name: true, status: true, dueDate: true } },
    budgetLines: { select: { stageId: true, amount: true } },
    financialClosures: { where: { reopenedAt: null }, take: 1, select: { id: true } },
    costs: { select: { id: true, stageId: true, description: true, amount: true, status: true, receiptFileId: true, incurredAt: true, createdAt: true, payments: { select: { amount: true } } } },
  } })
  return rows.map(row => {
    const client = row.client ?? (row.sale?.quote.organizationId === organizationId ? row.sale.quote.client : null)
    return { ...row, client: client?.organizationId === organizationId ? { id: client.id, name: client.name } : null, financiallyClosed: row.financialClosures.length > 0, costs: row.costs.map(cost => {
      const paidAmount = cost.payments.reduce((sum, payment) => sum + payment.amount, 0)
      return { ...cost, paidAmount, remainingAmount: cost.status === 'CANCELLED' ? 0 : Math.max(0, cost.amount - paidAmount) }
    }) }
  })
}
async function installmentSources(db: Prisma.TransactionClient, organizationId: string, where: Prisma.InstallmentWhereInput): Promise<PendingInstallmentSource[]> {
  const rows = await db.installment.findMany({ where: { AND: [{ sale: { quote: { organizationId } } }, where] }, select: { id: true, amount: true, paidAmount: true, dueDate: true, sale: { select: { quote: { select: { client: { select: { id: true, name: true, organizationId: true } } } }, work: { select: { id: true, name: true, workNumber: true, organizationId: true } } } } } })
  return rows.filter(row => row.sale.quote.client.organizationId === organizationId).map(row => ({ id: row.id, amount: row.amount, paidAmount: row.paidAmount, dueDate: row.dueDate, client: { id: row.sale.quote.client.id, name: row.sale.quote.client.name }, work: row.sale.work?.organizationId === organizationId ? { id: row.sale.work.id, name: row.sale.work.name, code: `OBR-${String(row.sale.work.workNumber).padStart(6, '0')}` } : null }))
}
async function quoteSources(db: Prisma.TransactionClient, organizationId: string, where: Prisma.QuoteWhereInput): Promise<PendingQuoteSource[]> {
  const rows = await db.quote.findMany({ where: { AND: [{ organizationId, isActive: true }, where] }, select: {
    id: true, quoteNumber: true, status: true, validUntil: true, createdAt: true, lastFollowUpAt: true,
    client: { select: { id: true, name: true, organizationId: true } },
    activeVersion: { select: { total: true } },
    publicLinks: { where: { revokedAt: null }, orderBy: { sentAt: 'desc' }, take: 1, select: { sentAt: true, firstViewedAt: true } },
  } })
  return rows.filter(row => row.client.organizationId === organizationId).map(row => ({
    id: row.id, quoteNumber: row.quoteNumber, status: row.status, validUntil: row.validUntil, lastFollowUpAt: row.lastFollowUpAt,
    client: { id: row.client.id, name: row.client.name }, totalCents: row.activeVersion?.total ?? null,
    // Quotes sent before public links were recorded: creation date, which edits do not move.
    sentAt: row.publicLinks[0]?.sentAt ?? row.createdAt,
    viewed: row.status === 'VIEWED' || Boolean(row.publicLinks[0]?.firstViewedAt),
  }))
}
export async function getPending(org: string, role: PendingRole, query: PendingQuery, now = new Date(), whatsappAccess = false) {
  const allowed = allowedPendingTypes(role).filter(type => whatsappAccess || !type.startsWith('WHATSAPP_'))
  if (query.type && !allowed.includes(query.type)) throw Object.assign(new Error('FORBIDDEN'), { code: 'FORBIDDEN', statusCode: 403 })
  return prisma.$transaction(async db => {
    const works = await workSources(db, org, { status: { not: 'CANCELLED' } })
    const installments = allowed.includes('RECEIVABLE_OVERDUE') ? await installmentSources(db, org, { dueDate: { lt: businessDay(now) } }) : []
    const whatsapp = whatsappAccess ? await whatsappPending(db, org, role, now) : []
    const quotes = allowed.includes('QUOTE_FOLLOWUP') ? await quoteSources(db, org, { status: { in: ['SENT', 'VIEWED'] } }) : []
    return paginatePendingItems([...buildPendingItems(works, installments, now, quotes), ...whatsapp], query, allowed, now, role)
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}
export async function getPendingItemState(org: string, role: PendingRole, type: PendingType, sourceId: string, now = new Date(), whatsappAccess = false): Promise<PendingItemState | null> {
  if (!allowedPendingTypes(role).includes(type)) throw Object.assign(new Error('FORBIDDEN'), { code: 'FORBIDDEN', statusCode: 403 })
  if (type === 'WHATSAPP_DOCUMENT' || type === 'WHATSAPP_REPLY') {
    if (!whatsappAccess) throw Object.assign(new Error('FORBIDDEN'), { code: 'FORBIDDEN', statusCode: 403 })
    const message = await getEvidence(org, sourceId, role)
    if (!message || (message.kind === 'REQUEST') !== (type === 'WHATSAPP_REPLY')) return null
    const item = evidencePending(message, now)
    return item ? { state: 'OPEN', item } : { state: 'RESOLVED', item: null }
  }
  return prisma.$transaction(async db => {
    let works: PendingWorkSource[] = [], installments: PendingInstallmentSource[] = [], quotes: PendingQuoteSource[] = []
    if (type === 'QUOTE_FOLLOWUP') quotes = await quoteSources(db, org, { id: sourceId })
    else if (type === 'RECEIVABLE_OVERDUE') installments = await installmentSources(db, org, { id: sourceId })
    else works = await workSources(db, org, type === 'STAGE_OVERDUE' ? { stages: { some: { id: sourceId } } } : type === 'MISSING_RECEIPT' ? { costs: { some: { id: sourceId } } } : { id: sourceId })
    if (!works.length && !installments.length && !quotes.length) return null
    const item = buildPendingItems(works, installments, now, quotes).find(item => item.id === `${type}:${sourceId}`)
    return item ? { state: 'OPEN', item } : { state: 'RESOLVED', item: null }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}
