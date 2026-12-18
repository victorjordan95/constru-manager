import { Request, Response, NextFunction, type RequestHandler } from 'express'
import multer from 'multer'
import { WorkFileCategory } from '@prisma/client'
import { AuthenticatedRequest } from '../auth/auth.types'
import {
  createWork,
  addWorkNote,
  applyTemplate,
  createWorkDiary,
  createWorkFile,
  createStage,
  createTemplate,
  deactivateTemplate,
  deleteStage,
  deleteWorkFile,
  getWork,
  listWorkDiary,
  listWorkFiles,
  listTemplates,
  listWorkUsers,
  listWorks,
  reorderStages,
  updateStage,
  updateTemplate,
  updateWork,
  DIARY_MAX_PHOTOS,
  DIARY_UPLOAD_MAX_TOTAL_SIZE,
  WORK_FILE_MAX_SIZE,
  WORK_FILE_MIME_TYPES,
  WORK_IMAGE_MIME_TYPES,
} from './works.service'
import { boundedMemoryStorage, mimeTypeFilter, UploadRejectedError } from '../../lib/bounded-memory-storage'
import {
  createWorkSchema,
  createStageSchema,
  diaryEntrySchema,
  noteSchema,
  reorderStagesSchema,
  templateSchema,
  updateStageSchema,
  updateWorkSchema,
  workFileCategorySchema,
  workFileQuerySchema,
  workQuerySchema,
} from './works.types'

function auth(req: Request): AuthenticatedRequest['user'] {
  return (req as AuthenticatedRequest).user
}

function sendServiceError(res: Response, error: string): void {
  const status = error === 'NOT_FOUND' ? 404 : ['STAGE_STARTED', 'INVALID_STAGE_ORDER', 'CLIENT_LINKED_TO_SALE'].includes(error) ? 409 : 400
  res.status(status).json({ error, code: error })
}

function withMulter(middleware: RequestHandler): RequestHandler {
  return (req, res, next) => middleware(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const code = error.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'FILE_UPLOAD_LIMIT'
      res.status(400).json({ error: code, code })
      return
    }
    if (error instanceof UploadRejectedError) {
      res.status(400).json({ error: error.code, code: error.code })
      return
    }
    next(error)
  })
}

export const workFileUpload = withMulter(multer({
  storage: boundedMemoryStorage(WORK_FILE_MAX_SIZE),
  fileFilter: mimeTypeFilter(WORK_FILE_MIME_TYPES, 'FILE_TYPE_INVALID'),
  limits: { fileSize: WORK_FILE_MAX_SIZE, files: 1 },
}).single('file'))

export const diaryPhotoUpload = withMulter(multer({
  storage: boundedMemoryStorage(DIARY_UPLOAD_MAX_TOTAL_SIZE),
  fileFilter: mimeTypeFilter(WORK_IMAGE_MIME_TYPES, 'INVALID_DIARY_PHOTO'),
  limits: { fileSize: WORK_FILE_MAX_SIZE, files: DIARY_MAX_PHOTOS },
}).array('photos', DIARY_MAX_PHOTOS))

export async function handleListWorks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = workQuerySchema.safeParse(req.query)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    res.json(await listWorks(auth(req).organizationId!, parsed.data))
  } catch (error) { next(error) }
}

export async function handleCreateWork(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createWorkSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await createWork(user.organizationId!, user.userId, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(201).json(result.work)
  } catch (error) { next(error) }
}

export async function handleListWorkUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json(await listWorkUsers(auth(req).organizationId!)) } catch (error) { next(error) }
}

export async function handleGetWork(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getWork(req.params.id as string, auth(req).organizationId!)
    if ('error' in result) { res.status(404).json({ error: result.error, code: result.error }); return }
    res.json(result.work)
  } catch (error) { next(error) }
}

export async function handleUpdateWork(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateWorkSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await updateWork(req.params.id as string, user.organizationId!, user.userId, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result.work)
  } catch (error) { next(error) }
}

