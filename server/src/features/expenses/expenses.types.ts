import { z } from 'zod';

export const createExpenseSchema = z.discriminatedUnion('isRecurring', [
  z.object({
    isRecurring: z.literal(true),
    name: z.string().min(1, 'name is required'),
    amount: z.number().int().min(1),
    dueDay: z.number().int().min(1).max(28),
    dueDate: z.null().optional(),
    category: z.string().optional(),
    endsAt: z.string().datetime().optional().nullable(),
  }),
  z.object({
    isRecurring: z.literal(false),
    name: z.string().min(1, 'name is required'),
    amount: z.number().int().min(1),
    dueDate: z.string().datetime(),
    dueDay: z.null().optional(),
    category: z.string().optional(),
    endsAt: z.null().optional(),
  }),
]);

export const updateExpenseSchema = z.object({
  name: z.string().min(1).optional(),
  amount: z.number().int().min(1).optional(),
  dueDay: z.number().int().min(1).max(28).optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  category: z.string().optional(),
  endsAt: z.string().datetime().optional().nullable(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
