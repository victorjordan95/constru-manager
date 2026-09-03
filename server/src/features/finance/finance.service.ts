import { Prisma, TransactionType } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import type {
  CashTransactionInput,
  CashTransactionQuery,
  CashTransactionResponse,
  DREResponse,
} from './finance.types';

const MANUAL_TRANSACTION_ORIGIN = 'MANUAL';

type CashTransactionResponseSource = {
  id: string;
  type: TransactionType;
  amount: number;
  date: Date;
  origin: string;
  description: string | null;
  category: string | null;
  createdAt: Date;
};

type CashTransactionMutationResult<T> = T | { error: 'NOT_FOUND' | 'AUTOMATIC_TRANSACTION' };

function getUtcMonthRange(year: number, month: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

// ─── Pure helper ──────────────────────────────────────────────────────────────

export function computeBalance(
  openingBalance: number,
  transactions: Array<{ type: TransactionType; amount: number }>,
): number {
  return transactions.reduce(
    (sum, t) => (t.type === 'INCOME' ? sum + t.amount : sum - t.amount),
    openingBalance,
  );
}

export function toCashTransactionResponse(
  transaction: CashTransactionResponseSource,
): CashTransactionResponse {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount,
    date: transaction.date.toISOString().slice(0, 10),
    origin: transaction.origin,
    description: transaction.description,
    category: transaction.category,
    createdAt: transaction.createdAt.toISOString(),
    editable: transaction.origin === MANUAL_TRANSACTION_ORIGIN,
  };
}

// ─── Balance ──────────────────────────────────────────────────────────────────

export async function getOpeningBalance(organizationId: string): Promise<number> {
  const settings = await prisma.financeSettings.findUnique({ where: { organizationId } });
  return settings?.openingBalance ?? 0;
}

export async function updateOpeningBalance(openingBalance: number, organizationId: string): Promise<number> {
  const settings = await prisma.financeSettings.upsert({
    where: { organizationId },
    create: { organizationId, openingBalance },
    update: { openingBalance },
  });
  return settings.openingBalance;
}

// ─── Summary ──────────────────────────────────────────────────────────────────

