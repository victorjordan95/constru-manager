import { Prisma, TransactionType } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import type {
  AuditEventResponse,
  AuditQuery,
  CashTransactionInput,
  CashTransactionQuery,
  CashTransactionResponse,
  DREResponse,
  FinancePaymentResponse,
  PaymentInput,
  ReceivableResponse,
  ReceivablesQuery,
  SummaryQuery,
} from './finance.types';
import { lockInstallmentForUpdate, lockSaleForUpdate } from './finance-lock';
import { recordAuditEvent } from '../../lib/audit';
import { businessDay, businessDayStart } from '../../lib/business-date';
import { buildPixPayload, pixConfigFrom, type PixConfig } from '../../lib/pix';

const MANUAL_TRANSACTION_ORIGIN = 'MANUAL';

type PaymentError = 'NOT_FOUND' | 'ALREADY_PAID' | 'PAYMENT_TOO_LARGE' | 'IDEMPOTENCY_CONFLICT';
type PaymentCommand = PaymentInput & { idempotencyKey?: string };

type PaymentResult = {
  replayed: boolean;
  payment: FinancePaymentResponse;
  sale: { id: string; total: number; paidAmount: number; remainingAmount: number };
  installment?: {
    id: string;
    amount: number;
    paidAmount: number;
    remainingAmount: number;
    dueDate: string;
    status: 'PENDING' | 'PAID' | 'OVERDUE';
    paidAt: string | null;
  };
} | { error: PaymentError };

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

type FinanceMonth = {
  month: number;
  year: number;
  start: Date;
};

function getMonthsInRange(start: Date, end: Date): FinanceMonth[] {
  const months: FinanceMonth[] = [];
  let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));

  while (cursor < end) {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth() + 1;
    months.push({ month, year, start: cursor });
    cursor = getUtcMonthRange(year, month).end;
  }

  return months;
}

function getExpenseLogReferenceDate(log: {
  month: number;
  year: number;
  expense: { isRecurring: boolean; dueDay: number | null; dueDate: Date | null };
}): Date | null {
  if (log.expense.isRecurring && log.expense.dueDay !== null) {
    return new Date(Date.UTC(log.year, log.month - 1, log.expense.dueDay));
  }
  return log.expense.dueDate;
}

// First month (UTC-midnight timestamp) a recurring expense counts. startsAt is a real
// instant, so its month is the São Paulo one: 22h30 on Dec 31 in Brasília starts in
// December. Exception: the 20261008120000 backfill wrote "month X" as X-01 00:00:00.000
// UTC; read that exact value as month X, not as 21h on the previous day.
function expenseStartMonth(startsAt: Date): number {
  const isLegacyMonthStart = startsAt.getUTCDate() === 1 && startsAt.getTime() % 86_400_000 === 0;
  const day = isLegacyMonthStart ? startsAt : businessDay(startsAt);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1);
}

// Creates missing PENDING logs for every month an active expense applies to.
// Read paths call this, so it must stay free of other side effects.
async function ensureExpenseLogs(organizationId: string, months: FinanceMonth[]): Promise<void> {
  if (months.length === 0) return;
  const expenses = await prisma.expense.findMany({ where: { isActive: true, organizationId } });
  const data = expenses.flatMap((expense) => months
    .filter((m) => {
      if (expense.endsAt && expense.endsAt < m.start) return false;
      if (expense.isRecurring) {
        return m.start.getTime() >= expenseStartMonth(expense.startsAt);
      }
      const d = expense.dueDate;
      return d !== null && d.getUTCFullYear() === m.year && d.getUTCMonth() + 1 === m.month;
    })
    .map((m) => ({ expenseId: expense.id, month: m.month, year: m.year, status: 'PENDING' as const })));
  if (data.length > 0) await prisma.expenseLog.createMany({ data, skipDuplicates: true });
}

function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function getInstallmentStatus(
  amount: number,
  paidAmount: number,
  dueDate: Date,
  now = new Date(),
): 'PENDING' | 'PAID' | 'OVERDUE' {
  if (paidAmount >= amount) return 'PAID';
  // Due dates are calendar days stored in UTC, not payment cutoff instants.
  return dueDate < businessDay(now) ? 'OVERDUE' : 'PENDING';
}

function isSummaryStatusVisible(
  status: 'PENDING' | 'PAID' | 'OVERDUE',
  filter: SummaryQuery['status'],
): boolean {
  if (!filter || filter === 'ALL') return true;
  if (filter === 'OPEN') return status !== 'PAID';
  return status === filter;
}

function getRemainingAmount(amount: number, paidAmount: number): number {
  return Math.max(amount - paidAmount, 0);
}

function toPaymentResponse(payment: {
  id: string;
  saleId: string;
  installmentId: string | null;
  amount: number;
  paidAt: Date;
  method: string | null;
  note: string | null;
}): FinancePaymentResponse {
  return {
    id: payment.id,
    saleId: payment.saleId,
    installmentId: payment.installmentId,
    amount: payment.amount,
    paidAt: payment.paidAt.toISOString(),
    method: payment.method,
    note: payment.note,
  };
}

