import { Router } from 'express'
import { authenticate } from '../../middlewares/authenticate'
import { authorize } from '../../middlewares/authorize'
import { commercialRouter } from './work-commercial.routes'
import { workPortalRouter } from './work-portal.routes'
import {
  handleCreateWork,
  handleAddNote,
  handleApplyTemplate,
  handleCreateWorkDiary,
  handleCreateWorkFile,
  handleCreateStage,
  handleCreateTemplate,
  handleDeleteStage,
  handleDeleteTemplate,
  handleDeleteWorkFile,
  handleGetWork,
  handleListWorkDiary,
  handleListWorkFiles,
  handleListTemplates,
  handleListWorkUsers,
  handleListWorks,
  handleReorderStages,
  handleUpdateStage,
  handleUpdateTemplate,
  handleUpdateWork,
  diaryPhotoUpload,
  workFileUpload,
} from './works.controller'

export const worksRouter = Router()
worksRouter.use(authenticate)
worksRouter.use(commercialRouter)
worksRouter.use(workPortalRouter)

worksRouter.get('/templates', authorize('ADMIN', 'SALES'), handleListTemplates)
worksRouter.post('/templates', authorize('ADMIN'), handleCreateTemplate)
worksRouter.put('/templates/:id', authorize('ADMIN'), handleUpdateTemplate)
worksRouter.delete('/templates/:id', authorize('ADMIN'), handleDeleteTemplate)
worksRouter.get('/people', authorize('ADMIN', 'SALES', 'FINANCE'), handleListWorkUsers)

worksRouter.get('/', authorize('ADMIN', 'SALES', 'FINANCE'), handleListWorks)
worksRouter.post('/', authorize('ADMIN', 'SALES'), handleCreateWork)
worksRouter.get('/:id/files', authorize('ADMIN', 'SALES', 'FINANCE'), handleListWorkFiles)
worksRouter.post('/:id/files', authorize('ADMIN', 'SALES'), workFileUpload, handleCreateWorkFile)
worksRouter.delete('/:id/files/:fileId', authorize('ADMIN', 'SALES'), handleDeleteWorkFile)
worksRouter.get('/:id/diary', authorize('ADMIN', 'SALES', 'FINANCE'), handleListWorkDiary)
worksRouter.post('/:id/diary', authorize('ADMIN', 'SALES'), diaryPhotoUpload, handleCreateWorkDiary)
worksRouter.get('/:id', authorize('ADMIN', 'SALES', 'FINANCE'), handleGetWork)
worksRouter.put('/:id', authorize('ADMIN', 'SALES'), handleUpdateWork)
worksRouter.post('/:id/stages', authorize('ADMIN', 'SALES'), handleCreateStage)
worksRouter.patch('/:id/stages/reorder', authorize('ADMIN', 'SALES'), handleReorderStages)
worksRouter.patch('/:id/stages/:stageId', authorize('ADMIN', 'SALES'), handleUpdateStage)
worksRouter.delete('/:id/stages/:stageId', authorize('ADMIN', 'SALES'), handleDeleteStage)
worksRouter.post('/:id/templates/:templateId/apply', authorize('ADMIN', 'SALES'), handleApplyTemplate)
worksRouter.post('/:id/notes', authorize('ADMIN', 'SALES'), handleAddNote)
