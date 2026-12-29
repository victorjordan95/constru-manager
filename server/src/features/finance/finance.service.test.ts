import { prisma } from '../../lib/prisma';
import { businessDay } from '../../lib/business-date';
import { computeBalance, getCashflow, getDRE, getFinanceSummary, toCashTransactionResponse } from './finance.service';

describe('computeBalance', () => {
  it('returns openingBalance when no transactions', () => {
    expect(computeBalance(50000, [])).toBe(50000);
  });

  it('adds INCOME and subtracts EXPENSE', () => {
    const txs = [
      { type: 'INCOME' as const, amount: 30000 },
      { type: 'INCOME' as const, amount: 20000 },
      { type: 'EXPENSE' as const, amount: 10000 },
    ];
    // 50000 + 30000 + 20000 - 10000 = 90000
    expect(computeBalance(50000, txs)).toBe(90000);
  });

  it('handles zero opening balance', () => {
    const txs = [{ type: 'INCOME' as const, amount: 15000 }];
    expect(computeBalance(0, txs)).toBe(15000);
  });

  it('returns negative when expenses exceed income + opening', () => {
    const txs = [{ type: 'EXPENSE' as const, amount: 5000 }];
    expect(computeBalance(0, txs)).toBe(-5000);
  });
});

describe('toCashTransactionResponse', () => {
  it('marks manual transactions as editable and preserves optional fields', () => {
    const response = toCashTransactionResponse({
      id: 'manual-tx',
      type: 'EXPENSE',
      amount: 12500,
      date: new Date('2026-08-24T12:00:00.000Z'),
      origin: 'MANUAL',
      description: 'Fuel reimbursement',
      category: 'Transport',
      createdAt: new Date('2026-08-24T12:30:00.000Z'),
    });

    expect(response).toEqual({
      id: 'manual-tx',
      type: 'EXPENSE',
      amount: 12500,
      date: '2026-08-24',
      origin: 'MANUAL',
      description: 'Fuel reimbursement',
      category: 'Transport',
      createdAt: '2026-08-24T12:30:00.000Z',
      editable: true,
    });
  });

  it('marks automatic transactions as non-editable', () => {
    const response = toCashTransactionResponse({
      id: 'automatic-tx',
      type: 'INCOME',
      amount: 42000,
      date: new Date('2026-08-24T12:00:00.000Z'),
      origin: 'INSTALLMENT',
      description: 'Client payment',
      category: null,
      createdAt: new Date('2026-08-24T12:30:00.000Z'),
    });

    expect(response.editable).toBe(false);
    expect(response.origin).toBe('INSTALLMENT');
  });
});

describe('financial aggregates', () => {
  const unique = `finance-service-${Date.now()}`;
  let organizationId: string;
  let otherOrganizationId: string;
  let transactionIds: string[] = [];

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Finance Service Org ${unique}` },
    });
    const otherOrganization = await prisma.organization.create({
      data: { name: `Finance Service Other Org ${unique}` },
    });

    organizationId = organization.id;
    otherOrganizationId = otherOrganization.id;
  });

  afterAll(async () => {
    if (transactionIds.length > 0) {
      await prisma.cashTransaction.deleteMany({
        where: { id: { in: transactionIds } },
      });
    }

    if (organizationId) {
      await prisma.financeSettings.deleteMany({ where: { organizationId } });
    }

    await prisma.organization.deleteMany({
      where: {
        id: { in: [organizationId ?? '__missing__', otherOrganizationId ?? '__missing__'] },
      },
    });
  });

  it('includes manual transactions in summary, cashflow, and DRE while excluding other organizations', async () => {
    // Mês corrente pela data de negócio (America/Sao_Paulo), a mesma que getCashflow usa.
    const today = businessDay();
    const month = today.getUTCMonth() + 1;
    const year = today.getUTCFullYear();
    const transactionDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));

    await prisma.financeSettings.upsert({
      where: { organizationId },
      create: { organizationId, openingBalance: 10000 },
      update: { openingBalance: 10000 },
    });

    const [manualIncome, manualExpense, otherOrgIncome] = await Promise.all([
      prisma.cashTransaction.create({
        data: {
          organizationId,
          type: 'INCOME',
          amount: 7000,
          date: transactionDate,
          origin: 'MANUAL',
          description: 'Manual service income',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId,
          type: 'EXPENSE',
          amount: 2500,
          date: transactionDate,
          origin: 'MANUAL',
          description: 'Manual office expense',
          category: 'Manual Ops',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: otherOrganizationId,
          type: 'INCOME',
          amount: 9900,
          date: transactionDate,
          origin: 'MANUAL',
          description: 'Other organization income',
        },
      }),
    ]);

    transactionIds = [manualIncome.id, manualExpense.id, otherOrgIncome.id];

    const [summary, cashflow, dre] = await Promise.all([
      getFinanceSummary(month, year, organizationId),
      getCashflow(1, organizationId),
      getDRE(month, year, organizationId),
    ]);

    expect(summary.balance).toBe(14500);
    expect(summary.realized.netProfit).toBe(4500);

    expect(cashflow).toEqual([
      {
        month,
        year,
        income: 7000,
        expense: 2500,
      },
    ]);

    expect(dre.receitaRealizada).toBe(7000);
    expect(dre.despesaRealizada).toBe(2500);
    expect(dre.resultadoRealizado).toBe(4500);
    expect(dre.expensesByCategory).toEqual(
      expect.arrayContaining([
        {
          category: 'Manual Ops',
          previsto: 0,
          realizado: 2500,
        },
      ]),
    );
  });
});