function toInstallmentPaymentView(installment: {
  id: string;
  amount: number;
  paidAmount: number;
  dueDate: Date;
  paidAt: Date | null;
}, now = new Date()) {
  return {
    id: installment.id,
    amount: installment.amount,
    paidAmount: installment.paidAmount,
    remainingAmount: getRemainingAmount(installment.amount, installment.paidAmount),
    dueDate: installment.dueDate.toISOString().slice(0, 10),
    status: getInstallmentStatus(installment.amount, installment.paidAmount, installment.dueDate, now),
    paidAt: installment.paidAt?.toISOString() ?? null,
  };
}

function toSalePaymentView(sale: { id: string; total: number; paidAmount: number }) {
  return {
    id: sale.id,
    total: sale.total,
    paidAmount: sale.paidAmount,
    remainingAmount: getRemainingAmount(sale.total, sale.paidAmount),
  };
}

function isSamePaymentRequest(
  payment: { saleId: string; installmentId: string | null; amount: number },
  saleId: string,
  installmentId: string | null,
  amount: number,
): boolean {
  return payment.saleId === saleId && payment.installmentId === installmentId && payment.amount === amount;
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

async function sumCashByType(where: Prisma.CashTransactionWhereInput) {
  const rows = await prisma.cashTransaction.groupBy({ by: ['type'], where, _sum: { amount: true } });
  return rows.map((row) => ({ type: row.type, amount: row._sum.amount ?? 0 }));
}

// ─── Balance ──────────────────────────────────────────────────────────────────

export async function getOpeningBalance(organizationId: string): Promise<number> {
  const settings = await prisma.financeSettings.findUnique({ where: { organizationId } });
  return settings?.openingBalance ?? 0;
}

export async function updateOpeningBalance(
  openingBalance: number,
  organizationId: string,
  actorUserId?: string | null,
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const settings = await tx.financeSettings.upsert({
      where: { organizationId },
      create: { organizationId, openingBalance },
      update: { openingBalance },
    });
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'OPENING_BALANCE_UPDATED',
      entityType: 'FinanceSettings',
      entityId: settings.id,
      metadata: { openingBalance },
    });
    return settings.openingBalance;
  });
}

/** Valor previsto de uma despesa do mês: o valor pago, se já foi paga; senão o valor atual. */
export function forecastExpenseAmount(log: { status: string; amount: number | null; expense: { amount: number } }): number {
  return log.status === 'PAID' ? log.amount ?? log.expense.amount : log.expense.amount;
}

// ─── Summary ──────────────────────────────────────────────────────────────────

type SaleMetricsFilters = {
  clientId?: string;
  status?: SummaryQuery['status'];
  explicitPeriod: boolean;
  periodStart: Date;
  periodEnd: Date;
  /** businessDay(now): parcela vencida = não quitada e dueDate < today (igual a getInstallmentStatus). */
  today: Date;
};

/**
 * Métricas de vendas do resumo somadas no banco, em uma única consulta.
 * Antes: carregava todas as vendas e todas as parcelas da organização e somava
 * em memória. As regras são as mesmas; valores são inteiros (centavos), então
 * a soma no SQL é exata.
 */
export async function sumSaleMetrics(organizationId: string, f: SaleMetricsFilters) {
  const status = f.status ?? 'ALL';
  // Colunas são timestamp sem fuso gravadas em UTC: comparar com texto UTC evita depender do TimeZone da sessão.
  const ts = (d: Date) => d.toISOString().replace('Z', '');
  const periodStart = ts(f.periodStart);
  const periodEnd = ts(f.periodEnd);
  // Sale.createdAt é um instante real; o período é de dias de negócio (São Paulo).
  // Uma venda às 22h30 do último dia do mês em Brasília pertence a esse mês.
  const createdStart = ts(businessDayStart(f.periodStart));
  const createdEnd = ts(businessDayStart(f.periodEnd));
  const today = ts(f.today);
  const [row] = await prisma.$queryRaw<Array<{ sold: bigint; receivable: bigint; overdue: bigint; paidThisMonth: bigint }>>`
    WITH scoped AS (
      -- LATERAL: parte dos orçamentos da org e acha a venda pelo índice único de quoteId.
      SELECT s.id, s.total, s."paidAmount", s."createdAt"
      FROM "Quote" q
      CROSS JOIN LATERAL (
        SELECT id, total, "paidAmount", "createdAt" FROM "Sale" WHERE "quoteId" = q.id
      ) s
      WHERE q."organizationId" = ${organizationId}
        AND (${f.clientId ?? null}::text IS NULL OR q."clientId" = ${f.clientId ?? null}::text)
        AND (NOT ${f.explicitPeriod} OR (s."createdAt" >= ${createdStart}::timestamp AND s."createdAt" < ${createdEnd}::timestamp))
    ),
    filtered AS (
      SELECT * FROM scoped s
      WHERE CASE ${status}::text
        WHEN 'ALL' THEN true
        WHEN 'PAID' THEN s."paidAmount" >= s.total
        WHEN 'OPEN' THEN s."paidAmount" < s.total
        ELSE EXISTS (
          SELECT 1 FROM "Installment" i
          WHERE i."saleId" = s.id AND i."paidAmount" < i.amount AND i."dueDate" < ${today}::timestamp
        )
      END
    )
    SELECT
      COALESCE((SELECT SUM(total) FROM filtered WHERE "createdAt" >= ${createdStart}::timestamp AND "createdAt" < ${createdEnd}::timestamp), 0)::bigint AS sold,
      COALESCE((SELECT SUM(GREATEST(total - "paidAmount", 0)) FROM filtered), 0)::bigint AS receivable,
      -- LATERAL por venda: usa o índice (saleId, dueDate) em vez de ler todas as parcelas.
      COALESCE((
        SELECT SUM(late.amount)
        FROM filtered fs
        CROSS JOIN LATERAL (
          SELECT SUM(i.amount - i."paidAmount") AS amount
          FROM "Installment" i
          WHERE i."saleId" = fs.id
            AND i."paidAmount" < i.amount
            AND i."dueDate" < ${today}::timestamp
            AND (NOT ${f.explicitPeriod} OR (i."dueDate" >= ${periodStart}::timestamp AND i."dueDate" < ${periodEnd}::timestamp))
        ) late
      ), 0)::bigint AS overdue,
      COALESCE((
        SELECT SUM(p.amount)
        FROM "SalePayment" p
        JOIN filtered fs ON fs.id = p."saleId"
        WHERE p."organizationId" = ${organizationId}
          AND p."paidAt" >= ${periodStart}::timestamp AND p."paidAt" < ${periodEnd}::timestamp
      ), 0)::bigint AS "paidThisMonth"
  `;
  return {
    sold: Number(row.sold),
    receivable: Number(row.receivable),
    overdue: Number(row.overdue),
    paidThisMonth: Number(row.paidThisMonth),
  };
}

