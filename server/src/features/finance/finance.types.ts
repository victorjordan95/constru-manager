import { z } from 'zod';
import { TransactionType } from '@prisma/client';

export const summaryQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});

export const updateBalanceSchema = z.object({
  openingBalance: z.number().int().min(0),
});

export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type UpdateBalanceInput = z.infer<typeof updateBalanceSchema>;

export const cashflowQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
});

export type CashflowQuery = z.infer<typeof cashflowQuerySchema>;

export const dreQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year:  z.coerce.number().int().min(2000).max(2100),
});

export type DREQuery = z.infer<typeof dreQuerySchema>;

export interface DRECategoryRow {
  category: string | null;
  previsto:  number;
  realizado: number;
}

export interface DREResponse {
  month:              number;
  year:               number;
  receitaPrevista:    number;
  receitaRealizada:   number;
  despesaPrevista:    number;
  despesaRealizada:   number;
  resultadoPrevisto:  number;
  resultadoRealizado: number;
  expensesByCategory: DRECategoryRow[];
}

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  })
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const cashTransactionOriginSchema = z.enum(['MANUAL', 'INSTALLMENT', 'FIXED_EXPENSE']);

export const cashTransactionBodySchema = z.object({
  type: z.nativeEnum(TransactionType),
  amount: z.number().int().positive(),
  date: dateOnlySchema,
  description: z.string().trim().min(1).max(255),
  category: z.string().trim().min(1).max(120).optional(),
});

export const cashTransactionQuerySchema = z
  .object({
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    type: z.nativeEnum(TransactionType).optional(),
    origin: cashTransactionOriginSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'] });

export const cashTransactionParamsSchema = z.object({
  id: z.string().min(1),
});

export type CashTransactionInput = z.infer<typeof cashTransactionBodySchema>;
export type CashTransactionQuery = z.infer<typeof cashTransactionQuerySchema>;
export type CashTransactionParams = z.infer<typeof cashTransactionParamsSchema>;

export interface CashTransactionResponse {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  origin: string;
  description: string | null;
  category: string | null;
  createdAt: string;
  editable: boolean;
}
