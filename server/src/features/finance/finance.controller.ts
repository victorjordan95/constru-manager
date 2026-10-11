import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  getOpeningBalance,
  updateOpeningBalance,
  getFinanceSummary,
  recordInstallmentPayment,
  recordSalePayment,
  getReceivables,
  getInstallmentReceivable,
  getReceivablePix,
  listAuditEvents,
  payInstallment,
  payExpenseLog,
  getCashflow,
  getOverdueInstallments,
  getUpcomingInstallments,
  getDRE,
  listCashTransactions,
  createManualCashTransaction,
  updateManualCashTransaction,
  deleteManualCashTransaction,
} from './finance.service';
import {
  summaryQuerySchema,
  updateBalanceSchema,
  cashflowQuerySchema,
  dreQuerySchema,
  cashTransactionBodySchema,
  cashTransactionQuerySchema,
  cashTransactionParamsSchema,
  paymentBodySchema,
  financeIdParamsSchema,
  receivablesQuerySchema,
  auditQuerySchema,
} from './finance.types';
import { AuthenticatedRequest } from '../auth/auth.types';

export async function handleGetBalance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const openingBalance = await getOpeningBalance(organizationId!);
    res.json({ openingBalance });
  } catch (err) { next(err); }
}

export async function handleUpdateBalance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const parsed = updateBalanceSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const openingBalance = await updateOpeningBalance(parsed.data.openingBalance, organizationId!, userId);
    res.json({ openingBalance });
  } catch (err) { next(err); }
}

export async function handleGetSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = summaryQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    const { month, year, ...filters } = parsed.data;
    const summary = await getFinanceSummary(month, year, organizationId!, filters);
    res.json(summary);
  } catch (err) { next(err); }
}

export async function handleGetCashflow(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = cashflowQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    const data = await getCashflow(parsed.data.months, organizationId!);
    res.json(data);
  } catch (err) { next(err); }
}

export async function handleGetOverdue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const data = await getOverdueInstallments(organizationId!);
    res.json(data);
  } catch (err) { next(err); }
}

export async function handlePayInstallment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const result = await payInstallment(req.params.id as string, organizationId!, userId);
    if ('error' in result) {
      if (result.error === 'NOT_FOUND') {
        res.status(404).json({ error: 'Installment not found', code: 'NOT_FOUND' });
      } else {
        res.status(400).json({ error: 'Installment already paid', code: 'ALREADY_PAID' });
      }
      return;
    }
    res.json(result.installment);
  } catch (err) { next(err); }
}

function paymentErrorStatus(error: string): number {
  if (error === 'NOT_FOUND') return 404;
  if (error === 'IDEMPOTENCY_CONFLICT') return 409;
  return 400;
}

function getIdempotencyKey(req: Request): string | null {
  const value = req.get('Idempotency-Key')?.trim() ?? '';
  return value && value.length <= 200 ? value : null;
}

export async function handleRecordInstallmentPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const params = financeIdParamsSchema.safeParse(req.params);
    const body = paymentBodySchema.safeParse(req.body);
    const idempotencyKey = getIdempotencyKey(req);
    if (!params.success || !body.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    if (!idempotencyKey) { res.status(400).json({ error: 'Idempotency-Key is required', code: 'IDEMPOTENCY_KEY_REQUIRED' }); return; }

    const result = await recordInstallmentPayment(params.data.id, organizationId!, { ...body.data, idempotencyKey }, userId);
    if ('error' in result) {
      res.status(paymentErrorStatus(result.error)).json({ error: result.error, code: result.error });
      return;
    }
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (err) { next(err); }
}

export async function handleRecordSalePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const params = financeIdParamsSchema.safeParse(req.params);
    const body = paymentBodySchema.safeParse(req.body);
    const idempotencyKey = getIdempotencyKey(req);
    if (!params.success || !body.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    if (!idempotencyKey) { res.status(400).json({ error: 'Idempotency-Key is required', code: 'IDEMPOTENCY_KEY_REQUIRED' }); return; }

    const result = await recordSalePayment(params.data.id, organizationId!, { ...body.data, idempotencyKey }, userId);
    if ('error' in result) {
      res.status(paymentErrorStatus(result.error)).json({ error: result.error, code: result.error });
      return;
    }
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (err) { next(err); }
}

