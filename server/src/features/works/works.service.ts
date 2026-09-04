import { Prisma, WorkStageStatus, WorkStatus } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import {
  calculateProgress,
  getNextStage,
  isStageOverdue,
  isWorkOverdue,
  type WorkStageStatus as WorkStageStatusLike,
  type WorkStatus as WorkStatusLike,
} from './works.utils'
import type {
  CreateStageInput,
  TemplateInput,
  UpdateStageInput,
  UpdateWorkInput,
  WorkQuery,
} from './works.types'

type WorkError =
  | 'NOT_FOUND'
  | 'INVALID_DATES'
  | 'INVALID_RESPONSIBLE'
  | 'INVALID_STAGE_ORDER'
  | 'STAGE_STARTED'
  | 'INVALID_TEMPLATE'

type ListStageSource = {
  id?: string
  name?: string
  order: number
  status: WorkStageStatusLike
  dueDate: Date | null
  responsibleUser?: { id: string; email: string } | null
}

export type WorkListSource = {
  id: string
  name: string
  address: string | null
  status: WorkStatusLike
  plannedStartAt: Date | null
  plannedEndAt: Date | null
  responsibleUser: { id: string; email: string } | null
  sale: {
    id: string
    total: number
    paidAmount: number
    quote: { quoteNumber: number; client: { id: string; name: string } }
  }
  stages: ListStageSource[]
}

const workListInclude = {
  responsibleUser: { select: { id: true, email: true } },
  sale: {
    select: {
      id: true,
      total: true,
      paidAmount: true,
      quote: {
        select: {
          quoteNumber: true,
          client: { select: { id: true, name: true } },
        },
      },
    },
  },
  stages: {
    orderBy: { order: 'asc' as const },
    select: {
      id: true,
      name: true,
      order: true,
      status: true,
      dueDate: true,
      responsibleUser: { select: { id: true, email: true } },
    },
  },
} satisfies Prisma.WorkInclude

const workDetailInclude = {
  ...workListInclude,
  stages: {
    orderBy: { order: 'asc' as const },
    include: { responsibleUser: { select: { id: true, email: true } } },
  },
  notes: {
    orderBy: { createdAt: 'desc' as const },
    include: { authorUser: { select: { id: true, email: true } } },
  },
} satisfies Prisma.WorkInclude

const templateInclude = {
  stages: { orderBy: { order: 'asc' as const } },
} satisfies Prisma.WorkTemplateInclude

function toIso(value: Date | null): string | null {
  return value?.toISOString() ?? null
}

export function toWorkListResponse(work: WorkListSource, now = new Date()) {
  const nextStage = getNextStage(work.stages)
  return {
    id: work.id,
    name: work.name,
    address: work.address,
    status: work.status,
    plannedStartAt: toIso(work.plannedStartAt),
    plannedEndAt: toIso(work.plannedEndAt),
    responsibleUser: work.responsibleUser,
    clientId: work.sale.quote.client.id,
    clientName: work.sale.quote.client.name,
    quoteNumber: work.sale.quote.quoteNumber,
    saleId: work.sale.id,
    total: work.sale.total,
    paidAmount: work.sale.paidAmount,
    progress: calculateProgress(work.stages),
    overdue: isWorkOverdue(work, now),
    nextStage: nextStage
      ? {
          id: nextStage.id ?? null,
          name: nextStage.name ?? '',
          order: nextStage.order,
          status: nextStage.status,
          dueDate: toIso(nextStage.dueDate),
          overdue: isStageOverdue(nextStage, now),
        }
      : null,
  }
}

function stageResponse(stage: {
  id: string
  name: string
  order: number
  status: WorkStageStatus
  dueDate: Date | null
  completedAt: Date | null
  responsibleUser: { id: string; email: string } | null
}, now: Date) {
  return {
    id: stage.id,
    name: stage.name,
    order: stage.order,
    status: stage.status,
    dueDate: toIso(stage.dueDate),
    completedAt: toIso(stage.completedAt),
    responsibleUser: stage.responsibleUser,
    overdue: isStageOverdue(stage, now),
  }
}

async function getHistory(organizationId: string, entityIds: string[]) {
  if (entityIds.length === 0) return []
  const events = await prisma.auditEvent.findMany({
    where: {
      organizationId,
      entityType: { in: ['Work', 'WorkStage', 'WorkNote'] },
      entityId: { in: entityIds },
    },
    include: { actorUser: { select: { id: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    metadata: event.metadata,
    actorUser: event.actorUser,
    createdAt: event.createdAt.toISOString(),
  }))
}

export async function listWorks(organizationId: string, filters: WorkQuery = {}) {
  const where: Prisma.WorkWhereInput = {
    organizationId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search
      ? {
          OR: [
            { name: { contains: filters.search, mode: 'insensitive' } },
            { sale: { quote: { client: { name: { contains: filters.search, mode: 'insensitive' } } } } },
          ],
        }
      : {}),
  }
  const works = await prisma.work.findMany({
    where,
    include: workListInclude,
    orderBy: [{ status: 'asc' }, { plannedEndAt: 'asc' }, { createdAt: 'desc' }],
  })
  return works.map((work) => toWorkListResponse(work, new Date()))
}

export async function listWorkUsers(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, email: true },
    orderBy: { email: 'asc' },
  })
}

