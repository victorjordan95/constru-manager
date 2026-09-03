import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { handleGetPublicQuote, handleClientAcceptQuote, handleClientRejectQuote } from './public.controller'

export const publicRouter = Router()

const publicReadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
})

const publicDecisionRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }),
})

publicRouter.get('/quotes/:token', publicReadRateLimit, handleGetPublicQuote)
publicRouter.post('/quotes/:token/accept', publicDecisionRateLimit, handleClientAcceptQuote)
publicRouter.post('/quotes/:token/reject', publicDecisionRateLimit, handleClientRejectQuote)
