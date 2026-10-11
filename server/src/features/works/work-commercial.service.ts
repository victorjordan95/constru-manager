import { calculateWorkFinancialSummary } from './work-financial-summary'
import { createHash, randomBytes } from 'crypto'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../lib/prisma'
import { lockSaleForUpdate } from '../finance/finance-lock'
import { businessDay } from '../../lib/business-date'

const money = z.number().int().positive().max(2_000_000_000)
const shortText = z.string().trim().min(1).max(160)
const date = z.iso.date().transform(value => new Date(value + 'T00:00:00.000Z'))
const optionalId = z.string().min(1).max(100).nullable().optional()
const line = z.object({ description: shortText, amount: money, stageId: optionalId })
export const budgetInput = z.object({ lines: z.array(line).min(1).max(500), requestKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) })
export const costInput = line.extend({
  category: shortText,
  supplierName: z.string().trim().max(160).nullable().optional(),
  quantity: z.number().positive().max(1_000_000).nullable().optional(),
  unit: z.string().trim().max(40).nullable().optional(),
  unitAmount: money.nullable().optional(),
  incurredAt: date.nullable().optional(),
  dueDate: date.nullable().optional(),
  receiptFileId: optionalId,
  requestKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
})
export const paymentInput = z.object({ amount: money, paidAt: date.optional().default(() => businessDay()), requestKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) })
export const budgetRevisionInput = z.object({ note: z.string().trim().max(500).nullable().optional(), requestKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) })
export const financialClosureInput = z.object({ requestKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) })
export const linkSaleInput = z.object({ saleId: z.string().min(1).max(100) })
export const receiptLinkInput = z.object({ receiptFileId: z.string().min(1).max(100) }).strict()
export const changeInput = z.object({ title: shortText, scope: z.string().trim().min(1).max(5000), amount: money, additionalDays: z.number().int().min(0).max(365).default(0), dueDate: date, validUntil: date })
export const decisionInput = z.object({ decision: z.enum(['ACCEPTED', 'REJECTED']), name: z.string().trim().min(2).max(160), consent: z.literal(true) })
type Tx = Prisma.TransactionClient
export function commercialError(code: string, statusCode = 400): never { throw Object.assign(new Error(code), { code, statusCode }) }
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const total = (values: { amount: number }[]) => values.reduce((sum, v) => sum + v.amount, 0)
function bounded(value: number) { if (!Number.isSafeInteger(value) || value > 2_000_000_000) commercialError('AMOUNT_LIMIT'); return value }
async function owned(db: Tx, id: string, organizationId: string) {
  const work = await db.work.findFirst({ where: { id, organizationId }, include: { sale: true } })
  if (!work) commercialError('NOT_FOUND', 404)
  return work
}
async function locked(db: Tx, id: string, organizationId: string) {
  const work = await owned(db, id, organizationId)
  if (work.saleId) await lockSaleForUpdate(db, work.saleId, organizationId)
  await db.$queryRaw`SELECT id FROM "Work" WHERE id = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`
  return owned(db, id, organizationId)
}
// Financial records are frozen while the latest closure is not reopened.
async function lockedOpen(db: Tx, id: string, organizationId: string) {
  const work = await locked(db, id, organizationId)
  if (await db.workFinancialClosure.findFirst({ where: { workId: id, reopenedAt: null }, select: { id: true } })) commercialError('WORK_FINANCIALLY_CLOSED', 409)
  return work
}
async function references(db: Tx, workId: string, stageId?: string | null, receiptFileId?: string | null) {
  if (stageId && !await db.workStage.findFirst({ where: { id: stageId, workId } })) commercialError('INVALID_STAGE')
  if (receiptFileId && !await db.workFile.findFirst({ where: { id: receiptFileId, workId } })) commercialError('INVALID_RECEIPT')
}
async function audit(db: Tx, organizationId: string, actorUserId: string | null, action: string, entityId: string, metadata: Prisma.InputJsonObject = {}) {
  await db.auditEvent.create({ data: { organizationId, actorUserId, action, entityType: 'Work', entityId, metadata } })
}