export async function handleGetReceivables(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = receivablesQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    res.json(await getReceivables(organizationId!, parsed.data));
  } catch (err) { next(err); }
}

export async function handleGetInstallmentReceivable(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const org = (req as AuthenticatedRequest).user.organizationId
    if (!org) { res.status(403).json({ code: 'NO_ORGANIZATION' }); return }
    const id = req.params.id
    if (typeof id !== 'string' || id.length < 1 || id.length > 100) { res.status(400).json({ code: 'VALIDATION_ERROR' }); return }
    const row = await getInstallmentReceivable(org, id)
    if (!row) { res.status(404).json({ code: 'NOT_FOUND' }); return }
    res.set('Cache-Control', 'private, no-store').json(row)
  } catch (error) { next(error) }
}

export async function handleListAuditEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = auditQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    res.json(await listAuditEvents(organizationId!, parsed.data));
  } catch (err) { next(err); }
}

export async function handlePayExpenseLog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const result = await payExpenseLog(req.params.id as string, organizationId!, userId);
    if ('error' in result) {
      if (result.error === 'NOT_FOUND') {
        res.status(404).json({ error: 'Expense log not found', code: 'NOT_FOUND' });
      } else {
        res.status(400).json({ error: 'Expense log already paid', code: 'ALREADY_PAID' });
      }
      return;
    }
    res.json(result.log);
  } catch (err) { next(err); }
}

export async function handleGetUpcoming(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const data = await getUpcomingInstallments(organizationId!);
    res.json(data);
  } catch (err) { next(err); }
}

export async function handleGetDRE(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = dreQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    const data = await getDRE(parsed.data.month, parsed.data.year, organizationId!);
    res.json(data);
  } catch (err) { next(err); }
}

export async function handleListTransactions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = cashTransactionQuerySchema.safeParse(req.query);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid query params', code: 'VALIDATION_ERROR' }); return; }
    const transactions = await listCashTransactions(organizationId!, parsed.data);
    res.json(transactions);
  } catch (err) { next(err); }
}

export async function handleCreateTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const parsed = cashTransactionBodySchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const transaction = await createManualCashTransaction(parsed.data, organizationId!, userId);
    res.status(201).json(transaction);
  } catch (err) { next(err); }
}

export async function handleUpdateTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const params = cashTransactionParamsSchema.safeParse(req.params);
    const body = cashTransactionBodySchema.safeParse(req.body);
    if (!params.success || !body.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }

    const result = await updateManualCashTransaction(params.data.id, body.data, organizationId!, userId);
    if ('error' in result) {
      if (result.error === 'NOT_FOUND') {
        res.status(404).json({ error: 'Transaction not found', code: 'NOT_FOUND' });
      } else {
        res.status(400).json({ error: 'Automatic transactions cannot be modified manually', code: 'AUTOMATIC_TRANSACTION' });
      }
      return;
    }

    res.json(result);
  } catch (err) { next(err); }
}

export async function handleDeleteTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const params = cashTransactionParamsSchema.safeParse(req.params);
    if (!params.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }

    const result = await deleteManualCashTransaction(params.data.id, organizationId!, userId);
    if ('error' in result) {
      if (result.error === 'NOT_FOUND') {
        res.status(404).json({ error: 'Transaction not found', code: 'NOT_FOUND' });
      } else {
        res.status(400).json({ error: 'Automatic transactions cannot be modified manually', code: 'AUTOMATIC_TRANSACTION' });
      }
      return;
    }

    res.status(204).send();
  } catch (err) { next(err); }
}

const pixParamsSchema = z.object({ kind: z.enum(['sale', 'installment']), id: z.string().min(1) });

export async function handleGetReceivablePix(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = pixParamsSchema.safeParse(req.params);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid params', code: 'VALIDATION_ERROR' }); return; }
    const result = await getReceivablePix((req as AuthenticatedRequest).user.organizationId!, parsed.data.kind, parsed.data.id);
    if ('error' in result) { res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, code: result.error }); return; }
    res.json(result.pix);
  } catch (err) { next(err); }
}