export async function getFinanceSummary(month: number, year: number, organizationId: string) {
  const { start: monthStart, end: monthEnd } = getUtcMonthRange(year, month);

  const activeExpenses = await prisma.expense.findMany({ where: { isActive: true, organizationId } });
  for (const expense of activeExpenses) {
    if (expense.endsAt && expense.endsAt < monthStart) {
      await prisma.expense.update({ where: { id: expense.id, organizationId }, data: { isActive: false } });
      continue;
    }
    if (!expense.isRecurring) {
      if (!expense.dueDate) continue;
      const d = expense.dueDate;
      if (d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month) continue;
    }
    await prisma.expenseLog.upsert({
      where: { expenseId_month_year: { expenseId: expense.id, month, year } },
      create: { expenseId: expense.id, month, year, status: 'PENDING' },
      update: {},
    });
  }

  const openingBalance = await getOpeningBalance(organizationId);
  const allTransactions = await prisma.cashTransaction.findMany({
    where: {
      organizationId,
    },
    select: { type: true, amount: true },
  });
  const balance = computeBalance(openingBalance, allTransactions);

  const installments = await prisma.installment.findMany({
    where: { dueDate: { gte: monthStart, lt: monthEnd }, sale: { quote: { organizationId } } },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  const expenseLogs = await prisma.expenseLog.findMany({
    where: { month, year, expense: { organizationId, isActive: true } },
    include: { expense: { select: { name: true, category: true, dueDay: true, dueDate: true, isRecurring: true, amount: true } } },
    orderBy: [{ expense: { dueDay: { sort: 'asc', nulls: 'last' } } }],
  });

  const incoming = installments.filter((i) => i.status !== 'PAID').reduce((s, i) => s + i.amount, 0);
  const outgoing = expenseLogs.filter((l) => l.status === 'PENDING').reduce((s, l) => s + l.expense.amount, 0);

  const monthTransactions = await prisma.cashTransaction.findMany({
    where: {
      organizationId,
      date: { gte: monthStart, lt: monthEnd },
    },
    select: { type: true, amount: true },
  });
  const paidIncome = monthTransactions.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const paidExpense = monthTransactions.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const netProfit = paidIncome - paidExpense;

  return {
    balance,
    openingBalance,
    month,
    year,
    projected: { incoming, outgoing },
    realized: { netProfit },
    installments: installments.map((i) => ({
      id: i.id,
      dueDate: i.dueDate.toISOString().slice(0, 10),
      amount: i.amount,
      status: i.status,
      clientName: i.sale.quote.client.name,
      quoteId: i.sale.quote.id,
    })),
    expenseLogs: expenseLogs.map((l) => ({
      id: l.id,
      expenseName: l.expense.name,
      category: l.expense.category,
      dueDay: l.expense.dueDay ?? null,
      dueDate: l.expense.dueDate ? l.expense.dueDate.toISOString().slice(0, 10) : null,
      isRecurring: l.expense.isRecurring,
      amount: l.expense.amount,
      status: l.status,
    })),
  };
}

// ─── Pay installment ──────────────────────────────────────────────────────────

export async function payInstallment(id: string, organizationId: string) {
  const installment = await prisma.installment.findFirst({
    where: { id, sale: { quote: { organizationId } } },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
  });
  if (!installment) return { error: 'NOT_FOUND' as const };
  if (installment.status === 'PAID') return { error: 'ALREADY_PAID' as const };

  const now = new Date();
  const succeeded = await prisma.$transaction(async (tx) => {
    const updated = await tx.installment.updateMany({
      where: { id, sale: { quote: { organizationId } }, status: 'PENDING' },
      data: { status: 'PAID', paidAt: now },
    });
    if (updated.count !== 1) return false;

    await tx.cashTransaction.create({
      data: {
        organizationId,
        type: 'INCOME',
        amount: installment.amount,
        date: now,
        origin: 'INSTALLMENT',
        description: installment.sale.quote.client.name,
        installmentId: id,
      },
    });
    return true;
  });
  if (!succeeded) return { error: 'NOT_FOUND' as const };

  const updated = await prisma.installment.findFirst({
    where: { id, sale: { quote: { organizationId } } },
  });
  if (!updated) return { error: 'NOT_FOUND' as const };
  return { installment: updated };
}

// ─── Cashflow ─────────────────────────────────────────────────────────────────

export async function getCashflow(months: number, organizationId: string) {
  const now = new Date();
  const results: Array<{ month: number; year: number; income: number; expense: number }> = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const month = d.getUTCMonth() + 1;
    const year = d.getUTCFullYear();
    const { start, end } = getUtcMonthRange(year, month);

    const transactions = await prisma.cashTransaction.findMany({
      where: {
        organizationId,
        date: { gte: start, lt: end },
      },
      select: { type: true, amount: true },
    });

    const income = transactions.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
    results.push({ month, year, income, expense });
  }

  return results;
}

// ─── Overdue installments ─────────────────────────────────────────────────────

export async function getOverdueInstallments(organizationId: string) {
  const now = new Date();

  const installments = await prisma.installment.findMany({
    where: {
      status: 'PENDING',
      dueDate: { lt: now },
      sale: { quote: { organizationId } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return installments.map((inst) => ({
    id: inst.id,
    clientName: inst.sale.quote.client.name,
    amount: inst.amount,
    dueDate: inst.dueDate.toISOString().slice(0, 10),
    daysOverdue: Math.floor((now.getTime() - inst.dueDate.getTime()) / (1000 * 60 * 60 * 24)),
  }));
}

// ─── Upcoming installments ────────────────────────────────────────────────────

export async function getUpcomingInstallments(organizationId: string) {
  const now = new Date();
  const in15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

  const installments = await prisma.installment.findMany({
    where: {
      status: 'PENDING',
      dueDate: { gte: now, lte: in15Days },
      sale: { quote: { organizationId } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return installments.map((inst) => ({
    id: inst.id,
    clientName: inst.sale.quote.client.name,
    amount: inst.amount,
    dueDate: inst.dueDate.toISOString().slice(0, 10),
    daysUntilDue: Math.ceil((inst.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
  }));
}

// ─── Pay expense log ──────────────────────────────────────────────────────────

export async function payExpenseLog(id: string, organizationId: string) {
  const log = await prisma.expenseLog.findFirst({
    where: { id, expense: { organizationId } },
    include: { expense: { select: { name: true, amount: true, category: true } } },
  });
  if (!log) return { error: 'NOT_FOUND' as const };
  if (log.status === 'PAID') return { error: 'ALREADY_PAID' as const };

  const now = new Date();
  const succeeded = await prisma.$transaction(async (tx) => {
    const updated = await tx.expenseLog.updateMany({
      where: { id, expense: { organizationId }, status: 'PENDING' },
      data: { status: 'PAID', paidAt: now },
    });
    if (updated.count !== 1) return false;

    await tx.cashTransaction.create({
      data: {
        organizationId,
        type: 'EXPENSE',
        amount: log.expense.amount,
        date: now,
        origin: 'FIXED_EXPENSE',
        description: log.expense.name,
        category: log.expense.category ?? null,
        expenseLogId: id,
      },
    });
    return true;
  });
  if (!succeeded) return { error: 'NOT_FOUND' as const };

  const updated = await prisma.expenseLog.findFirst({
    where: { id, expense: { organizationId } },
  });
  if (!updated) return { error: 'NOT_FOUND' as const };
  return { log: updated };
}

// ─── Manual cash transactions ────────────────────────────────────────────────

export async function listCashTransactions(
  organizationId: string,
  query: CashTransactionQuery = {},
): Promise<CashTransactionResponse[]> {
  const dateFilter = query.from || query.to
    ? {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lt: addUtcDays(query.to, 1) } : {}),
      }
    : undefined;
  const where: Prisma.CashTransactionWhereInput = {
    organizationId,
    ...(dateFilter ? { date: dateFilter } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.origin ? { origin: query.origin } : {}),
  };

  const transactions = await prisma.cashTransaction.findMany({
    where,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      type: true,
      amount: true,
      date: true,
      origin: true,
      description: true,
      category: true,
      createdAt: true,
    },
  });

  return transactions.map(toCashTransactionResponse);
}

export async function createManualCashTransaction(
  input: CashTransactionInput,
  organizationId: string,
): Promise<CashTransactionResponse> {
  const transaction = await prisma.cashTransaction.create({
    data: {
      organizationId,
      type: input.type,
      amount: input.amount,
      date: input.date,
      origin: MANUAL_TRANSACTION_ORIGIN,
      description: input.description,
      category: input.category?.trim() || null,
    },
    select: {
      id: true,
      type: true,
      amount: true,
      date: true,
      origin: true,
      description: true,
      category: true,
      createdAt: true,
    },
  });

  return toCashTransactionResponse(transaction);
}

export async function updateManualCashTransaction(
  id: string,
  input: CashTransactionInput,
  organizationId: string,
): Promise<CashTransactionMutationResult<CashTransactionResponse>> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.cashTransaction.findFirst({
      where: { id, organizationId },
      select: { id: true, origin: true },
    });
    if (!existing) return { error: 'NOT_FOUND' };
    if (existing.origin !== MANUAL_TRANSACTION_ORIGIN) return { error: 'AUTOMATIC_TRANSACTION' };

    const result = await tx.cashTransaction.updateMany({
      where: { id, organizationId, origin: MANUAL_TRANSACTION_ORIGIN },
      data: {
        type: input.type,
        amount: input.amount,
        date: input.date,
        description: input.description,
        category: input.category?.trim() || null,
      },
    });
    if (result.count !== 1) return { error: 'NOT_FOUND' };

    const transaction = await tx.cashTransaction.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        type: true,
        amount: true,
        date: true,
        origin: true,
        description: true,
        category: true,
        createdAt: true,
      },
    });
    if (!transaction) return { error: 'NOT_FOUND' };

    return toCashTransactionResponse(transaction);
  });
}

export async function deleteManualCashTransaction(
  id: string,
  organizationId: string,
): Promise<CashTransactionMutationResult<{ success: true }>> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.cashTransaction.findFirst({
      where: { id, organizationId },
      select: { id: true, origin: true },
    });
    if (!existing) return { error: 'NOT_FOUND' };
    if (existing.origin !== MANUAL_TRANSACTION_ORIGIN) return { error: 'AUTOMATIC_TRANSACTION' };

    const result = await tx.cashTransaction.deleteMany({
      where: { id, organizationId, origin: MANUAL_TRANSACTION_ORIGIN },
    });
    if (result.count !== 1) return { error: 'NOT_FOUND' };

    return { success: true };
  });
}