async function financialState(db: Tx, workId: string, work: Awaited<ReturnType<typeof owned>>) {
  const [budgetLines, costs, budgetRevisions, financialClosures] = await Promise.all([
    db.workBudgetLine.findMany({ where: { workId }, orderBy: { createdAt: 'asc' } }),
    db.workCost.findMany({ where: { workId }, include: { payments: { orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }] } }, orderBy: { createdAt: 'desc' } }),
    db.workBudgetRevision.findMany({ where: { workId }, orderBy: { version: 'asc' } }),
    db.workFinancialClosure.findMany({ where: { workId }, orderBy: { createdAt: 'desc' } }),
  ])
  const detailedCosts = costs.map(cost => {
    const paidAmount = total(cost.payments)
    return { ...cost, paidAmount, remainingAmount: cost.status === 'CANCELLED' ? 0 : Math.max(0, cost.amount - paidAmount) }
  })
  const summary = calculateWorkFinancialSummary(budgetLines, detailedCosts, work.sale?.total ?? null)
  const blockers: Array<{ code: string; count: number; amount?: number }> = []
  if (work.status !== 'COMPLETED') blockers.push({ code: 'WORK_NOT_COMPLETED', count: 1 })
  const pending = detailedCosts.filter(cost => cost.status !== 'CANCELLED' && cost.remainingAmount > 0)
  if (pending.length) blockers.push({ code: 'PENDING_PAYMENT', count: pending.length, amount: pending.reduce((sum, cost) => sum + cost.remainingAmount, 0) })
  const missingReceipts = detailedCosts.filter(cost => cost.status !== 'CANCELLED' && !cost.receiptFileId)
  if (missingReceipts.length) blockers.push({ code: 'MISSING_RECEIPT', count: missingReceipts.length })
  return { budgetLines, costs: detailedCosts, budgetRevisions, financialClosures, summary, closingCheck: { ready: blockers.length === 0, blockers } }
}

export async function getCosts(workId: string, org: string) {
  return prisma.$transaction(async db => {
    const work = await owned(db, workId, org)
    return financialState(db, workId, work)
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

export async function linkCostReceipt(workId: string, costId: string, org: string, actor: string, receiptFileId: string) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const cost = await db.workCost.findFirst({ where: { id: costId, workId }, select: { id: true, status: true, receiptFileId: true } })
    if (!cost) commercialError('NOT_FOUND', 404)
    if (cost.status === 'CANCELLED') commercialError('COST_CANCELLED', 409)
    const file = await db.workFile.findFirst({ where: { id: receiptFileId, workId, organizationId: org, category: 'RECEIPT' }, select: { id: true } })
    if (!file) commercialError('INVALID_RECEIPT')
    if (cost.receiptFileId === receiptFileId) return { id: cost.id, receiptFileId }
    const result = await db.workCost.update({ where: { id: costId }, data: { receiptFileId }, select: { id: true, receiptFileId: true } })
    await audit(db, org, actor, 'WORK_COST_RECEIPT_LINKED', workId, { costId, receiptFileId })
    return result
  }, { maxWait: 10000, timeout: 15000 })
}

export async function createBudgetRevision(workId: string, org: string, actor: string, input: z.infer<typeof budgetRevisionInput>) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const existing = await db.workBudgetRevision.findUnique({ where: { workId_requestKey: { workId, requestKey: input.requestKey } } })
    if (existing) return existing
    const [lines, latest] = await Promise.all([
      db.workBudgetLine.findMany({ where: { workId }, orderBy: { createdAt: 'asc' } }),
      db.workBudgetRevision.findFirst({ where: { workId }, orderBy: { version: 'desc' } }),
    ])
    if (!lines.length) commercialError('BUDGET_REQUIRED', 409)
    const snapshot = lines.map(row => ({ id: row.id, description: row.description, amount: row.amount, stageId: row.stageId }))
    const revision = await db.workBudgetRevision.create({ data: { workId, version: (latest?.version ?? 0) + 1, note: input.note || null, total: total(lines), snapshot, requestKey: input.requestKey, createdByUserId: actor } })
    await audit(db, org, actor, 'WORK_BUDGET_REVISION_CREATED', workId, { revisionId: revision.id, version: revision.version, total: revision.total })
    return revision
  }, { maxWait: 10000, timeout: 15000 })
}

