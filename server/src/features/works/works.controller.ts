import { Request, Response, NextFunction } from 'express'
import { AuthenticatedRequest } from '../auth/auth.types'
import {
  addWorkNote,
  applyTemplate,
  createStage,
  createTemplate,
  deactivateTemplate,
  deleteStage,
  getWork,
  listTemplates,
  listWorkUsers,
  listWorks,
  reorderStages,
  updateStage,
  updateTemplate,
  updateWork,
} from './works.service'
import {
  createStageSchema,
  noteSchema,
  reorderStagesSchema,
  templateSchema,
  updateStageSchema,
  updateWorkSchema,
  workQuerySchema,
} from './works.types'

function auth(req: Request): AuthenticatedRequest['user'] {
  return (req as AuthenticatedRequest).user
}

function sendServiceError(res: Response, error: string): void {
  const status = error === 'NOT_FOUND' ? 404 : error === 'STAGE_STARTED' || error === 'INVALID_STAGE_ORDER' ? 409 : 400
  res.status(status).json({ error, code: error })
}

export async function handleListWorks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = workQuerySchema.safeParse(req.query)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    res.json(await listWorks(auth(req).organizationId!, parsed.data))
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
