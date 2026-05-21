import { Request, Response, NextFunction } from 'express'
import { getPublicQuote, clientAcceptQuote } from './public.service'

export async function handleGetPublicQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicQuote(req.params.token as string)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleClientAcceptQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await clientAcceptQuote(req.params.token as string)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : 409
      res.status(status).json({ error: result.error, code: result.error }); return
    }
    res.json({ ok: true })
  } catch (err) { next(err) }
}
