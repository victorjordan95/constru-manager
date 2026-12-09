import { z } from 'zod'
import { quantitySchema } from '../../lib/quantity'

export const quoteItemInputSchema = z
  .object({
    productId: z.string().optional(),
    kitId: z.string().optional(),
    quantity: quantitySchema,
  })
  .refine((d) => Boolean(d.productId) !== Boolean(d.kitId), {
    message: 'Exactly one of productId or kitId must be provided',
  })

export const sectionInputSchema = z.object({
  name: z.string().trim().min(1, 'Section name is required'),
  laborCost: z.number().int().min(0).default(0),
  items: z.array(quoteItemInputSchema).min(1, 'Section must have at least one item'),
})

export const updateQuoteNameSchema = z.object({
  name: z.string().max(120).nullable(),
})

export const createQuoteSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  clientId: z.string().min(1, 'clientId is required'),
  sections: z.array(sectionInputSchema).min(1, 'Quote must have at least one section'),
  discount: z.number().int().min(0).default(0),
  serviceType: z.string().optional(),
  cashDiscountPercent: z.number().int().min(0).max(100).default(5),
  maxInstallments: z.number().int().min(1).max(60).default(3),
  validUntil: z.coerce.date().optional(),
  selectedClauseIds: z.array(z.string()).default([]),
  customClausesText: z.string().optional(),
})

export const addVersionSchema = z
  .object({
    sections: z.array(sectionInputSchema).min(1, 'Version must have at least one section').optional(),
    items: z.array(quoteItemInputSchema).optional(),
    laborCost: z.number().int().min(0).default(0),
    discount: z.number().int().min(0).default(0),
  })
  .refine(
    (d) => (d.sections && d.sections.length > 0) || (d.items && d.items.length > 0),
    { message: 'Either sections or items must be provided' },
  )

export const updateStatusSchema = z.object({
  status: z.enum(['PENDING_REVIEW', 'REJECTED', 'NO_RESPONSE', 'EXPIRED', 'CANCELLED']),
})

export const installmentInputSchema = z.object({
  dueDate: z.string().datetime(),
  amount: z.number().int().min(1),
})

export const acceptQuoteSchema = z.object({
  paymentType: z.enum(['LUMP_SUM', 'INSTALLMENTS']),
  downPayment: z.number().int().min(0).default(0),
  installments: z.array(installmentInputSchema).optional(),
  // Desconto à vista escolhido no aceite. Ausente = false, para clientes antigos.
  applyCashDiscount: z.boolean().default(false),
})

export type QuoteItemInput = z.infer<typeof quoteItemInputSchema>
export type SectionInput = z.infer<typeof sectionInputSchema>
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>
export type UpdateQuoteNameInput = z.infer<typeof updateQuoteNameSchema>
export type AddVersionInput = z.infer<typeof addVersionSchema>
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>
export type InstallmentInput = z.infer<typeof installmentInputSchema>
export type AcceptQuoteInput = z.infer<typeof acceptQuoteSchema>

export const updateClausesSchema = z.object({
  clauseIds: z.array(z.string()).default([]),
  customClausesText: z.string().optional(),
})

export type UpdateClausesInput = z.infer<typeof updateClausesSchema>
