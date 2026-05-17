import { Request, Response, NextFunction } from 'express'
import { listClauses, createClause, updateClause, deleteClause } from './clauses.service'
import { createClauseSchema, updateClauseSchema } from './clauses.types'
import { AuthenticatedRequest } from '../auth/auth.types'

export async function handleListClauses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    res.json(await listClauses(organizationId!))
  } catch (err) { next(err) }
}

export async function handleCreateClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = createClauseSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    res.status(201).json(await createClause({ ...parsed.data, organizationId: organizationId! }))
  } catch (err) { next(err) }
}

export async function handleUpdateClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateClauseSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const clause = await updateClause(req.params.id as string, organizationId!, parsed.data)
    if (!clause) { res.status(404).json({ error: 'Clause not found', code: 'NOT_FOUND' }); return }
    res.json(clause)
  } catch (err) { next(err) }
}

export async function handleDeleteClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const ok = await deleteClause(req.params.id as string, organizationId!)
    if (!ok) { res.status(404).json({ error: 'Clause not found', code: 'NOT_FOUND' }); return }
    res.status(204).send()
  } catch (err) { next(err) }
}