export async function getWork(id: string, organizationId: string) {
  const work = await prisma.work.findFirst({ where: { id, organizationId }, include: workDetailInclude })
  if (!work) return { error: 'NOT_FOUND' as const }

  const now = new Date()
  return {
    work: {
      ...toWorkListResponse(work, now),
      stages: work.stages.map((stage) => stageResponse(stage, now)),
      notes: work.notes.map((note) => ({
        id: note.id,
        body: note.body,
        authorUser: note.authorUser,
        createdAt: note.createdAt.toISOString(),
      })),
      history: await getHistory(organizationId, [id, ...work.stages.map((stage) => stage.id), ...work.notes.map((note) => note.id)]),
    },
  }
}

async function userBelongsToOrganization(
  organizationId: string,
  userId: string | null | undefined,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<boolean> {
  if (!userId) return true
  const user = await tx.user.findFirst({ where: { id: userId, organizationId, isActive: true }, select: { id: true } })
  return Boolean(user)
}

function hasInvalidDateRange(start: Date | null, end: Date | null): boolean {
  return Boolean(start && end && end < start)
}

async function findWorkForOrganization(id: string, organizationId: string) {
  return prisma.work.findFirst({ where: { id, organizationId }, select: { id: true, plannedStartAt: true, plannedEndAt: true } })
}

export async function updateWork(id: string, organizationId: string, actorUserId: string, input: UpdateWorkInput) {
  const existing = await findWorkForOrganization(id, organizationId)
  if (!existing) return { error: 'NOT_FOUND' as const }
  if (hasInvalidDateRange(input.plannedStartAt, input.plannedEndAt)) return { error: 'INVALID_DATES' as const }
  if (!(await userBelongsToOrganization(organizationId, input.responsibleUserId))) return { error: 'INVALID_RESPONSIBLE' as const }

  await prisma.$transaction(async (tx) => {
    await tx.work.update({
      where: { id },
      data: {
        name: input.name,
        address: input.address,
        responsibleUserId: input.responsibleUserId,
        plannedStartAt: input.plannedStartAt,
        plannedEndAt: input.plannedEndAt,
        status: input.status,
      },
    })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_UPDATED',
      entityType: 'Work',
      entityId: id,
      metadata: { status: input.status },
    })
  })
  return getWork(id, organizationId)
}

export async function createStage(id: string, organizationId: string, actorUserId: string, input: CreateStageInput) {
  const work = await findWorkForOrganization(id, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  if (!(await userBelongsToOrganization(organizationId, input.responsibleUserId))) return { error: 'INVALID_RESPONSIBLE' as const }

  const stage = await prisma.$transaction(async (tx) => {
    const last = await tx.workStage.findFirst({ where: { workId: id }, orderBy: { order: 'desc' }, select: { order: true } })
    const created = await tx.workStage.create({
      data: {
        workId: id,
        name: input.name,
        responsibleUserId: input.responsibleUserId ?? null,
        dueDate: input.dueDate ?? null,
        order: (last?.order ?? -1) + 1,
      },
    })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_STAGE_CREATED',
      entityType: 'WorkStage',
      entityId: created.id,
      metadata: { workId: id, name: input.name },
    })
    return created
  })
  return { stage }
}

export async function updateStage(workId: string, stageId: string, organizationId: string, actorUserId: string, input: UpdateStageInput) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  if (!(await userBelongsToOrganization(organizationId, input.responsibleUserId))) return { error: 'INVALID_RESPONSIBLE' as const }

  const existing = await prisma.workStage.findFirst({ where: { id: stageId, workId }, select: { id: true } })
  if (!existing) return { error: 'NOT_FOUND' as const }
  const completedAt = input.status === 'COMPLETED' ? new Date() : null
  const stage = await prisma.$transaction(async (tx) => {
    const updated = await tx.workStage.update({
      where: { id: stageId },
      data: {
        name: input.name,
        responsibleUserId: input.responsibleUserId,
        dueDate: input.dueDate,
        status: input.status,
        completedAt,
      },
    })
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: input.status === 'COMPLETED' ? 'WORK_STAGE_COMPLETED' : 'WORK_STAGE_UPDATED',
      entityType: 'WorkStage',
      entityId: stageId,
      metadata: { workId, status: input.status },
    })
    return updated
  })
  return { stage }
}