export async function getFinanceSummary(
  month: number,
  year: number,
  organizationId: string,
  filters: Pick<SummaryQuery, 'from' | 'to' | 'clientId' | 'status'> = {},
) {
  const { start: monthStart, end: monthEnd } = getUtcMonthRange(year, month);
  const periodStart = filters.from ?? monthStart;
  const periodEnd = filters.to ? addUtcDays(filters.to, 1) : monthEnd;
  const expenseMonths = getMonthsInRange(periodStart, periodEnd);

  await ensureExpenseLogs(organizationId, expenseMonths);

  const openingBalance = await getOpeningBalance(organizationId);
  const balance = computeBalance(openingBalance, await sumCashByType({ organizationId }));

  const installments = await prisma.installment.findMany({
    where: {
      dueDate: { gte: periodStart, lt: periodEnd },
      sale: { quote: { organizationId, ...(filters.clientId ? { clientId: filters.clientId } : {}) } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  const expenseLogs = expenseMonths.length === 0
    ? []
    : await prisma.expenseLog.findMany({
      where: {
        expense: { organizationId, isActive: true },
        OR: expenseMonths.map((expenseMonth) => ({ month: expenseMonth.month, year: expenseMonth.year })),
      },
      include: { expense: { select: { name: true, category: true, dueDay: true, dueDate: true, isRecurring: true, amount: true } } },
      orderBy: [{ year: 'asc' }, { month: 'asc' }, { expense: { dueDay: { sort: 'asc', nulls: 'last' } } }],
    });

  const visibleExpenseLogs = expenseLogs.filter((log) => {
    if (!filters.from && !filters.to) return true;
    const referenceDate = getExpenseLogReferenceDate(log);
    return referenceDate !== null && referenceDate >= periodStart && referenceDate < periodEnd;
  });

  const now = new Date();
  const visibleInstallments = installments.filter((installment) => {
    const status = getInstallmentStatus(installment.amount, installment.paidAmount, installment.dueDate, now);
    return isSummaryStatusVisible(status, filters.status);
  });
  const incoming = visibleInstallments.reduce((s, i) => s + getRemainingAmount(i.amount, i.paidAmount), 0);
  const outgoing = visibleExpenseLogs.filter((l) => l.status === 'PENDING').reduce((s, l) => s + l.expense.amount, 0);
  // Despesas previstas do período, pagas ou não: pagar uma conta não pode mudar
  // o lucro estimado. `outgoing` continua sendo só o que ainda falta pagar.
  const expensesForecast = visibleExpenseLogs.reduce((s, l) => s + forecastExpenseAmount(l), 0);

  const monthTotals = await sumCashByType({ organizationId, date: { gte: periodStart, lt: periodEnd } });
  const paidIncome = monthTotals.find((t) => t.type === 'INCOME')?.amount ?? 0;
  const paidExpense = monthTotals.find((t) => t.type === 'EXPENSE')?.amount ?? 0;
  const netProfit = paidIncome - paidExpense;

  const { sold, receivable, overdue, paidThisMonth } = await sumSaleMetrics(organizationId, {
    clientId: filters.clientId,
    status: filters.status,
    explicitPeriod: Boolean(filters.from || filters.to),
    periodStart,
    periodEnd,
    today: businessDay(now),
  });

  return {
    balance,
    openingBalance,
    month,
    year,
    projected: { incoming, outgoing },
    realized: { netProfit },
    metrics: {
      sold,
      received: paidThisMonth,
      toReceive: receivable,
      overdue,
      expensesProjected: expensesForecast,
      expensesRealized: paidExpense,
      estimatedProfit: sold - expensesForecast,
      // Kept as aliases for consumers already using the first Fase 3 draft.
      receivable,
      paidThisMonth,
    },
    installments: visibleInstallments.map((i) => ({
      id: i.id,
      dueDate: i.dueDate.toISOString().slice(0, 10),
      amount: i.amount,
      paidAmount: i.paidAmount,
      remainingAmount: getRemainingAmount(i.amount, i.paidAmount),
      status: getInstallmentStatus(i.amount, i.paidAmount, i.dueDate, now),
      clientName: i.sale.quote.client.name,
      quoteId: i.sale.quote.id,
    })),
    expenseLogs: visibleExpenseLogs.map((l) => ({
      id: l.id,
      expenseName: l.expense.name,
      category: l.expense.category,
      dueDay: l.expense.dueDay ?? null,
      dueDate: l.expense.dueDate ? l.expense.dueDate.toISOString().slice(0, 10) : null,
      isRecurring: l.expense.isRecurring,
      amount: l.amount ?? l.expense.amount,
      status: l.status,
    })),
  };
}

// ─── Pay installment ──────────────────────────────────────────────────────────

function buildInstallmentPaymentResult(
  payment: {
    id: string;
    saleId: string;
    installmentId: string | null;
    amount: number;
    paidAt: Date;
    method: string | null;
    note: string | null;
  },
  sale: { id: string; total: number; paidAmount: number },
  installment: {
    id: string;
    amount: number;
    paidAmount: number;
    dueDate: Date;
    paidAt: Date | null;
  },
  replayed: boolean,
): PaymentResult {
  return {
    replayed,
    payment: toPaymentResponse(payment),
    sale: toSalePaymentView(sale),
    installment: toInstallmentPaymentView(installment),
  };
}

function buildSalePaymentResult(
  payment: {
    id: string;
    saleId: string;
    installmentId: string | null;
    amount: number;
    paidAt: Date;
    method: string | null;
    note: string | null;
  },
  sale: { id: string; total: number; paidAmount: number },
  replayed: boolean,
): PaymentResult {
  return {
    replayed,
    payment: toPaymentResponse(payment),
    sale: toSalePaymentView(sale),
  };
}

type PaymentOptions = {
  legacyInstallmentLink?: boolean;
};

async function resolveInstallmentPaymentReplay(
  payment: {
    id: string;
    saleId: string;
    installmentId: string | null;
    amount: number;
    paidAt: Date;
    method: string | null;
    note: string | null;
  },
  installmentId: string,
  organizationId: string,
  input: PaymentCommand,
): Promise<PaymentResult> {
  const installment = await prisma.installment.findFirst({
    where: { id: installmentId, sale: { quote: { organizationId } } },
    include: { sale: { select: { id: true, total: true, paidAmount: true } } },
  });
  if (!installment) return { error: 'NOT_FOUND' };
  if (!isSamePaymentRequest(payment, installment.saleId, installmentId, input.amount)) {
    return { error: 'IDEMPOTENCY_CONFLICT' };
  }
  return buildInstallmentPaymentResult(payment, installment.sale, installment, true);
}

export async function recordInstallmentPayment(
  id: string,
  organizationId: string,
  input: PaymentCommand,
  actorUserId?: string | null,
  options: PaymentOptions = {},
): Promise<PaymentResult> {
  const idempotencyKey = input.idempotencyKey;
  try {
    return await prisma.$transaction(async (tx) => {
      const target = await tx.installment.findFirst({
        where: { id, sale: { quote: { organizationId } } },
        select: { id: true, saleId: true },
      });
      if (!target) return { error: 'NOT_FOUND' as const };

      // Every payment path serializes on the sale row. This prevents a
      // sale-level payment and a different installment payment from both
      // spending the same remaining balance concurrently.
      if (!(await lockSaleForUpdate(tx, target.saleId, organizationId))) return { error: 'NOT_FOUND' as const };
      if (!(await lockInstallmentForUpdate(tx, id, organizationId))) return { error: 'NOT_FOUND' as const };
      const installment = await tx.installment.findFirst({
        where: { id, sale: { quote: { organizationId } } },
        include: {
          sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
        },
      });
      if (!installment) return { error: 'NOT_FOUND' as const };

      const existing = idempotencyKey
        ? await tx.salePayment.findUnique({
            where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
            select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
          })
        : null;
      if (existing) {
        if (!isSamePaymentRequest(existing, installment.sale.id, id, input.amount)) return { error: 'IDEMPOTENCY_CONFLICT' as const };
        return buildInstallmentPaymentResult(existing, installment.sale, installment, true);
      }

      const remainingAmount = getRemainingAmount(installment.amount, installment.paidAmount);
      if (remainingAmount === 0) return { error: 'ALREADY_PAID' as const };
      if (input.amount > remainingAmount || input.amount > getRemainingAmount(installment.sale.total, installment.sale.paidAmount)) {
        return { error: 'PAYMENT_TOO_LARGE' as const };
      }

      const paidAt = businessDay(input.paidAt);
      const payment = await tx.salePayment.create({
        data: {
          organizationId,
          saleId: installment.sale.id,
          installmentId: id,
          amount: input.amount,
          paidAt,
          method: input.method ?? null,
          note: input.note ?? null,
          idempotencyKey: idempotencyKey ?? null,
          createdById: actorUserId ?? null,
        },
        select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
      });
      await tx.cashTransaction.create({
        data: {
          organizationId,
          type: 'INCOME',
          amount: input.amount,
          date: paidAt,
          origin: options.legacyInstallmentLink ? 'INSTALLMENT' : 'SALE_PAYMENT',
          description: installment.sale.quote.client.name,
          ...(options.legacyInstallmentLink ? { installmentId: id } : {}),
          salePaymentId: payment.id,
        },
      });

      const updatedInstallment = await tx.installment.update({
        where: { id },
        data: {
          paidAmount: { increment: input.amount },
          status: getInstallmentStatus(installment.amount, installment.paidAmount + input.amount, installment.dueDate, paidAt),
          paidAt: installment.paidAmount + input.amount >= installment.amount ? paidAt : null,
        },
      });
      const updatedSale = await tx.sale.update({
        where: { id: installment.sale.id },
        data: { paidAmount: { increment: input.amount } },
      });
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'SALE_PAYMENT_RECORDED',
        entityType: 'SalePayment',
        entityId: payment.id,
        metadata: { saleId: installment.sale.id, installmentId: id, amount: input.amount },
      });
      return buildInstallmentPaymentResult(payment, updatedSale, updatedInstallment, false);
    });
  } catch (error) {
    if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.salePayment.findUnique({
        where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
        select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
      });
      if (existing) return resolveInstallmentPaymentReplay(existing, id, organizationId, input);
    }
    throw error;
  }
}

export async function recordSalePayment(
  saleId: string,
  organizationId: string,
  input: PaymentCommand,
  actorUserId?: string | null,
): Promise<PaymentResult> {
  const idempotencyKey = input.idempotencyKey;
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await lockSaleForUpdate(tx, saleId, organizationId))) return { error: 'NOT_FOUND' as const };
      const sale = await tx.sale.findFirst({
        where: { id: saleId, quote: { organizationId } },
        include: {
          quote: { include: { client: { select: { name: true } } } },
          payments: { select: { amount: true, installmentId: true } },
        },
      });
      if (!sale) return { error: 'NOT_FOUND' as const };

      const existing = idempotencyKey
        ? await tx.salePayment.findUnique({
            where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
            select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
          })
        : null;
      if (existing) {
        if (!isSamePaymentRequest(existing, saleId, null, input.amount)) return { error: 'IDEMPOTENCY_CONFLICT' as const };
        return buildSalePaymentResult(existing, sale, true);
      }

      const saleLevelAmount = sale.paymentType === 'INSTALLMENTS' ? sale.downPayment : sale.total;
      const saleLevelPaid = sale.payments
        .filter((payment) => payment.installmentId === null)
        .reduce((sum, payment) => sum + payment.amount, 0);
      const remainingAmount = getRemainingAmount(saleLevelAmount, saleLevelPaid);
      if (remainingAmount === 0) return { error: 'ALREADY_PAID' as const };
      if (input.amount > remainingAmount) return { error: 'PAYMENT_TOO_LARGE' as const };

      const paidAt = businessDay(input.paidAt);
      const payment = await tx.salePayment.create({
        data: {
          organizationId,
          saleId,
          amount: input.amount,
          paidAt,
          method: input.method ?? null,
          note: input.note ?? null,
          idempotencyKey: idempotencyKey ?? null,
          createdById: actorUserId ?? null,
        },
        select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
      });
      await tx.cashTransaction.create({
        data: {
          organizationId,
          type: 'INCOME',
          amount: input.amount,
          date: paidAt,
          origin: 'SALE_PAYMENT',
          description: sale.quote.client.name,
          salePaymentId: payment.id,
        },
      });
      const updatedSale = await tx.sale.update({
        where: { id: saleId },
        data: { paidAmount: { increment: input.amount } },
      });
      await recordAuditEvent(tx, {
        organizationId,
        actorUserId,
        action: 'SALE_PAYMENT_RECORDED',
        entityType: 'SalePayment',
        entityId: payment.id,
        metadata: { saleId, amount: input.amount },
      });
      return buildSalePaymentResult(payment, updatedSale, false);
    });
  } catch (error) {
    if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.salePayment.findUnique({
        where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } },
        select: { id: true, saleId: true, installmentId: true, amount: true, paidAt: true, method: true, note: true },
      });
      if (existing) {
        if (!isSamePaymentRequest(existing, saleId, null, input.amount)) return { error: 'IDEMPOTENCY_CONFLICT' };
        const sale = await prisma.sale.findFirst({ where: { id: saleId, quote: { organizationId } } });
        if (!sale) return { error: 'NOT_FOUND' };
        return buildSalePaymentResult(existing, sale, true);
      }
    }
    throw error;
  }
}

