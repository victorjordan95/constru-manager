import { Request, Response, NextFunction } from 'express';
import { listExpenses, countExpenses, getExpense, createExpense, updateExpense, softDeleteExpense } from './expenses.service';
import { createExpenseSchema, updateExpenseSchema } from './expenses.types';
import { AuthenticatedRequest } from '../auth/auth.types';
import { sendList } from '../../lib/pagination';

export async function handleListExpenses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    await sendList(res, req.query, (page) => listExpenses(organizationId!, page), () => countExpenses(organizationId!));
  } catch (err) { next(err); }
}

export async function handleGetExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const expense = await getExpense(req.params.id as string, organizationId!);
    if (!expense) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.json(expense);
  } catch (err) { next(err); }
}

export async function handleCreateExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    res.status(201).json(await createExpense({ ...parsed.data, organizationId: organizationId! }, userId));
  } catch (err) { next(err); }
}

export async function handleUpdateExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const parsed = updateExpenseSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const result = await updateExpense(req.params.id as string, organizationId!, parsed.data, userId);
    if (!result) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.json(result);
  } catch (err) { next(err); }
}

export async function handleDeleteExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId, userId } = (req as AuthenticatedRequest).user;
    const ok = await softDeleteExpense(req.params.id as string, organizationId!, userId);
    if (!ok) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.status(204).send();
  } catch (err) { next(err); }
}
