import { z } from 'zod'

export const createClauseSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Body is required'),
  order: z.number().int().min(0).default(0),
})

export const updateClauseSchema = createClauseSchema.partial()

export type CreateClauseInput = z.infer<typeof createClauseSchema>
export type UpdateClauseInput = z.infer<typeof updateClauseSchema>