export async function payInstallment(id: string, organizationId: string, actorUserId?: string | null) {
  const installment = await prisma.installment.findFirst({
    where: { id, sale: { quote: { organizationId } } },
  });
  if (!installment) return { error: 'NOT_FOUND' as const };
  const remainingAmount = getRemainingAmount(installment.amount, installment.paidAmount);
  if (remainingAmount === 0) return { error: 'ALREADY_PAID' as const };

  const result = await recordInstallmentPayment(
    id,
    organizationId,
    { amount: remainingAmount, idempotencyKey: `legacy-installment:${id}` },
    actorUserId,
    { legacyInstallmentLink: true },
  );
  if ('error' in result) return result;
  if (result.replayed) return { error: 'ALREADY_PAID' as const };

  const updated = await prisma.installment.findFirst({ where: { id, sale: { quote: { organizationId } } } });
  if (!updated) return { error: 'NOT_FOUND' as const };
  return { installment: updated };
}

const saleReceivablesInclude = {
  quote: { select: { id: true, clientId: true, client: { select: { name: true } } } },
  installments: { orderBy: { dueDate: 'asc' } },
  payments: { select: { amount: true, installmentId: true } },
} satisfies Prisma.SaleInclude;
export type SaleForReceivables = Prisma.SaleGetPayload<{ include: typeof saleReceivablesInclude }>;

