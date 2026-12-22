import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { handleGetPublicQuote, handleGetPublicWorkFile, handleGetPublicWorkPortal, handleClientAcceptQuote, handleClientRejectQuote } from './public.controller'
import { createDatabaseRateLimitStore } from '../../lib/database-rate-limit-store'
import { getPublicOrder, decidePublicOrder } from '../works/work-commercial.routes'
import { trialEmailsRouter } from '../trial-emails/trial-emails.routes'

export const publicRouter = Router()

const PUBLIC_READ_WINDOW_MS = 15 * 60 * 1000
const PUBLIC_DECISION_WINDOW_MS = 15 * 60 * 1000

publicRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store')
  next()
})

const publicReadRateLimit = rateLimit({
  windowMs: PUBLIC_READ_WINDOW_MS,
  limit: 60,
  store: createDatabaseRateLimitStore({ bucket: 'public-read', windowMs: PUBLIC_READ_WINDOW_MS }),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
})

const publicDecisionRateLimit = rateLimit({
  windowMs: PUBLIC_DECISION_WINDOW_MS,
  limit: 10,
  store: createDatabaseRateLimitStore({ bucket: 'public-decision', windowMs: PUBLIC_DECISION_WINDOW_MS }),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
})

publicRouter.get('/quotes/:token', publicReadRateLimit, handleGetPublicQuote)
publicRouter.get('/change-orders/:token', publicReadRateLimit, getPublicOrder)
publicRouter.get('/work-files/:token', publicReadRateLimit, handleGetPublicWorkFile)
publicRouter.get('/work-portal/:token', publicReadRateLimit, handleGetPublicWorkPortal)
publicRouter.post('/change-orders/:token/decision', publicDecisionRateLimit, decidePublicOrder)
publicRouter.post('/quotes/:token/accept', publicDecisionRateLimit, handleClientAcceptQuote)
publicRouter.post('/quotes/:token/reject', publicDecisionRateLimit, handleClientRejectQuote)
publicRouter.use('/trial-emails', trialEmailsRouter)
