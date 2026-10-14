import { Router } from 'express'
import { authorize } from '../../middlewares/authorize'
import type { AuthenticatedRequest } from '../auth/auth.types'
import { pendingItemParamsSchema, pendingQuerySchema } from './pending.query'
import { getPending, getPendingItemState } from './pending.service'
import type { PendingRole } from './pending.types'
import { hasWhatsappAccess } from '../whatsapp/whatsapp.access'

export const pendingRouter = Router()
pendingRouter.use(authorize('ADMIN', 'SALES', 'FINANCE'))
pendingRouter.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  if (!(req as unknown as AuthenticatedRequest).user.organizationId) { res.status(403).json({ code: 'NO_ORGANIZATION' }); return }
  next()
})
pendingRouter.get('/', async (req, res, next) => {
  const parsed = pendingQuerySchema.safeParse(req.query)
  if (!parsed.success) { res.status(400).json({ code: 'VALIDATION_ERROR' }); return }
  const user = (req as unknown as AuthenticatedRequest).user
  try { res.json(await getPending(user.organizationId!, user.role as PendingRole, parsed.data, new Date(), await hasWhatsappAccess(user.userId))) } catch (error) { next(error) }
})
pendingRouter.get('/items/:type/:sourceId', async (req, res, next) => {
  const parsed = pendingItemParamsSchema.safeParse(req.params)
  if (!parsed.success) { res.status(400).json({ code: 'VALIDATION_ERROR' }); return }
  const user = (req as unknown as AuthenticatedRequest).user
  try {
    const state = await getPendingItemState(user.organizationId!, user.role as PendingRole, parsed.data.type, parsed.data.sourceId, new Date(), await hasWhatsappAccess(user.userId))
    if (!state) { res.status(404).json({ code: 'NOT_FOUND' }); return }
    res.json(state)
  } catch (error) { next(error) }
})