export function buildSaleReceivables(sale: SaleForReceivables, now: Date): Array<{ data: ReceivableResponse; referenceDate: Date }> {
  const rows: Array<{ data: ReceivableResponse; referenceDate: Date }> = [];
  const saleLevelPaid = sale.payments
    .filter((payment) => payment.installmentId === null)
    .reduce((sum, payment) => sum + payment.amount, 0);
  const saleLevelAmount = sale.installments.length > 0 ? sale.downPayment : sale.total;
  if (saleLevelAmount > 0) {
    const paidAmount = sale.installments.length > 0 ? saleLevelPaid : sale.paidAmount;
    const remainingAmount = getRemainingAmount(saleLevelAmount, paidAmount);
    const status = remainingAmount === 0 ? 'PAID' : 'PENDING';
    rows.push({
      referenceDate: sale.createdAt,
      data: {
        id: sale.id,
        kind: 'SALE',
        saleId: sale.id,
        quoteId: sale.quote.id,
        clientId: sale.quote.clientId,
        clientName: sale.quote.client.name,
        amount: saleLevelAmount,
        paidAmount,
        remainingAmount,
        dueDate: null,
        status,
      },
    });
  }

  for (const installment of sale.installments) {
    rows.push({
      referenceDate: installment.dueDate,
      data: {
        id: installment.id,
        kind: 'INSTALLMENT',
        saleId: sale.id,
        quoteId: sale.quote.id,
        clientId: sale.quote.clientId,
        clientName: sale.quote.client.name,
        amount: installment.amount,
        paidAmount: installment.paidAmount,
        remainingAmount: getRemainingAmount(installment.amount, installment.paidAmount),
        dueDate: installment.dueDate.toISOString().slice(0, 10),
        status: getInstallmentStatus(installment.amount, installment.paidAmount, installment.dueDate, now),
      },
    });
  }
  return rows;
}