export async function handleCreateStage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createStageSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await createStage(req.params.id as string, user.organizationId!, user.userId, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(201).json(result.stage)
  } catch (error) { next(error) }
}

export async function handleUpdateStage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = updateStageSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await updateStage(req.params.id as string, req.params.stageId as string, user.organizationId!, user.userId, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result.stage)
  } catch (error) { next(error) }
}

export async function handleReorderStages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = reorderStagesSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await reorderStages(req.params.id as string, user.organizationId!, user.userId, parsed.data.stageIds)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result)
  } catch (error) { next(error) }
}

export async function handleDeleteStage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = auth(req)
    const result = await deleteStage(req.params.id as string, req.params.stageId as string, user.organizationId!, user.userId)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(204).send()
  } catch (error) { next(error) }
}

export async function handleApplyTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = auth(req)
    const result = await applyTemplate(req.params.id as string, req.params.templateId as string, user.organizationId!, user.userId)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result)
  } catch (error) { next(error) }
}

export async function handleAddNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = noteSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await addWorkNote(req.params.id as string, user.organizationId!, user.userId, parsed.data.body)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(201).json(result.note)
  } catch (error) { next(error) }
}

export async function handleListWorkFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = workFileQuerySchema.safeParse(req.query)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await listWorkFiles(req.params.id as string, auth(req).organizationId!, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result.files)
  } catch (error) { next(error) }
}

export async function handleCreateWorkFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const category = workFileCategorySchema.safeParse(req.body.category)
    if (!category.success) { res.status(400).json({ error: 'INVALID_CATEGORY', code: 'INVALID_CATEGORY' }); return }
    const description = req.body.description === undefined || req.body.description === '' ? null : String(req.body.description).trim()
    if (description && description.length > 500) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await createWorkFile(req.params.id as string, user.organizationId!, user.userId, req.file, category.data as WorkFileCategory, description)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(201).json(result.file)
  } catch (error) { next(error) }
}

export async function handleDeleteWorkFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = auth(req)
    const result = await deleteWorkFile(req.params.id as string, req.params.fileId as string, user.organizationId!, user.userId)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(204).send()
  } catch (error) { next(error) }
}

export async function handleListWorkDiary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await listWorkDiary(req.params.id as string, auth(req).organizationId!)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result.entries)
  } catch (error) { next(error) }
}

export async function handleCreateWorkDiary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (typeof req.body.body !== 'string' || !req.body.body.trim()) {
      res.status(400).json({ error: 'DIARY_BODY_REQUIRED', code: 'DIARY_BODY_REQUIRED' })
      return
    }
    if (req.body.body.length > 4000) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' })
      return
    }
    const parsed = diaryEntrySchema.safeParse({ body: req.body.body, happenedAt: req.body.happenedAt })
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_DIARY_DATE', code: 'INVALID_DIARY_DATE' })
      return
    }
    const user = auth(req)
    const photos = Array.isArray(req.files) ? req.files : []
    const result = await createWorkDiary(req.params.id as string, user.organizationId!, user.userId, parsed.data, photos)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(201).json(result.entry)
  } catch (error) { next(error) }
}

export async function handleListTemplates(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json(await listTemplates(auth(req).organizationId!)) } catch (error) { next(error) }
}

export async function handleCreateTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = templateSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    res.status(201).json((await createTemplate(user.organizationId!, user.userId, parsed.data)).template)
  } catch (error) { next(error) }
}

export async function handleUpdateTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = templateSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const user = auth(req)
    const result = await updateTemplate(req.params.id as string, user.organizationId!, user.userId, parsed.data)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.json(result.template)
  } catch (error) { next(error) }
}

export async function handleDeleteTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = auth(req)
    const result = await deactivateTemplate(req.params.id as string, user.organizationId!, user.userId)
    if ('error' in result) { sendServiceError(res, result.error ?? 'INVALID_REQUEST'); return }
    res.status(204).send()
  } catch (error) { next(error) }
}