// ─── DRE ──────────────────────────────────────────────────────────────────────

export async function getDRE(month: number, year: number, organizationId: string): Promise<DREResponse> {
  const { start: monthStart, end: monthEnd } = getUtcMonthRange(year, month);

  const activeExpenses = await prisma.expense.findMany({ where: { isActive: true, organizationId } });
  for (const expense of activeExpenses) {
    if (expense.endsAt && expense.endsAt < monthStart) {
      await prisma.expense.update({ where: { id: expense.id, organizationId }, data: { isActive: false } });
      continue;
    }
    if (!expense.isRecurring) {
      if (!expense.dueDate) continue;
      const d = expense.dueDate;
      if (d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month) continue;
    }
    await prisma.expenseLog.upsert({
      where: { expenseId_month_year: { expenseId: expense.id, month, year } },
      create: { expenseId: expense.id, month, year, status: 'PENDING' },
      update: {},
    });
  }

  const [installments, expenseLogs, incomeTransactions, expenseTransactions] = await Promise.all([
    prisma.installment.findMany({
      where: { dueDate: { gte: monthStart, lt: monthEnd }, status: { not: 'PAID' }, sale: { quote: { organizationId } } },
      select: { amount: true },
    }),
    prisma.expenseLog.findMany({
      where: { month, year, status: 'PENDING', expense: { organizationId, isActive: true } },
      include: { expense: { select: { amount: true, category: true } } },
    }),
    prisma.cashTransaction.findMany({
      where: {
        type: 'INCOME',
        organizationId,
        date: { gte: monthStart, lt: monthEnd },
      },
      select: { amount: true },
    }),
    prisma.cashTransaction.findMany({
      where: {
        type: 'EXPENSE',
        organizationId,
        date: { gte: monthStart, lt: monthEnd },
      },
      include: {
        expenseLog: { include: { expense: { select: { category: true } } } },
      },
    }),
  ]);

  const receitaPrevista  = installments.reduce((s, i) => s + i.amount, 0);
  const despesaPrevista  = expenseLogs.reduce((s, l) => s + l.expense.amount, 0);
  const receitaRealizada = incomeTransactions.reduce((s, t) => s + t.amount, 0);
  const despesaRealizada = expenseTransactions.reduce((s, t) => s + t.amount, 0);

  const prevMap = new Map<string | null, number>();
  for (const log of expenseLogs) {
    const cat = log.expense.category ?? null;
    prevMap.set(cat, (prevMap.get(cat) ?? 0) + log.expense.amount);
  }

  const realMap = new Map<string | null, number>();
  for (const tx of expenseTransactions) {
    const cat = tx.category ?? tx.expenseLog?.expense.category ?? null;
    realMap.set(cat, (realMap.get(cat) ?? 0) + tx.amount);
  }

  const allCategories = new Set([...prevMap.keys(), ...realMap.keys()]);
  const expensesByCategory = [...allCategories]
    .sort((a, b) => (a ?? '').localeCompare(b ?? ''))
    .map((category) => ({
      category,
      previsto:  prevMap.get(category)  ?? 0,
      realizado: realMap.get(category) ?? 0,
    }));

  return {
    month,
    year,
    receitaPrevista,
    receitaRealizada,
    despesaPrevista,
    despesaRealizada,
    resultadoPrevisto:  receitaPrevista  - despesaPrevista,
    resultadoRealizado: receitaRealizada - despesaRealizada,
    expensesByCategory,
  };
}