export function loadSaleForReceivables(where: Prisma.SaleWhereInput) {
  return prisma.sale.findFirst({ where, include: saleReceivablesInclude });
}

export async function getInstallmentReceivable(organizationId: string, id: string): Promise<ReceivableResponse | null> {
  const sale = await loadSaleForReceivables({ quote: { organizationId }, installments: { some: { id } } })
  return sale ? buildSaleReceivables(sale, new Date()).find(row => row.data.kind === 'INSTALLMENT' && row.data.id === id)?.data ?? null : null
}

export async function getReceivables(
  organizationId: string,
  query: ReceivablesQuery = { status: 'OPEN', limit: 100 },
): Promise<ReceivableResponse[]> {
  // Uma venda gera no máx. 1 linha "SALE" (data = createdAt) + 1 linha por parcela
  // (data = dueDate da parcela) — ver buildSaleReceivables. Pré-filtrar por essa
  // união é seguro (nunca exclui uma venda que poderia gerar linha no período) e
  // evita trazer do banco todo o histórico de vendas da organização quando a tela
  // já pede um recorte de datas.
  const dateFilter = query.from || query.to
    ? {
        OR: [
          {
            createdAt: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lt: addUtcDays(query.to, 1) } : {}),
            },
          },
          {
            installments: {
              some: {
                dueDate: {
                  ...(query.from ? { gte: query.from } : {}),
                  ...(query.to ? { lt: addUtcDays(query.to, 1) } : {}),
                },
              },
            },
          },
        ],
      }
    : {};
  const sales = await prisma.sale.findMany({
    where: {
      quote: {
        organizationId,
        ...(query.clientId ? { clientId: query.clientId } : {}),
        ...(query.clientName ? { client: { name: { contains: query.clientName, mode: 'insensitive' } } } : {}),
      },
      ...dateFilter,
    },
    include: saleReceivablesInclude,
    orderBy: { createdAt: 'asc' },
  });
  const now = new Date();
  const rows: Array<{ data: ReceivableResponse; referenceDate: Date }> = [];
  for (const sale of sales) rows.push(...buildSaleReceivables(sale, now));

  const filtered = rows.filter((row) => {
    if (query.status === 'OPEN' && row.data.status === 'PAID') return false;
    if (query.status !== 'ALL' && query.status !== 'OPEN' && row.data.status !== query.status) return false;
    if (query.from && row.referenceDate < query.from) return false;
    if (query.to && row.referenceDate >= addUtcDays(query.to, 1)) return false;
    return true;
  });
  filtered.sort((left, right) => {
    if (!left.data.dueDate && !right.data.dueDate) return left.data.clientName.localeCompare(right.data.clientName);
    if (!left.data.dueDate) return 1;
    if (!right.data.dueDate) return -1;
    return left.data.dueDate.localeCompare(right.data.dueDate);
  });
  const offset = query.offset ?? 0;
  return filtered.slice(offset, offset + query.limit).map((row) => row.data);
}

