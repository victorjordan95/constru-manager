import { createHash, randomBytes } from 'crypto'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import { pixConfigFrom } from '../../lib/pix'
import { createWorkFileToken } from './work-file-links'
import { buildPixItems, buildSaleReceivables, loadSaleForReceivables, receivableLabel } from '../finance/finance.service'

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const iso = (date: Date | null) => date?.toISOString() ?? null
const fileUrl = (file: { id: string; linkVersion: number }) => `/public/work-files/${createWorkFileToken(file.id, file.linkVersion)}`

async function findWork(workId: string, organizationId: string) {
  return prisma.work.findFirst({ where: { id: workId, organizationId }, select: { id: true } })
}

export async function getPortalStatus(workId: string, organizationId: string) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  const link = await prisma.workPortalLink.findFirst({ where: { workId, revokedAt: null }, orderBy: { createdAt: 'desc' } })
  if (!link) return { status: { active: false as const } }
  return { status: { active: true as const, showFinancial: link.showFinancial, createdAt: link.createdAt.toISOString(), lastViewedAt: iso(link.lastViewedAt) } }
}

export async function createPortalLink(workId: string, organizationId: string, actorUserId: string) {
  return prisma.$transaction(async (tx) => {
    // Serializa geração concorrente na mesma obra.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Work" WHERE "id" = ${workId} AND "organizationId" = ${organizationId} FOR UPDATE`
    if (locked.length === 0) return { error: 'NOT_FOUND' as const }
    const previous = await tx.workPortalLink.findFirst({ where: { workId, revokedAt: null }, orderBy: { createdAt: 'desc' }, select: { showFinancial: true } })
    await tx.workPortalLink.updateMany({ where: { workId, revokedAt: null }, data: { revokedAt: new Date() } })
    const token = randomBytes(32).toString('base64url')
    const link = await tx.workPortalLink.create({ data: { workId, tokenHash: hash(token), createdByUserId: actorUserId, showFinancial: previous?.showFinancial ?? true } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: previous ? 'WORK_PORTAL_REGENERATED' : 'WORK_PORTAL_CREATED', entityType: 'Work', entityId: workId, metadata: { linkId: link.id } })
    return { token }
  }, { maxWait: 10000, timeout: 15000 })
}

export async function updatePortalLink(workId: string, organizationId: string, actorUserId: string, showFinancial: boolean) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  return prisma.$transaction(async (tx) => {
    const link = await tx.workPortalLink.findFirst({ where: { workId, revokedAt: null } })
    if (!link) return { error: 'NOT_FOUND' as const }
    await tx.workPortalLink.update({ where: { id: link.id }, data: { showFinancial } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_UPDATED', entityType: 'Work', entityId: workId, metadata: { showFinancial } })
    return { ok: true as const }
  })
}

export async function revokePortalLink(workId: string, organizationId: string, actorUserId: string) {
  if (!(await findWork(workId, organizationId))) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.workPortalLink.updateMany({ where: { workId, revokedAt: null }, data: { revokedAt: new Date() } })
    if (count > 0) await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_REVOKED', entityType: 'Work', entityId: workId })
  })
  return { ok: true as const }
}

export async function setDiaryVisibility(workId: string, entryId: string, organizationId: string, actorUserId: string, clientVisible: boolean) {
  const entry = await prisma.workDiaryEntry.findFirst({ where: { id: entryId, workId, organizationId }, select: { id: true } })
  if (!entry) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workDiaryEntry.update({ where: { id: entryId }, data: { clientVisible } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_DIARY_VISIBILITY', entityType: 'WorkDiaryEntry', entityId: entryId, metadata: { workId, clientVisible } })
  })
  return { result: { id: entryId, clientVisible } }
}

export async function setFileVisibility(workId: string, fileId: string, organizationId: string, actorUserId: string, clientVisible: boolean) {
  const file = await prisma.workFile.findFirst({ where: { id: fileId, workId, organizationId }, select: { id: true } })
  if (!file) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workFile.update({ where: { id: fileId }, data: { clientVisible } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_PORTAL_FILE_VISIBILITY', entityType: 'WorkFile', entityId: fileId, metadata: { workId, clientVisible } })
  })
  return { result: { id: fileId, clientVisible } }
}

/**
 * Invalida todos os links públicos já emitidos para o arquivo. O incremento é
 * atômico no banco, então revogações concorrentes nunca reaproveitam a versão.
 */
