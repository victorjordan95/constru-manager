import { z } from 'zod'
export const pendingTypeSchema = z.enum(['STAGE_OVERDUE', 'RECEIVABLE_OVERDUE', 'WORK_OVER_BUDGET', 'MISSING_RECEIPT', 'WHATSAPP_DOCUMENT', 'WHATSAPP_REPLY', 'QUOTE_FOLLOWUP'])
const integer = (max: number, fallback: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max)).optional().default(fallback)
export const pendingQuerySchema = z.object({
  type: pendingTypeSchema.optional(), priority: z.enum(['URGENT', 'ATTENTION']).optional(),
  q: z.string().trim().max(100).optional(), workId: z.string().min(1).max(100).optional(),
  page: integer(100000, 1), pageSize: integer(100, 25),
}).strict()
export const pendingItemParamsSchema = z.object({ type: pendingTypeSchema, sourceId: z.string().min(1).max(100) }).strict()