export async function listAuditEvents(
  organizationId: string,
  query: AuditQuery = { limit: 100 },
): Promise<AuditEventResponse[]> {
  const dateFilter = query.from || query.to
    ? {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lt: addUtcDays(query.to, 1) } : {}),
      }
    : undefined;
  const events = await prisma.auditEvent.findMany({
    where: {
      organizationId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: query.limit,
    select: { id: true, action: true, entityType: true, entityId: true, metadata: true, actorUserId: true, createdAt: true },
  });
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    metadata: event.metadata,
    actorUserId: event.actorUserId,
    createdAt: event.createdAt.toISOString(),
  }));
}

// ─── Cashflow ─────────────────────────────────────────────────────────────────

export async function getCashflow(months: number, organizationId: string) {
  const today = businessDay();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (months - 1), 1));
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
  const transactions = await prisma.cashTransaction.findMany({
    where: { organizationId, date: { gte: start, lt: end } },
    select: { type: true, amount: true, date: true },
  });

  return getMonthsInRange(start, end).map(({ month, year }) => {
    const inMonth = transactions.filter((t) => t.date.getUTCFullYear() === year && t.date.getUTCMonth() + 1 === month);
    return {
      month,
      year,
      income: inMonth.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0),
      expense: inMonth.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0),
    };
  });
}

// ─── Overdue installments ─────────────────────────────────────────────────────

