import { z } from 'zod';
import { TransactionType } from '@prisma/client';
import { digitsQueryParam, MAX_OFFSET } from '../../lib/pagination';

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  })
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const summaryQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  clientId: z.string().min(1).optional(),
  status: z.enum(['OPEN', 'PAID', 'OVERDUE', 'ALL']).optional(),
}).refine(({ from, to }) => !from || !to || from <= to, { path: ['to'] });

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

const cashTransactionOriginSchema = z.enum(['MANUAL', 'INSTALLMENT', 'FIXED_EXPENSE', 'SALE_PAYMENT', 'WORK_COST']);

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

const paymentDateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const paymentBodySchema = z.object({
  amount: z.number().int().positive(),
  paidAt: paymentDateTimeSchema.optional(),
  method: z.string().trim().min(1).max(40).optional(),
  note: z.string().trim().min(1).max(500).optional(),
});

export const financeIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const receivablesQuerySchema = z
  .object({
    status: z.enum(['OPEN', 'PAID', 'OVERDUE', 'ALL']).default('OPEN'),
    clientId: z.string().min(1).optional(),
    clientName: z.string().trim().min(1).max(120).optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    // Só dígitos (até 10 caracteres), como em lib/pagination.
    limit: digitsQueryParam.pipe(z.number().int().min(1).max(200)).default(100),
    // Opcional: sem offset a resposta é a mesma de antes (primeiras `limit` linhas).
    offset: digitsQueryParam.pipe(z.number().int().min(0).max(MAX_OFFSET)).optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'] });

export const auditQuerySchema = z
  .object({
    action: z.string().trim().min(1).max(80).optional(),
    entityType: z.string().trim().min(1).max(80).optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'] });

export type PaymentInput = z.infer<typeof paymentBodySchema>;
export type FinanceIdParams = z.infer<typeof financeIdParamsSchema>;
export type ReceivablesQuery = z.infer<typeof receivablesQuerySchema>;
export type AuditQuery = z.infer<typeof auditQuerySchema>;

export interface FinancePaymentResponse {
  id: string;
  saleId: string;
  installmentId: string | null;
  amount: number;
  paidAt: string;
  method: string | null;
  note: string | null;
}

export interface ReceivableResponse {
  id: string;
  kind: 'INSTALLMENT' | 'SALE';
  saleId: string;
  quoteId: string;
  clientId: string;
  clientName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
}

export interface AuditEventResponse {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  actorUserId: string | null;
  createdAt: string;
}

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
