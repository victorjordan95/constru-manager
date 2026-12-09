import { Router, type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import { authorize } from '../../middlewares/authorize'
import type { AuthenticatedRequest } from '../auth/auth.types'
import { createPortalLink, getPortalStatus, revokePortalLink, revokeWorkFileLink, setDiaryVisibility, setFileVisibility, updatePortalLink } from './work-portal.service'

export const workPortalRouter = Router()
const user = (req: Request) => (req as AuthenticatedRequest).user
const notFound = (res: Response) => res.status(404).json({ error: 'NOT_FOUND', code: 'NOT_FOUND' })
const invalid = (res: Response) => res.status(400).json({ error: 'VALIDATION_ERROR', code: 'VALIDATION_ERROR' })
const visibility = z.object({ clientVisible: z.boolean() })
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next) }

workPortalRouter.get('/:id/portal', authorize('ADMIN', 'SALES', 'FINANCE'), wrap(async (req, res) => {
  const result = await getPortalStatus(req.params.id as string, user(req).organizationId!)
  if ('error' in result) return notFound(res)
  res.json(result.status)
}))
workPortalRouter.post('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const result = await createPortalLink(req.params.id as string, user(req).organizationId!, user(req).userId)
  if ('error' in result) return notFound(res)
  res.status(201).json(result)
}))
workPortalRouter.patch('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = z.object({ showFinancial: z.boolean() }).safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await updatePortalLink(req.params.id as string, user(req).organizationId!, user(req).userId, parsed.data.showFinancial)
  if ('error' in result) return notFound(res)
  res.json({ showFinancial: parsed.data.showFinancial })
}))
workPortalRouter.delete('/:id/portal', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const result = await revokePortalLink(req.params.id as string, user(req).organizationId!, user(req).userId)
  if ('error' in result) return notFound(res)
  res.status(204).send()
}))
workPortalRouter.patch('/:id/diary/:entryId', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = visibility.safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await setDiaryVisibility(req.params.id as string, req.params.entryId as string, user(req).organizationId!, user(req).userId, parsed.data.clientVisible)
  if ('error' in result) return notFound(res)
  res.json(result.result)
}))
workPortalRouter.patch('/:id/files/:fileId', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const parsed = visibility.safeParse(req.body)
  if (!parsed.success) return invalid(res)
  const result = await setFileVisibility(req.params.id as string, req.params.fileId as string, user(req).organizationId!, user(req).userId, parsed.data.clientVisible)
  if ('error' in result) return notFound(res)
  res.json(result.result)
}))
workPortalRouter.post('/:id/files/:fileId/revoke-link', authorize('ADMIN', 'SALES'), wrap(async (req, res) => {
  const result = await revokeWorkFileLink(req.params.id as string, req.params.fileId as string, user(req).organizationId!, user(req).userId)
  if ('error' in result) return notFound(res)
  res.json(result.result)
}))
