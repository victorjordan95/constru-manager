import { Router } from 'express'
import { authenticate } from '../../middlewares/authenticate'
import { authorize } from '../../middlewares/authorize'
import {
  handleListClauses,
  handleCreateClause,
  handleUpdateClause,
  handleDeleteClause,
} from './clauses.controller'

export const clausesRouter = Router()
clausesRouter.use(authenticate)

clausesRouter.get('/', authorize('ADMIN', 'SALES'), handleListClauses)
clausesRouter.post('/', authorize('ADMIN'), handleCreateClause)
clausesRouter.put('/:id', authorize('ADMIN'), handleUpdateClause)
clausesRouter.delete('/:id', authorize('ADMIN'), handleDeleteClause)
