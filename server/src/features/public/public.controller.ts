import { Request, Response, NextFunction } from 'express'
import { getPublicQuote, clientAcceptQuote, clientRejectQuote } from './public.service'
import { getPublicWorkFileUrl } from '../works/works.service'
import { getPublicWorkPortal } from '../works/work-portal.service'

function publicErrorStatus(error: string | undefined): number {
  if (error === 'NOT_FOUND') return 404
  if (error === 'INVALID_REJECTION_REASON') return 400
  return 409
}

export async function handleGetPublicQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicQuote(req.params.token as string)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleClientAcceptQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await clientAcceptQuote(req.params.token as string, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    })
    if ('error' in result) {
      const code = result.error ?? 'PUBLIC_ERROR'
      res.status(publicErrorStatus(code)).json({ error: code, code }); return
    }
    res.json(result)
  } catch (err) { next(err) }
}

export async function handleClientRejectQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await clientRejectQuote(req.params.token as string, req.body?.reason, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    })
    if ('error' in result) {
      const code = result.error ?? 'PUBLIC_ERROR'
      res.status(publicErrorStatus(code)).json({ error: code, code }); return
    }
    res.json(result)
  } catch (err) { next(err) }
}

export async function handleGetPublicWorkFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicWorkFileUrl(req.params.token as string)
    if ('error' in result) { res.status(404).json({ error: 'File not found', code: 'NOT_FOUND' }); return }
    res.redirect(302, result.url)
  } catch (err) { next(err) }
}

export async function handleGetPublicWorkPortal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicWorkPortal(req.params.token as string)
    if ('error' in result) { res.status(404).json({ error: 'Portal not found', code: 'PORTAL_NOT_FOUND' }); return }
    res.json(result.portal)
  } catch (err) { next(err) }
}
