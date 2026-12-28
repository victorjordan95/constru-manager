import { Request, Response, NextFunction } from 'express'
import {
  createQuote,
  listQuotes, countQuotes,
  getQuote,
  addVersion,
  updateStatus,
  acceptQuote,
  duplicateQuote,
  hardDeleteQuote,
  updateQuoteName,
  updateClauses,
  shareQuote,
  recordFollowUp,
} from './quotes.service'
import {
  createQuoteSchema,
  addVersionSchema,
  updateStatusSchema,
  acceptQuoteSchema,
  updateQuoteNameSchema,
  updateClausesSchema,
} from './quotes.types'
import { getQuotePix } from '../finance/finance.service'
import { AuthenticatedRequest } from '../auth/auth.types'
import { sendList } from '../../lib/pagination'

export async function handleCreateQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = createQuoteSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await createQuote({ ...parsed.data, organizationId: organizationId! })
    if ('error' in result) { res.status(400).json({ error: result.error, code: result.error }); return }
    res.status(201).json(result.quote)
  } catch (err) { next(err) }
}

export async function handleListQuotes(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    await sendList(res, req.query, (page) => listQuotes(organizationId!, page), () => countQuotes(organizationId!))
  } catch (err) { next(err) }
}

export async function handleGetQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const result = await getQuote(req.params.id as string, organizationId!)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleAddVersion(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = addVersionSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await addVersion(req.params.id as string, organizationId!, parsed.data)
    if ('error' in result) {
      const code = result.error
      const status = code === 'NOT_FOUND' ? 404 : code === 'QUOTE_IMMUTABLE' ? 409 : 400
      res.status(status).json({ error: code, code }); return
    }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleUpdateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateStatusSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await updateStatus(req.params.id as string, organizationId!, parsed.data)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : 409
      res.status(status).json({ error: result.error, code: result.error });
      return
    }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleDuplicateQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const result = await duplicateQuote(req.params.id as string, organizationId!)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : 400
      res.status(status).json({ error: result.error, code: result.error }); return
    }
    res.status(201).json({ id: result.id })
  } catch (err) { next(err) }
}

export async function handleAcceptQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user
    const parsed = acceptQuoteSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await acceptQuote(req.params.id as string, organizationId!, parsed.data, userId)
    if ('error' in result) {
      const code = result.error
      const status = code === 'NOT_FOUND' ? 404 : 400
      res.status(status).json({ error: code, code }); return
    }
    res.json({ quote: result.quote, stockWarnings: result.stockWarnings })
  } catch (err) { next(err) }
}

export async function handleDeleteQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const ok = await hardDeleteQuote(req.params.id as string, organizationId!)
    if (!ok) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.status(204).send()
  } catch (err) { next(err) }
}

export async function handleUpdateQuoteName(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateQuoteNameSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await updateQuoteName(req.params.id as string, organizationId!, parsed.data)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : 409
      res.status(status).json({ error: result.error, code: result.error });
      return
    }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleUpdateQuoteClauses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateClausesSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await updateClauses(req.params.id as string, organizationId!, parsed.data)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : result.error === 'QUOTE_IMMUTABLE' ? 409 : 400
      res.status(status).json({ error: result.error, code: result.error })
      return
    }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleShareQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const result = await shareQuote(req.params.id as string, organizationId!)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : result.error === 'NO_ACTIVE_VERSION' ? 400 : 409
      res.status(status).json({ error: result.error, code: result.error }); return
    }
    res.json(result)
  } catch (err) { next(err) }
}

export async function handleFollowUp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const result = await recordFollowUp(req.params.id as string, organizationId!)
    if ('error' in result) {
      res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, code: result.error }); return
    }
    res.json(result)
  } catch (err) { next(err) }
}

export async function handleGetQuotePix(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getQuotePix((req as AuthenticatedRequest).user.organizationId!, req.params.id as string)
    if ('error' in result) { res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }); return }
    res.json(result)
  } catch (err) { next(err) }
}
