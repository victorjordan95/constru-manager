import { Router } from 'express'
import { handleGetPublicQuote, handleClientAcceptQuote } from './public.controller'

export const publicRouter = Router()

publicRouter.get('/quotes/:token', handleGetPublicQuote)
publicRouter.post('/quotes/:token/accept', handleClientAcceptQuote)
