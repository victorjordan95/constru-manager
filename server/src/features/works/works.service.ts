import { Prisma, WorkFileCategory, WorkStageStatus, WorkStatus } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { recordAuditEvent } from '../../lib/audit'
import { destroyWorkAsset, getWorkAssetUrl, uploadWorkAssetBuffer, type WorkAssetStorageMetadata } from '../../lib/work-assets'
import { createWorkFileToken, readWorkFileToken } from './work-file-links'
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
  CreateWorkInput,
  DiaryEntryInput,
  TemplateInput,
  UpdateStageInput,
  UpdateWorkInput,
  WorkFileQuery,
  WorkQuery,
} from './works.types'

type WorkError =
  | 'NOT_FOUND'
  | 'INVALID_DATES'
  | 'INVALID_RESPONSIBLE'
  | 'INVALID_STAGE_ORDER'
  | 'STAGE_STARTED'
  | 'INVALID_TEMPLATE'
  | 'FILE_REQUIRED'
  | 'FILE_TOO_LARGE'
  | 'FILE_TYPE_INVALID'
  | 'INVALID_CATEGORY'
  | 'DIARY_BODY_REQUIRED'
  | 'INVALID_DIARY_DATE'
  | 'INVALID_DIARY_PHOTO'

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
  workNumber: number
  client?: { id: string; name: string } | null
  propertyType?: string | null
  areaM2?: number | null
  description?: string | null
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
  } | null
  stages: ListStageSource[]
}

const workListInclude = {
  client: { select: { id: true, name: true } },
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

const workFileInclude = {
  uploadedByUser: { select: { id: true, email: true } },
} satisfies Prisma.WorkFileInclude

const workDiaryInclude = {
  authorUser: { select: { id: true, email: true } },
  files: {
    orderBy: { createdAt: 'asc' as const },
    include: workFileInclude,
  },
} satisfies Prisma.WorkDiaryEntryInclude

type WorkFileSource = Prisma.WorkFileGetPayload<{ include: typeof workFileInclude }>
type WorkDiarySource = Prisma.WorkDiaryEntryGetPayload<{ include: typeof workDiaryInclude }>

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
  files: {
    orderBy: { createdAt: 'desc' as const },
    include: workFileInclude,
  },
  diaryEntries: {
    orderBy: [{ happenedAt: 'desc' as const }, { createdAt: 'desc' as const }],
    include: workDiaryInclude,
  },
} satisfies Prisma.WorkInclude

const templateInclude = {
  stages: { orderBy: { order: 'asc' as const } },
} satisfies Prisma.WorkTemplateInclude

function toIso(value: Date | null): string | null {
  return value?.toISOString() ?? null
}

function workAssetStorage(file: Pick<WorkFileSource, 'storagePublicId' | 'storageResourceType' | 'storageFormat'>): WorkAssetStorageMetadata {
  return { publicId: file.storagePublicId, resourceType: file.storageResourceType, format: file.storageFormat }
}

function workFileResponse(file: WorkFileSource) {
  return {
    id: file.id,
    originalName: file.originalName,
    category: file.category,
    clientVisible: file.clientVisible,
    description: file.description,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    uploadedByUser: file.uploadedByUser,
    createdAt: file.createdAt.toISOString(),
    downloadUrl: getWorkAssetUrl(workAssetStorage(file)),
    shareToken: createWorkFileToken(file.id, file.linkVersion),
  }
}

/**
 * Resolve o link público de um arquivo. O token não expira por tempo, mas só
 * vale para a versão atual do link: depois de uma revogação os tokens antigos
 * deixam de funcionar. A URL assinada do provedor é gerada na hora, a cada acesso.
 */
export async function getPublicWorkFileUrl(token: string): Promise<{ url: string } | { error: 'NOT_FOUND' }> {
  const parsed = readWorkFileToken(token)
  if (!parsed) return { error: 'NOT_FOUND' }
  const file = await prisma.workFile.findUnique({
    where: { id: parsed.fileId },
    select: { linkVersion: true, storagePublicId: true, storageResourceType: true, storageFormat: true },
  })
  if (!file || file.linkVersion !== parsed.version) return { error: 'NOT_FOUND' }
  return { url: getWorkAssetUrl(workAssetStorage(file)) }
}