export async function getOverdueInstallments(organizationId: string) {
  const now = new Date();
  const today = businessDay(now);

  const installments = await prisma.installment.findMany({
    where: {
      dueDate: { lt: today },
      sale: { quote: { organizationId } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return installments
    .filter((inst) => getInstallmentStatus(inst.amount, inst.paidAmount, inst.dueDate, now) === 'OVERDUE')
    .map((inst) => ({
    id: inst.id,
    clientName: inst.sale.quote.client.name,
    amount: getRemainingAmount(inst.amount, inst.paidAmount),
    dueDate: inst.dueDate.toISOString().slice(0, 10),
    daysOverdue: Math.round((today.getTime() - inst.dueDate.getTime()) / (1000 * 60 * 60 * 24)),
    }));
}

// ─── Upcoming installments ────────────────────────────────────────────────────

export async function getUpcomingInstallments(organizationId: string) {
  const now = new Date();
  const today = businessDay(now);
  const in15Days = addUtcDays(today, 15);

  const installments = await prisma.installment.findMany({
    where: {
      dueDate: { gte: today, lte: in15Days },
      sale: { quote: { organizationId } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return installments
    .filter((inst) => getInstallmentStatus(inst.amount, inst.paidAmount, inst.dueDate, now) === 'PENDING')
    .map((inst) => ({
    id: inst.id,
    clientName: inst.sale.quote.client.name,
    amount: getRemainingAmount(inst.amount, inst.paidAmount),
    dueDate: inst.dueDate.toISOString().slice(0, 10),
    daysUntilDue: Math.round((inst.dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
    }));
}

// ─── Pay expense log ──────────────────────────────────────────────────────────

export async function payExpenseLog(id: string, organizationId: string, actorUserId?: string | null) {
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
      data: { status: 'PAID', paidAt: now, amount: log.expense.amount },
    });
    if (updated.count !== 1) return false;

    await tx.cashTransaction.create({
      data: {
        organizationId,
        type: 'EXPENSE',
        amount: log.expense.amount,
        date: businessDay(now),
        origin: 'FIXED_EXPENSE',
        description: log.expense.name,
        category: log.expense.category ?? null,
        expenseLogId: id,
      },
    });
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'EXPENSE_LOG_PAID',
      entityType: 'ExpenseLog',
      entityId: id,
      metadata: { amount: log.expense.amount, expenseId: log.expenseId },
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
  actorUserId?: string | null,
): Promise<CashTransactionResponse> {
  const transaction = await prisma.$transaction(async (tx) => {
    const created = await tx.cashTransaction.create({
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
    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'MANUAL_CASH_CREATED',
      entityType: 'CashTransaction',
      entityId: created.id,
      metadata: { type: input.type, amount: input.amount },
    });
    return created;
  });

  return toCashTransactionResponse(transaction);
}

export async function updateManualCashTransaction(
  id: string,
  input: CashTransactionInput,
  organizationId: string,
  actorUserId?: string | null,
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

    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'MANUAL_CASH_UPDATED',
      entityType: 'CashTransaction',
      entityId: id,
      metadata: { type: input.type, amount: input.amount },
    });

    return toCashTransactionResponse(transaction);
  });
}

export async function deleteManualCashTransaction(
  id: string,
  organizationId: string,
  actorUserId?: string | null,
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

    await recordAuditEvent(tx, {
      organizationId,
      actorUserId,
      action: 'MANUAL_CASH_DELETED',
      entityType: 'CashTransaction',
      entityId: id,
    });

    return { success: true };
  });
}

// ─── DRE ──────────────────────────────────────────────────────────────────────

export async function getDRE(month: number, year: number, organizationId: string): Promise<DREResponse> {
  const { start: monthStart, end: monthEnd } = getUtcMonthRange(year, month);

  await ensureExpenseLogs(organizationId, [{ month, year, start: monthStart }]);

  const [installments, expenseLogs, incomeTransactions, expenseTransactions] = await Promise.all([
    prisma.installment.findMany({
      where: { dueDate: { gte: monthStart, lt: monthEnd }, sale: { quote: { organizationId } } },
      select: { amount: true, paidAmount: true, dueDate: true },
    }),
    prisma.expenseLog.findMany({
      where: { month, year, expense: { organizationId, isActive: true } },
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

  // Previsto = tudo o que vence no mês, pago ou não. Receber uma parcela ou pagar
  // uma despesa só move o valor para o realizado; o previsto não muda.
  const receitaPrevista  = installments.reduce((s, i) => s + i.amount, 0);
  const despesaPrevista  = expenseLogs.reduce((s, l) => s + forecastExpenseAmount(l), 0);
  const receitaRealizada = incomeTransactions.reduce((s, t) => s + t.amount, 0);
  const despesaRealizada = expenseTransactions.reduce((s, t) => s + t.amount, 0);

  const prevMap = new Map<string | null, number>();
  for (const log of expenseLogs) {
    const cat = log.expense.category ?? null;
    prevMap.set(cat, (prevMap.get(cat) ?? 0) + forecastExpenseAmount(log));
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

export type PixReceivable = { kind: 'SALE' | 'INSTALLMENT'; id: string; label: string; dueDate: string | null; remainingAmount: number; payload: string };

export function receivableLabel(row: Pick<ReceivableResponse, 'kind'>, installmentIndex: number, installmentCount: number): string {
  if (row.kind === 'SALE') return installmentCount > 0 ? 'Entrada' : 'Pagamento à vista';
  return `Parcela ${installmentIndex} de ${installmentCount}`;
}

export function buildPixItems(rows: ReceivableResponse[], installmentCount: number, config: PixConfig | null): PixReceivable[] {
  if (!config) return [];
  let installmentIndex = 0;
  const items: PixReceivable[] = [];
  for (const row of rows) {
    if (row.kind === 'INSTALLMENT') installmentIndex += 1;
    if (row.remainingAmount <= 0) continue;
    items.push({
      kind: row.kind, id: row.id, label: receivableLabel(row, installmentIndex, installmentCount), dueDate: row.dueDate, remainingAmount: row.remainingAmount,
      payload: buildPixPayload({ key: config.pixKey, merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, amountCents: row.remainingAmount, txid: row.id }),
    });
  }
  return items;
}

const orgPixSelect = { pixKeyType: true, pixKey: true, pixMerchantName: true, pixMerchantCity: true } as const;

export async function getReceivablePix(organizationId: string, kind: 'sale' | 'installment', id: string) {
  const sale = await loadSaleForReceivables(kind === 'sale'
    ? { id, quote: { organizationId } }
    : { quote: { organizationId }, installments: { some: { id } } });
  if (!sale) return { error: 'NOT_FOUND' as const };
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: orgPixSelect });
  const config = pixConfigFrom(org);
  if (!config) return { error: 'PIX_NOT_CONFIGURED' as const };
  const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data);
  const target = rows.find((row) => row.id === id && row.kind === (kind === 'sale' ? 'SALE' : 'INSTALLMENT'));
  if (!target) return { error: 'NOT_FOUND' as const };
  const item = buildPixItems(rows, sale.installments.length, config).find((entry) => entry.id === id && entry.kind === target.kind);
  if (!item) return { error: 'NOTHING_TO_PAY' as const };
  return { pix: { ...item, amount: target.amount, merchantName: config.pixMerchantName, merchantCity: config.pixMerchantCity, clientName: target.clientName } };
}

export async function getQuotePix(organizationId: string, quoteId: string) {
  const sale = await loadSaleForReceivables({ quoteId, quote: { organizationId } });
  if (!sale) return { error: 'NOT_FOUND' as const };
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: orgPixSelect });
  const config = pixConfigFrom(org);
  const rows = buildSaleReceivables(sale, new Date()).map((row) => row.data);
  return { configured: config !== null, items: buildPixItems(rows, sale.installments.length, config) };
}
