import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateExpenseInput, UpdateExpenseInput } from './expenses.types';
import { recordAuditEvent } from '../../lib/audit';
import { Page, pageArgs } from '../../lib/pagination';

export function listExpenses(organizationId: string, page?: Page | null) {
  return prisma.expense.findMany({ where: { isActive: true, organizationId }, ...pageArgs(page, { name: 'asc' as const }) });
}

export function countExpenses(organizationId: string) {
  return prisma.expense.count({ where: { isActive: true, organizationId } });
}

export function getExpense(id: string, organizationId: string) {
  return prisma.expense.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createExpense(data: CreateExpenseInput & { organizationId: string }, actorUserId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        name: data.name,
        amount: data.amount,
        isRecurring: data.isRecurring,
        dueDay: data.isRecurring ? data.dueDay : null,
        dueDate: data.isRecurring ? null : (data.dueDate ? new Date(data.dueDate) : null),
        category: data.category ?? null,
        endsAt: data.isRecurring && data.endsAt ? new Date(data.endsAt) : null,
        organizationId: data.organizationId,
      },
    });
    await recordAuditEvent(tx, {
      organizationId: data.organizationId,
      actorUserId,
      action: 'EXPENSE_CREATED',
      entityType: 'Expense',
      entityId: expense.id,
      metadata: { amount: expense.amount, isRecurring: expense.isRecurring },
    });
    return expense;
  });
}

export async function updateExpense(id: string, organizationId: string, data: UpdateExpenseInput, actorUserId?: string | null) {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.expense.findFirst({ where: { id, isActive: true, organizationId } });
      if (!current) return null;
      const dueDay = data.dueDay !== undefined ? data.dueDay : current.dueDay;
      const dueDate = data.dueDate !== undefined ? data.dueDate : current.dueDate;
      if ((current.isRecurring && (dueDay === null || dueDate !== null)) ||
          (!current.isRecurring && (dueDate === null || dueDay !== null || data.endsAt != null))) {
        throw Object.assign(new Error('O vencimento deve corresponder ao tipo da despesa.'), { statusCode: 400, code: 'VALIDATION_ERROR' });
      }
      const expense = await tx.expense.update({
        where: { id, isActive: true, organizationId },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.amount !== undefined && { amount: data.amount }),
          ...(data.dueDay !== undefined && { dueDay: data.dueDay }),
          ...(data.dueDate !== undefined && { dueDate: data.dueDate ? new Date(data.dueDate) : null }),
          ...(data.category !== undefined && { category: data.category }),
          ...(data.endsAt !== undefined && { endsAt: data.endsAt ? new Date(data.endsAt) : null }),
        },
      });
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'EXPENSE_UPDATED',
        entityType: 'Expense',
        entityId: expense.id,
        metadata: { amount: expense.amount },
      });
      return expense;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteExpense(id: string, organizationId: string, actorUserId?: string | null): Promise<boolean> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.expense.update({ where: { id, isActive: true, organizationId }, data: { isActive: false } });
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'EXPENSE_DEACTIVATED',
        entityType: 'Expense',
        entityId: id,
      });
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