function workDiaryResponse(entry: WorkDiarySource) {
  return {
    id: entry.id,
    body: entry.body,
    happenedAt: entry.happenedAt.toISOString(),
    clientVisible: entry.clientVisible,
    authorUser: entry.authorUser,
    createdAt: entry.createdAt.toISOString(),
    files: entry.files.map(workFileResponse),
  }
}

function countStages(stages: Array<{ status: WorkStageStatus }>) {
  const active = stages.filter((stage) => stage.status !== 'CANCELLED')
  return {
    done: active.filter((stage) => stage.status === 'COMPLETED').length,
    doing: active.filter((stage) => stage.status === 'IN_PROGRESS').length,
    planned: active.filter((stage) => stage.status === 'PENDING').length,
  }
}

export function toWorkListResponse(work: WorkListSource, now = new Date()) {
  const nextStage = getNextStage(work.stages)
  return {
    id: work.id,
    code: `OBR-${String(work.workNumber).padStart(6, '0')}`,
    propertyType: work.propertyType ?? null,
    areaM2: work.areaM2 ?? null,
    description: work.description ?? null,
    name: work.name,
    address: work.address,
    status: work.status,
    plannedStartAt: toIso(work.plannedStartAt),
    plannedEndAt: toIso(work.plannedEndAt),
    responsibleUser: work.responsibleUser,
    clientId: work.client?.id ?? work.sale?.quote.client.id ?? null,
    clientName: work.client?.name ?? work.sale?.quote.client.name ?? 'Sem cliente',
    quoteNumber: work.sale?.quote.quoteNumber ?? null,
    saleId: work.sale?.id ?? null,
    total: work.sale?.total ?? null,
    paidAmount: work.sale?.paidAmount ?? 0,
    progress: calculateProgress(work.stages),
    // Per-state counts let the list draw one course per stage (dashed / half / solid) without the full stage list.
    stageCounts: countStages(work.stages),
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
      entityType: { in: ['Work', 'WorkStage', 'WorkNote', 'WorkFile', 'WorkDiaryEntry'] },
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
            { client: { name: { contains: filters.search, mode: 'insensitive' } } },
            ...(/^OBR-\d+$/i.test(filters.search) ? [{ workNumber: Number(filters.search.slice(4)) }] : []),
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
      files: work.files.map(workFileResponse),
      diaryEntries: work.diaryEntries.map(workDiaryResponse),
      history: await getHistory(organizationId, [
        id,
        ...work.stages.map((stage) => stage.id),
        ...work.notes.map((note) => note.id),
        ...work.files.map((file) => file.id),
        ...work.diaryEntries.map((entry) => entry.id),
      ]),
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

export const WORK_FILE_MAX_SIZE = 10 * 1024 * 1024
export const DIARY_MAX_PHOTOS = 10
// Teto da requisição do diário somando todas as fotos (antes: 10 x 10 MB = 100 MB em memória).
// O cliente já comprime para WebP 1600px (centenas de KB); 40 MB cobre 10 fotos originais
// de celular (~4 MB) quando o navegador não comprime, como o Safari.
export const DIARY_UPLOAD_MAX_TOTAL_SIZE = 40 * 1024 * 1024
export const WORK_FILE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
])
export const WORK_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type WorkUploadFile = {
  buffer: Buffer
  originalname: string
  mimetype: string
  size: number
}

