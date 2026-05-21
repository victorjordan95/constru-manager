import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateExpenseInput, UpdateExpenseInput } from './expenses.types';

export function listExpenses(organizationId: string) {
  return prisma.expense.findMany({ where: { isActive: true, organizationId }, orderBy: { name: 'asc' } });
}

export function getExpense(id: string, organizationId: string) {
  return prisma.expense.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createExpense(data: CreateExpenseInput & { organizationId: string }) {
  return prisma.expense.create({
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
}

export async function updateExpense(id: string, organizationId: string, data: UpdateExpenseInput) {
  try {
    return await prisma.expense.update({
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
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteExpense(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.expense.update({ where: { id, isActive: true, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