export async function revokeWorkFileLink(workId: string, fileId: string, organizationId: string, actorUserId: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.workFile.updateMany({
      where: { id: fileId, workId, organizationId },
      data: { linkVersion: { increment: 1 } },
    })
    if (count === 0) return { error: 'NOT_FOUND' as const }
    const file = await tx.workFile.findUniqueOrThrow({ where: { id: fileId }, select: { id: true, linkVersion: true } })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_FILE_LINK_REVOKED',
      entityType: 'WorkFile',
      entityId: fileId,
      metadata: { workId, linkVersion: file.linkVersion },
    })
    return { result: { id: file.id, shareToken: createWorkFileToken(file.id, file.linkVersion) } }
  })
}

export async function getPublicWorkPortal(token: string) {
  const link = await prisma.workPortalLink.findUnique({
    where: { tokenHash: hash(token) },
    select: { id: true, revokedAt: true, showFinancial: true, work: { select: {
      id: true, organizationId: true, saleId: true, name: true, address: true, status: true, plannedStartAt: true, plannedEndAt: true,
      organization: { select: { name: true, logoUrl: true, phone: true, email: true, isActive: true, pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true } },
      stages: { where: { status: { not: 'CANCELLED' } }, orderBy: { order: 'asc' }, select: { name: true, status: true, dueDate: true, completedAt: true } },
      diaryEntries: { where: { clientVisible: true }, orderBy: [{ happenedAt: 'desc' }, { createdAt: 'desc' }], take: 50, select: { id: true, happenedAt: true, body: true, files: { orderBy: { createdAt: 'asc' }, select: { id: true, linkVersion: true, originalName: true } } } },
      files: { where: { clientVisible: true, diaryEntryId: null }, orderBy: { createdAt: 'desc' }, select: { id: true, linkVersion: true, originalName: true, category: true, createdAt: true } },
      changeOrders: { where: { status: { in: ['SHARED', 'ACCEPTED', 'REJECTED'] } }, orderBy: { createdAt: 'asc' }, select: { title: true, amount: true, additionalDays: true, status: true, decidedAt: true } },
    } } },
  })
  if (!link || link.revokedAt || link.work.status === 'CANCELLED' || !link.work.organization.isActive) return { error: 'NOT_FOUND' as const }
  await prisma.workPortalLink.update({ where: { id: link.id }, data: { lastViewedAt: new Date() } })
  const { work } = link
  const completedStages = work.stages.filter((stage) => stage.status === 'COMPLETED').length
  let payments = null
  if (link.showFinancial && work.saleId) {
    const sale = await loadSaleForReceivables({ id: work.saleId, quote: { organizationId: work.organizationId } })
    if (sale) {
      const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data)
      const pixItems = buildPixItems(rows, sale.installments.length, pixConfigFrom(work.organization))
      let installmentIndex = 0
      payments = rows.map((row) => {
        if (row.kind === 'INSTALLMENT') installmentIndex += 1
        const label = receivableLabel(row, installmentIndex, sale.installments.length)
        const pix = pixItems.find((item) => item.id === row.id && item.kind === row.kind)
        return { kind: row.kind, label, dueDate: row.dueDate, amount: row.amount, remainingAmount: row.remainingAmount, status: row.status, pix: pix ? { payload: pix.payload } : null }
      })
    }
  }
  return { portal: {
    organization: { name: work.organization.name, logoUrl: work.organization.logoUrl, phone: work.organization.phone, email: work.organization.email },
    work: { name: work.name, address: work.address, status: work.status, plannedStartAt: iso(work.plannedStartAt), plannedEndAt: iso(work.plannedEndAt) },
    progress: { completedStages, totalStages: work.stages.length, percent: work.stages.length === 0 ? 0 : Math.round((completedStages / work.stages.length) * 100) },
    stages: work.stages.map((stage) => ({ name: stage.name, status: stage.status, dueDate: iso(stage.dueDate), completedAt: iso(stage.completedAt) })),
    diary: work.diaryEntries.map((entry) => ({ id: entry.id, happenedAt: entry.happenedAt.toISOString(), body: entry.body, photos: entry.files.map((file) => ({ url: fileUrl(file), name: file.originalName })) })),
    documents: work.files.map((file) => ({ url: fileUrl(file), name: file.originalName, category: file.category, createdAt: file.createdAt.toISOString() })),
    changeOrders: work.changeOrders.map((order) => ({ title: order.title, amount: order.amount, additionalDays: order.additionalDays, status: order.status, decidedAt: iso(order.decidedAt) })),
    payments,
  } }
}
