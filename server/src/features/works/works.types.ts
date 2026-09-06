import { z } from 'zod'

export const workStatuses = ['PLANNING', 'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'CANCELLED'] as const
export const workStageStatuses = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const
export const workFileCategories = ['CONTRACT', 'PROJECT', 'RECEIPT', 'PHOTO', 'INVOICE', 'OTHER'] as const

export const workStatusSchema = z.enum(workStatuses)
export const workStageStatusSchema = z.enum(workStageStatuses)
export const workFileCategorySchema = z.enum(workFileCategories)

const nullableDateSchema = z.preprocess(
  (value) => (value === '' || value === null || value === undefined ? null : value),
  z.coerce.date().nullable(),
)

export const workQuerySchema = z.object({
  status: workStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
})

export const updateWorkSchema = z.object({
  clientId: z.string().trim().min(1).nullable().optional(),
  propertyType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL', 'MIXED', 'OTHER']).nullable().optional(),
  areaM2: z.number().positive().max(100000000).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(240).nullable(),
  responsibleUserId: z.string().trim().min(1).nullable(),
  plannedStartAt: nullableDateSchema,
  plannedEndAt: nullableDateSchema,
  status: workStatusSchema,
})

export const createWorkSchema = updateWorkSchema.extend({
  address: z.string().trim().max(240).nullable().default(null),
  responsibleUserId: z.string().trim().min(1).nullable().default(null),
  status: workStatusSchema.default('PLANNING'),
})
export type CreateWorkInput = z.infer<typeof createWorkSchema>

export const createStageSchema = z.object({
  name: z.string().trim().min(1).max(120),
  responsibleUserId: z.string().trim().min(1).nullable().optional(),
  dueDate: nullableDateSchema.optional(),
})

export const updateStageSchema = z.object({
  name: z.string().trim().min(1).max(120),
  responsibleUserId: z.string().trim().min(1).nullable(),
  dueDate: nullableDateSchema,
  status: workStageStatusSchema,
})

export const reorderStagesSchema = z.object({
  stageIds: z.array(z.string().min(1)).min(1),
})

export const templateStageSchema = z.object({
  name: z.string().trim().min(1).max(120),
  defaultDays: z.number().int().min(0).max(3650).nullable().optional(),
})

export const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  stages: z.array(templateStageSchema).min(1).max(100),
})

export const noteSchema = z.object({
  body: z.string().trim().min(1).max(2000),
})

export const workFileQuerySchema = z.object({
  category: workFileCategorySchema.optional(),
  search: z.string().trim().max(120).optional(),
})

export const diaryEntrySchema = z.object({
  body: z.string().trim().min(1).max(4000),
  happenedAt: z.coerce.date(),
})

export type WorkQuery = z.infer<typeof workQuerySchema>
export type UpdateWorkInput = z.infer<typeof updateWorkSchema>
export type CreateStageInput = z.infer<typeof createStageSchema>
export type UpdateStageInput = z.infer<typeof updateStageSchema>
export type ReorderStagesInput = z.infer<typeof reorderStagesSchema>
export type TemplateInput = z.infer<typeof templateSchema>
export type NoteInput = z.infer<typeof noteSchema>
export type WorkFileQuery = z.infer<typeof workFileQuerySchema>
export type DiaryEntryInput = z.infer<typeof diaryEntrySchema>