export async function getClosingCheck(workId: string, org: string) {
  return prisma.$transaction(async db => {
    const work = await owned(db, workId, org)
    return (await financialState(db, workId, work)).closingCheck
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

export async function listFinancialClosures(workId: string, org: string) {
  await owned(prisma, workId, org)
  return prisma.workFinancialClosure.findMany({ where: { workId }, orderBy: { createdAt: 'desc' } })
}

export async function createFinancialClosure(workId: string, org: string, actor: string, input: z.infer<typeof financialClosureInput>) {
  return prisma.$transaction(async db => {
    const work = await locked(db, workId, org)
    const existing = await db.workFinancialClosure.findUnique({ where: { workId_requestKey: { workId, requestKey: input.requestKey } } })
    if (existing) return existing
    if (await db.workFinancialClosure.findFirst({ where: { workId, reopenedAt: null }, select: { id: true } })) commercialError('WORK_FINANCIALLY_CLOSED', 409)
    const state = await financialState(db, workId, work)
    if (!state.closingCheck.ready) commercialError('FINANCIAL_CLOSING_BLOCKED', 409)
    const snapshot = {
      closedAt: new Date().toISOString(),
      baselineBudget: state.budgetRevisions[0]?.total ?? state.summary.budget,
      currentBudget: state.summary.budget,
      summary: state.summary,
      budgetRevision: state.budgetRevisions.at(-1)?.version ?? null,
      costs: state.costs.map(cost => ({ id: cost.id, description: cost.description, category: cost.category, supplierName: cost.supplierName, quantity: cost.quantity?.toString() ?? null, unit: cost.unit, unitAmount: cost.unitAmount, amount: cost.amount, stageId: cost.stageId, receiptFileId: cost.receiptFileId, incurredAt: cost.incurredAt?.toISOString() ?? null, dueDate: cost.dueDate?.toISOString() ?? null, paidAmount: cost.paidAmount, payments: cost.payments.map(payment => ({ id: payment.id, amount: payment.amount, paidAt: payment.paidAt.toISOString() })) })),
    }
    const closure = await db.workFinancialClosure.create({ data: { workId, snapshot: snapshot as Prisma.InputJsonValue, requestKey: input.requestKey, createdByUserId: actor } })
    await audit(db, org, actor, 'WORK_FINANCIAL_CLOSURE_CREATED', workId, { closureId: closure.id, paid: state.summary.paid, budget: state.summary.budget })
    return closure
  }, { maxWait: 10000, timeout: 15000 })
}

export async function reopenFinancialClosure(workId: string, org: string, actor: string) {
  return prisma.$transaction(async db => {
    await locked(db, workId, org)
    const open = await db.workFinancialClosure.findFirst({ where: { workId, reopenedAt: null } })
    if (!open) commercialError('WORK_NOT_CLOSED', 409)
    const closure = await db.workFinancialClosure.update({ where: { id: open.id }, data: { reopenedAt: new Date() } })
    await audit(db, org, actor, 'WORK_FINANCIAL_CLOSURE_REOPENED', workId, { closureId: closure.id })
    return closure
  }, { maxWait: 10000, timeout: 15000 })
}

export async function linkWorkSale(workId: string, org: string, actor: string, input: z.infer<typeof linkSaleInput>) {
  return prisma.$transaction(async db => {
    const work = await lockedOpen(db, workId, org)
    if (work.saleId === input.saleId) return work
    if (work.saleId) commercialError('WORK_ALREADY_LINKED', 409)
    const workCount = { select: { stages: true, notes: true, files: true, diaryEntries: true, budgetLines: true, costs: true, changeOrders: true } } as const
    const sale = await db.sale.findFirst({ where: { id: input.saleId, quote: { organizationId: org } }, include: { quote: true, work: { include: { _count: workCount } } } })
    if (!sale) commercialError('NOT_FOUND', 404)
    await lockSaleForUpdate(db, sale.id, org)
    const currentSale = await db.sale.findUniqueOrThrow({ where: { id: sale.id }, include: { quote: true, work: { include: { _count: workCount } } } })
    if (currentSale.work) {
      const hasHistory = currentSale.work.status !== 'PLANNING' || Object.values(currentSale.work._count).some(count => count > 0)
      if (hasHistory) commercialError('SALE_ALREADY_LINKED', 409)
      await db.work.delete({ where: { id: currentSale.work.id } })
    }
    if (!['ACCEPTED', 'CLIENT_ACCEPTED'].includes(currentSale.quote.status)) commercialError('SALE_NOT_ACCEPTED', 409)
    const linked = await db.work.update({ where: { id: work.id }, data: { saleId: sale.id, clientId: currentSale.quote.clientId } })
    await audit(db, org, actor, 'WORK_SALE_LINKED', work.id, { saleId: sale.id, quoteId: currentSale.quoteId })
    return linked
  }, { maxWait: 10000, timeout: 15000 })
}

export async function listLinkableSales(org: string) {
  const sales = await prisma.sale.findMany({
    where: { quote: { organizationId: org, status: { in: ['ACCEPTED', 'CLIENT_ACCEPTED'] } } },
    include: { quote: { include: { client: { select: { name: true } } } }, work: { include: { _count: { select: { stages: true, notes: true, files: true, diaryEntries: true, budgetLines: true, costs: true, changeOrders: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  return sales.filter(sale => !sale.work || (sale.work.status === 'PLANNING' && !Object.values(sale.work._count).some(count => count > 0))).map(sale => ({ id: sale.id, total: sale.total, quoteNumber: sale.quote.quoteNumber, quoteName: sale.quote.name, clientName: sale.quote.client.name }))
}

export async function addBudget(workId: string, org: string, actor: string, input: z.infer<typeof budgetInput>) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const keys = input.lines.map((_, i) => `${input.requestKey}:${i}`)
    const existing = await db.workBudgetLine.findMany({ where: { workId, requestKey: { startsWith: input.requestKey + ':' } } })
    if (existing.length) {
      if (existing.length !== input.lines.length || input.lines.some((item, i) => !existing.some(row => row.requestKey === keys[i] && row.description === item.description && row.amount === item.amount && row.stageId === (item.stageId ?? null)))) commercialError('REQUEST_CONFLICT', 409)
      return existing
    }
    const current = await db.workBudgetLine.aggregate({ where: { workId }, _sum: { amount: true } })
    bounded((current._sum.amount ?? 0) + total(input.lines))
    // Validate all references before writing any row; transaction also protects retries.
    for (const item of input.lines) await references(db, workId, item.stageId)
    const result = []
    for (const [i, item] of input.lines.entries()) result.push(await db.workBudgetLine.create({ data: { ...item, workId, requestKey: keys[i] } }))
    await audit(db, org, actor, 'WORK_BUDGET_CREATED', workId, { count: result.length })
    return result
  }, { maxWait: 10000, timeout: 15000 })
}
export async function removeBudget(workId: string, id: string, org: string, actor: string) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const result = await db.workBudgetLine.deleteMany({ where: { id, workId } })
    if (!result.count) commercialError('NOT_FOUND', 404)
    await audit(db, org, actor, 'WORK_BUDGET_DELETED', workId, { lineId: id })
    return { deleted: true }
  }, { maxWait: 10000, timeout: 15000 })
}
export async function addCost(workId: string, org: string, actor: string, input: z.infer<typeof costInput>) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const existing = await db.workCost.findUnique({ where: { workId_requestKey: { workId, requestKey: input.requestKey } } })
    if (existing) {
      if (existing.description !== input.description || existing.amount !== input.amount || existing.category !== input.category || existing.stageId !== (input.stageId ?? null) || existing.receiptFileId !== (input.receiptFileId ?? null) || existing.supplierName !== (input.supplierName || null) || (existing.quantity?.toString() ?? null) !== (input.quantity == null ? null : String(input.quantity)) || existing.unit !== (input.unit || null) || existing.unitAmount !== (input.unitAmount ?? null) || (existing.incurredAt?.getTime() ?? null) !== (input.incurredAt?.getTime() ?? null) || (existing.dueDate?.getTime() ?? null) !== (input.dueDate?.getTime() ?? null)) commercialError('REQUEST_CONFLICT', 409)
      return existing
    }
    await references(db, workId, input.stageId, input.receiptFileId)
    const current = await db.workCost.aggregate({ where: { workId, status: { not: 'CANCELLED' } }, _sum: { amount: true } })
    bounded((current._sum.amount ?? 0) + input.amount)
    const cost = await db.workCost.create({ data: { ...input, workId } })
    await audit(db, org, actor, 'WORK_COST_CREATED', workId, { costId: cost.id, amount: cost.amount })
    return cost
  }, { maxWait: 10000, timeout: 15000 })
}

async function createCostPayment(db: Tx, workId: string, costId: string, org: string, actor: string, input: z.infer<typeof paymentInput>) {
  const cost = await db.workCost.findFirst({ where: { id: costId, workId }, include: { payments: true } })
  if (!cost) commercialError('NOT_FOUND', 404)
  if (cost.status === 'CANCELLED') commercialError('COST_CANCELLED', 409)
  const existing = cost.payments.find(payment => payment.requestKey === input.requestKey)
  if (existing) {
    if (existing.amount !== input.amount || existing.paidAt.getTime() !== input.paidAt.getTime()) commercialError('REQUEST_CONFLICT', 409)
    return existing
  }
  const paid = total(cost.payments)
  if (paid + input.amount > cost.amount) commercialError('PAYMENT_EXCEEDS_BALANCE', 409)
  const payment = await db.workCostPayment.create({ data: { workCostId: cost.id, amount: input.amount, paidAt: input.paidAt, requestKey: input.requestKey } })
  await db.cashTransaction.create({ data: { organizationId: org, type: 'EXPENSE', amount: input.amount, date: input.paidAt, origin: 'WORK_COST', description: cost.description, category: cost.category, workCostId: cost.id, workCostPaymentId: payment.id } })
  const fullyPaid = paid + input.amount === cost.amount
  await db.workCost.update({ where: { id: cost.id }, data: { status: fullyPaid ? 'PAID' : 'COMMITTED', paidAt: fullyPaid ? input.paidAt : null } })
  await audit(db, org, actor, 'WORK_COST_PAYMENT_CREATED', workId, { costId: cost.id, paymentId: payment.id, amount: payment.amount })
  return payment
}

export async function addCostPayment(workId: string, costId: string, org: string, actor: string, input: z.infer<typeof paymentInput>) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    return createCostPayment(db, workId, costId, org, actor, input)
  }, { maxWait: 10000, timeout: 15000 })
}