export async function reorderStages(workId: string, organizationId: string, actorUserId: string, stageIds: string[]) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const stages = await prisma.workStage.findMany({ where: { workId }, select: { id: true } })
  const currentIds = new Set(stages.map((stage) => stage.id))
  if (stageIds.length !== stages.length || new Set(stageIds).size !== stageIds.length || stageIds.some((id) => !currentIds.has(id))) {
    return { error: 'INVALID_STAGE_ORDER' as const }
  }

  await prisma.$transaction(async (tx) => {
    for (let index = 0; index < stageIds.length; index += 1) {
      await tx.workStage.update({ where: { id: stageIds[index] }, data: { order: -(index + 1) } })
    }
    for (let index = 0; index < stageIds.length; index += 1) {
      await tx.workStage.update({ where: { id: stageIds[index] }, data: { order: index } })
    }
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_STAGES_REORDERED',
      entityType: 'Work',
      entityId: workId,
      metadata: { stageIds },
    })
  })
  return { ok: true as const }
}

export async function deleteStage(workId: string, stageId: string, organizationId: string, actorUserId: string) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const stage = await prisma.workStage.findFirst({ where: { id: stageId, workId }, select: { id: true, status: true } })
  if (!stage) return { error: 'NOT_FOUND' as const }
  if (stage.status !== WorkStageStatus.PENDING) return { error: 'STAGE_STARTED' as const }

  await prisma.$transaction(async (tx) => {
    await tx.workStage.delete({ where: { id: stageId } })
    const remaining = await tx.workStage.findMany({ where: { workId }, orderBy: { order: 'asc' }, select: { id: true } })
    for (let index = 0; index < remaining.length; index += 1) {
      await tx.workStage.update({ where: { id: remaining[index].id }, data: { order: index } })
    }
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'WORK_STAGE_DELETED',
      entityType: 'WorkStage',
      entityId: stageId,
      metadata: { workId },
    })
  })
  return { ok: true as const }
}

function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

export async function listTemplates(organizationId: string) {
  return prisma.workTemplate.findMany({ where: { organizationId, isActive: true }, include: templateInclude, orderBy: { name: 'asc' } })
}

export async function createTemplate(organizationId: string, actorUserId: string, input: TemplateInput) {
  const template = await prisma.$transaction(async (tx) => {
    const created = await tx.workTemplate.create({
      data: {
        organizationId,
        name: input.name,
        stages: { create: input.stages.map((stage, index) => ({ name: stage.name, defaultDays: stage.defaultDays ?? null, order: index })) },
      },
      include: templateInclude,
    })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_TEMPLATE_CREATED', entityType: 'WorkTemplate', entityId: created.id, metadata: { name: input.name } })
    return created
  })
  return { template }
}

export async function updateTemplate(id: string, organizationId: string, actorUserId: string, input: TemplateInput) {
  const existing = await prisma.workTemplate.findFirst({ where: { id, organizationId, isActive: true }, select: { id: true } })
  if (!existing) return { error: 'NOT_FOUND' as const }
  const template = await prisma.$transaction(async (tx) => {
    await tx.workTemplateStage.deleteMany({ where: { templateId: id } })
    const updated = await tx.workTemplate.update({
      where: { id },
      data: { name: input.name, stages: { create: input.stages.map((stage, index) => ({ name: stage.name, defaultDays: stage.defaultDays ?? null, order: index })) } },
      include: templateInclude,
    })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_TEMPLATE_UPDATED', entityType: 'WorkTemplate', entityId: id, metadata: { name: input.name } })
    return updated
  })
  return { template }
}

export async function deactivateTemplate(id: string, organizationId: string, actorUserId: string) {
  const existing = await prisma.workTemplate.findFirst({ where: { id, organizationId, isActive: true }, select: { id: true } })
  if (!existing) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workTemplate.update({ where: { id }, data: { isActive: false } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_TEMPLATE_DEACTIVATED', entityType: 'WorkTemplate', entityId: id })
  })
  return { ok: true as const }
}

export async function applyTemplate(workId: string, templateId: string, organizationId: string, actorUserId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const work = await tx.work.findFirst({ where: { id: workId, organizationId }, select: { id: true, plannedStartAt: true } })
    const template = await tx.workTemplate.findFirst({ where: { id: templateId, organizationId, isActive: true }, include: templateInclude })
    if (!work || !template) return { error: 'INVALID_TEMPLATE' as const }
    const last = await tx.workStage.findFirst({ where: { workId }, orderBy: { order: 'desc' }, select: { order: true } })
    const orderOffset = (last?.order ?? -1) + 1
    const stages = template.stages.map((stage, index) => ({
      workId,
      name: stage.name,
      order: orderOffset + index,
      dueDate: work.plannedStartAt && stage.defaultDays !== null ? addUtcDays(work.plannedStartAt, stage.defaultDays) : null,
    }))
    await tx.workStage.createMany({ data: stages })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_TEMPLATE_APPLIED', entityType: 'Work', entityId: workId, metadata: { templateId, stageCount: stages.length } })
    return { ok: true as const }
  })
  return result
}

export async function addWorkNote(workId: string, organizationId: string, actorUserId: string, body: string) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.workNote.create({ data: { workId, authorUserId: actorUserId, body } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_NOTE_CREATED', entityType: 'WorkNote', entityId: created.id, metadata: { workId } })
    return created
  })
  return { note: { id: note.id, body: note.body, createdAt: note.createdAt.toISOString() } }
}