function hasImageSignature(file: WorkUploadFile): boolean {
  const { buffer, mimetype } = file
  if (mimetype === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  if (mimetype === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (mimetype === 'image/webp') return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  return false
}

export function validateWorkUpload(file: WorkUploadFile | undefined, category: string, photosOnly = false): WorkError | null {
  if (!file) return 'FILE_REQUIRED'
  if (file.size > WORK_FILE_MAX_SIZE) return 'FILE_TOO_LARGE'
  if (!WORK_FILE_MIME_TYPES.has(file.mimetype)) return 'FILE_TYPE_INVALID'
  if (photosOnly && (!WORK_IMAGE_MIME_TYPES.has(file.mimetype) || !hasImageSignature(file))) return 'INVALID_DIARY_PHOTO'
  if (!photosOnly && category === WorkFileCategory.PHOTO && (!WORK_IMAGE_MIME_TYPES.has(file.mimetype) || !hasImageSignature(file))) return 'FILE_TYPE_INVALID'
  return null
}

async function findWorkForOrganization(id: string, organizationId: string) {
  return prisma.work.findFirst({ where: { id, organizationId }, select: { id: true, saleId: true, clientId: true, plannedStartAt: true, plannedEndAt: true } })
}

export async function createWork(organizationId: string, actorUserId: string, input: CreateWorkInput) {
  if (hasInvalidDateRange(input.plannedStartAt, input.plannedEndAt)) return { error: 'INVALID_DATES' as const }
  if (!(await userBelongsToOrganization(organizationId, input.responsibleUserId))) return { error: 'INVALID_RESPONSIBLE' as const }
  if (input.clientId && !(await prisma.client.findFirst({ where: { id: input.clientId, organizationId, isActive: true } }))) return { error: 'INVALID_CLIENT' as const }
  const work = await prisma.$transaction(async tx => {
    const created = await tx.work.create({ data: { ...input, organizationId } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_CREATED', entityType: 'Work', entityId: created.id, metadata: { origin: 'MANUAL' } })
    return created
  }, { maxWait: 10000, timeout: 15000 })
  return getWork(work.id, organizationId)
}

export async function updateWork(id: string, organizationId: string, actorUserId: string, input: UpdateWorkInput) {
  const existing = await findWorkForOrganization(id, organizationId)
  if (!existing) return { error: 'NOT_FOUND' as const }
  if (hasInvalidDateRange(input.plannedStartAt, input.plannedEndAt)) return { error: 'INVALID_DATES' as const }
  if (!(await userBelongsToOrganization(organizationId, input.responsibleUserId))) return { error: 'INVALID_RESPONSIBLE' as const }
  if (input.clientId && !(await prisma.client.findFirst({ where: { id: input.clientId, organizationId, isActive: true } }))) return { error: 'INVALID_CLIENT' as const }
  if (existing.saleId && input.clientId !== undefined && input.clientId !== existing.clientId) return { error: 'CLIENT_LINKED_TO_SALE' as const }

  await prisma.$transaction(async (tx) => {
    await tx.work.update({
      where: { id },
      data: {
        name: input.name,
        clientId: input.clientId,
        propertyType: input.propertyType,
        areaM2: input.areaM2,
        description: input.description,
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

  const existing = await prisma.workStage.findFirst({ where: { id: stageId, workId }, select: { id: true, status: true, completedAt: true } })
  if (!existing) return { error: 'NOT_FOUND' as const }
  const completedAt = input.status === 'COMPLETED'
    ? (existing.status === 'COMPLETED' ? existing.completedAt ?? new Date() : new Date())
    : null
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

export async function listWorkFiles(workId: string, organizationId: string, filters: WorkFileQuery = {}) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const files = await prisma.workFile.findMany({
    where: {
      organizationId,
      workId,
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.search
        ? {
            OR: [
              { originalName: { contains: filters.search, mode: 'insensitive' } },
              { description: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: workFileInclude,
    orderBy: { createdAt: 'desc' },
  })
  return { files: files.map(workFileResponse) }
}

export async function listWorkDiary(workId: string, organizationId: string) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const entries = await prisma.workDiaryEntry.findMany({
    where: { organizationId, workId },
    include: workDiaryInclude,
    orderBy: [{ happenedAt: 'desc' }, { createdAt: 'desc' }],
  })
  return { entries: entries.map(workDiaryResponse) }
}

async function removeUploadedAssets(assets: WorkAssetStorageMetadata[]) {
  await Promise.all(assets.map(async (asset) => {
    try {
      await destroyWorkAsset(asset)
    } catch (error) {
      console.error('[Cloudinary work asset cleanup]', error instanceof Error ? error.message : 'cleanup failed')
    }
  }))
}

export async function createWorkFile(
  workId: string,
  organizationId: string,
  actorUserId: string,
  file: WorkUploadFile | undefined,
  category: WorkFileCategory,
  description: string | null,
) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  const validationError = validateWorkUpload(file, category)
  if (validationError) return { error: validationError }
  if (!file) return { error: 'FILE_REQUIRED' as const }

  const storage = await uploadWorkAssetBuffer(file.buffer, `work-assets/${organizationId}/${workId}`, file.originalname, file.mimetype)
  try {
    const created = await prisma.$transaction(async (tx) => {
      const saved = await tx.workFile.create({
        data: {
          organizationId,
          workId,
          originalName: file.originalname.slice(0, 255),
          storagePublicId: storage.publicId,
          storageResourceType: storage.resourceType,
          storageFormat: storage.format,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          category,
          description,
          uploadedByUserId: actorUserId,
        },
        include: workFileInclude,
      })
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'WORK_FILE_UPLOADED',
        entityType: 'WorkFile',
        entityId: saved.id,
        metadata: { workId, category, mimeType: file.mimetype, sizeBytes: file.size },
      })
      return saved
    })
    return { file: workFileResponse(created) }
  } catch (error) {
    await removeUploadedAssets([storage])
    throw error
  }
}

export async function deleteWorkFile(workId: string, fileId: string, organizationId: string, actorUserId: string) {
  const file = await prisma.workFile.findFirst({
    where: { id: fileId, workId, organizationId },
    select: { id: true, storagePublicId: true, storageResourceType: true, storageFormat: true },
  })
  if (!file) return { error: 'NOT_FOUND' as const }
  await prisma.$transaction(async (tx) => {
    await tx.workFile.delete({ where: { id: fileId } })
    await recordAuditEvent(tx, { organizationId, actorUserId, action: 'WORK_FILE_DELETED', entityType: 'WorkFile', entityId: fileId, metadata: { workId } })
  })
  await removeUploadedAssets([workAssetStorage(file)])
  return { ok: true as const }
}

export async function createWorkDiary(
  workId: string,
  organizationId: string,
  actorUserId: string,
  input: DiaryEntryInput,
  photos: WorkUploadFile[],
) {
  const work = await findWorkForOrganization(workId, organizationId)
  if (!work) return { error: 'NOT_FOUND' as const }
  if (!input.body.trim()) return { error: 'DIARY_BODY_REQUIRED' as const }
  if (Number.isNaN(input.happenedAt.getTime())) return { error: 'INVALID_DIARY_DATE' as const }
  const invalidPhoto = photos.map((photo) => validateWorkUpload(photo, WorkFileCategory.PHOTO, true)).find(Boolean)
  if (invalidPhoto) return { error: invalidPhoto }

  const uploaded: Array<{ file: WorkUploadFile; storage: WorkAssetStorageMetadata }> = []
  try {
    for (const photo of photos) {
      const storage = await uploadWorkAssetBuffer(photo.buffer, `work-assets/${organizationId}/${workId}/diary`, photo.originalname, photo.mimetype)
      uploaded.push({ file: photo, storage })
    }
    const entry = await prisma.$transaction(async (tx) => {
      const created = await tx.workDiaryEntry.create({
        data: {
          organizationId,
          workId,
          authorUserId: actorUserId,
          body: input.body,
          happenedAt: input.happenedAt,
          files: {
            create: uploaded.map(({ file, storage }) => ({
              organization: { connect: { id: organizationId } },
              work: { connect: { id: workId } },
              originalName: file.originalname.slice(0, 255),
              storagePublicId: storage.publicId,
              storageResourceType: storage.resourceType,
              storageFormat: storage.format,
              mimeType: file.mimetype,
              sizeBytes: file.size,
              category: WorkFileCategory.PHOTO,
              uploadedByUser: { connect: { id: actorUserId } },
            })),
          },
        },
      })
      const withFiles = await tx.workDiaryEntry.findUnique({ where: { id: created.id }, include: workDiaryInclude })
      if (!withFiles) throw new Error('Created diary entry could not be loaded')
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'WORK_DIARY_CREATED',
        entityType: 'WorkDiaryEntry',
        entityId: created.id,
        metadata: { workId, photoCount: uploaded.length },
      })
      for (const file of withFiles.files) {
        await recordAuditEvent(tx, {
          organizationId,
          actorUserId,
          action: 'WORK_FILE_UPLOADED',
          entityType: 'WorkFile',
          entityId: file.id,
          metadata: { workId, diaryEntryId: created.id, category: WorkFileCategory.PHOTO, mimeType: file.mimeType, sizeBytes: file.sizeBytes },
        })
      }
      return withFiles
    })
    return { entry: workDiaryResponse(entry) }
  } catch (error) {
    await removeUploadedAssets(uploaded.map(({ storage }) => storage))
    throw error
  }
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