export async function removeCostPayment(workId: string, costId: string, paymentId: string, org: string, actor: string) {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const cost = await db.workCost.findFirst({ where: { id: costId, workId }, include: { payments: true } })
    if (!cost) commercialError('NOT_FOUND', 404)
    const payment = cost.payments.find(row => row.id === paymentId)
    if (!payment) commercialError('NOT_FOUND', 404)
    await db.workCostPayment.delete({ where: { id: payment.id } })
    const remainingPaid = total(cost.payments.filter(row => row.id !== payment.id))
    await db.workCost.update({ where: { id: cost.id }, data: { status: remainingPaid === cost.amount ? 'PAID' : 'COMMITTED', paidAt: remainingPaid === cost.amount ? cost.payments.filter(row => row.id !== payment.id).sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime())[0]?.paidAt : null } })
    await audit(db, org, actor, 'WORK_COST_PAYMENT_REMOVED', workId, { costId, paymentId, amount: payment.amount })
    return { deleted: true }
  }, { maxWait: 10000, timeout: 15000 })
}

export async function changeCost(workId: string, id: string, org: string, actor: string, action: 'pay' | 'cancel') {
  return prisma.$transaction(async db => {
    await lockedOpen(db, workId, org)
    const cost = await db.workCost.findFirst({ where: { id, workId } })
    if (!cost) commercialError('NOT_FOUND', 404)
    const status = action === 'pay' ? 'PAID' : 'CANCELLED'
    if (cost.status === status) return cost
    if (cost.status === 'CANCELLED') commercialError('COST_CANCELLED', 409)
    const today = businessDay()
    const payments = await db.workCostPayment.findMany({ where: { workCostId: id } })
    if (action === 'pay') {
      const remaining = cost.amount - total(payments)
      if (remaining > 0) await createCostPayment(db, workId, id, org, actor, { amount: remaining, paidAt: today, requestKey: 'legacy-full-payment' })
    } else if (payments.length) {
      // Money already left the cash book: each payment must be reversed explicitly first.
      commercialError('COST_HAS_PAYMENTS', 409)
    }
    const result = await db.workCost.update({ where: { id }, data: { status, paidAt: action === 'pay' ? today : null } })
    await audit(db, org, actor, action === 'pay' ? 'WORK_COST_PAID' : 'WORK_COST_CANCELLED', workId, { costId: id, amount: cost.amount, previousStatus: cost.status })
    return result
  }, { maxWait: 10000, timeout: 15000 })
}

const privateOrder = { id: true, workId: true, title: true, scope: true, amount: true, additionalDays: true, dueDate: true, validUntil: true, status: true, decidedBy: true, decidedAt: true, createdAt: true } satisfies Prisma.WorkChangeOrderSelect
export async function listChangeOrders(workId: string, org: string) {
  await owned(prisma, workId, org)
  return prisma.workChangeOrder.findMany({ where: { workId }, select: privateOrder, orderBy: { createdAt: 'desc' } })
}
export async function addChangeOrder(workId: string, org: string, actor: string, input: z.infer<typeof changeInput>) {
  return prisma.$transaction(async db => {
    const work = await lockedOpen(db, workId, org)
    if (!work.sale) commercialError('SALE_REQUIRED', 409)
    if (input.validUntil < businessDay()) commercialError('EXPIRED')
    if (input.additionalDays > 0 && !work.plannedEndAt) commercialError('PLANNED_END_REQUIRED')
    bounded(work.sale.total + input.amount)
    const order = await db.workChangeOrder.create({ data: { ...input, workId }, select: privateOrder })
    await audit(db, org, actor, 'WORK_CHANGE_ORDER_CREATED', workId, { changeOrderId: order.id })
    return order
  }, { maxWait: 10000, timeout: 15000 })
}
export async function shareChangeOrder(workId: string, id: string, org: string, actor: string) {
  return prisma.$transaction(async db => {
    const work = await lockedOpen(db, workId, org)
    if (!work.sale) commercialError('SALE_REQUIRED', 409)
    const order = await db.workChangeOrder.findFirst({ where: { id, workId } })
    if (!order) commercialError('NOT_FOUND', 404)
    if (!['DRAFT', 'SHARED'].includes(order.status)) commercialError('DECISION_FINAL', 409)
    if (order.validUntil < businessDay()) commercialError('EXPIRED', 410)
    if (order.additionalDays > 0 && !work.plannedEndAt) commercialError('PLANNED_END_REQUIRED')
    const organization = await db.organization.findUniqueOrThrow({ where: { id: org }, select: { name: true } })
    const token = randomBytes(32).toString('base64url')
    const snapshot = order.snapshot ?? { companyName: organization.name, workName: work.name, title: order.title, scope: order.scope, amount: order.amount, additionalDays: order.additionalDays, dueDate: order.dueDate.toISOString(), validUntil: order.validUntil.toISOString() }
    await db.workChangeOrder.update({ where: { id }, data: { status: 'SHARED', tokenHash: hash(token), snapshot: snapshot as Prisma.InputJsonValue } })
    await audit(db, org, actor, 'WORK_CHANGE_ORDER_SHARED', workId, { changeOrderId: id })
    return { token }
  }, { maxWait: 10000, timeout: 15000 })
}
export async function cancelChangeOrder(workId: string, id: string, org: string, actor: string) {
  return prisma.$transaction(async db => {
    await locked(db, workId, org)
    const order = await db.workChangeOrder.findFirst({ where: { id, workId } })
    if (!order) commercialError('NOT_FOUND', 404)
    if (order.status === 'ACCEPTED' || order.status === 'REJECTED') commercialError('DECISION_FINAL', 409)
    const result = await db.workChangeOrder.update({ where: { id }, data: { status: 'CANCELLED', tokenHash: null }, select: privateOrder })
    await audit(db, org, actor, 'WORK_CHANGE_ORDER_CANCELLED', workId, { changeOrderId: id })
    return result
  }, { maxWait: 10000, timeout: 15000 })
}
async function publicOrder(db: Tx, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) commercialError('NOT_FOUND', 404)
  const order = await db.workChangeOrder.findUnique({ where: { tokenHash: hash(token) }, include: { work: { include: { organization: { select: { isActive: true } } } } } })
  if (!order || !order.work.organization.isActive || !order.snapshot || order.status === 'DRAFT' || order.status === 'CANCELLED') commercialError('NOT_FOUND', 404)
  if (order.status === 'SHARED' && order.validUntil < businessDay()) commercialError('EXPIRED', 410)
  return order
}
export async function getPublicChangeOrder(token: string) {
  const order = await publicOrder(prisma, token)
  return { snapshot: order.snapshot, status: order.status, decidedBy: order.decidedBy, decidedAt: order.decidedAt }
}
export async function decideChangeOrder(token: string, input: z.infer<typeof decisionInput>) {
  return prisma.$transaction(async db => {
    const initial = await publicOrder(db, token)
    const work = input.decision === 'ACCEPTED'
      ? await lockedOpen(db, initial.workId, initial.work.organizationId)
      : await locked(db, initial.workId, initial.work.organizationId)
    // Re-read under the common sale/work lock: sharing can revoke the token while a decision waits.
    const order = await publicOrder(db, token)
    if (order.status === input.decision) return { status: order.status, decidedBy: order.decidedBy, decidedAt: order.decidedAt }
    if (order.status !== 'SHARED') commercialError('DECISION_FINAL', 409)
    if (input.decision === 'ACCEPTED') {
      if (!work.sale || !work.saleId) commercialError('SALE_REQUIRED', 409)
      if (work.status === 'CANCELLED') commercialError('WORK_CANCELLED', 409)
      if (order.additionalDays > 0 && !work.plannedEndAt) commercialError('PLANNED_END_REQUIRED', 409)
      const count = await db.installment.count({ where: { saleId: work.saleId } })
      await db.sale.update({ where: { id: work.saleId }, data: { total: bounded(work.sale.total + order.amount), paymentType: 'INSTALLMENTS', ...(count === 0 ? { downPayment: work.sale.total } : {}) } })
      await db.installment.create({ data: { saleId: work.saleId, dueDate: order.dueDate, amount: order.amount } })
      if (order.additionalDays && work.plannedEndAt) await db.work.update({ where: { id: work.id }, data: { plannedEndAt: new Date(work.plannedEndAt.getTime() + order.additionalDays * 86400000) } })
    }
    const result = await db.workChangeOrder.update({ where: { id: order.id }, data: { status: input.decision, decidedBy: input.name, decidedAt: new Date() } })
    await audit(db, work.organizationId, null, `WORK_CHANGE_ORDER_${input.decision}`, work.id, { changeOrderId: order.id, name: input.name, consent: true, amount: order.amount })
    return { status: result.status, decidedBy: result.decidedBy, decidedAt: result.decidedAt }
  }, { maxWait: 10000, timeout: 15000 })
}
