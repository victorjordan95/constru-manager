import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, signAccessToken } from '../auth/auth.service';
import { businessDay } from '../../lib/business-date';

jest.setTimeout(30000);

const UNIQUE = `p5-finance-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}-admin@test.com`;
const FINANCE_EMAIL = `${UNIQUE}-finance@test.com`;
const SALES_EMAIL = `${UNIQUE}-sales@test.com`;
const OTHER_ADMIN_EMAIL = `${UNIQUE}-other-admin@test.com`;

let adminToken: string;
let financeToken: string;
let salesToken: string;
let otherAdminToken: string;
let installmentId: string;
let expenseLogId: string;
let fixedExpenseId: string;
let testOrgId: string;
let otherOrgId: string;
let manualTransactionId: string;
let automaticExpenseTransactionId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;
  const otherOrg = await prisma.organization.create({ data: { name: `Other Org ${UNIQUE}` } });
  otherOrgId = otherOrg.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: FINANCE_EMAIL, passwordHash: pw, role: 'FINANCE', organizationId: testOrgId },
      { email: SALES_EMAIL, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
      { email: OTHER_ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: otherOrgId },
    ],
  });
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, FINANCE_EMAIL, SALES_EMAIL, OTHER_ADMIN_EMAIL] } },
    select: { id: true, email: true, role: true },
  });
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: byEmail[ADMIN_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: byEmail[FINANCE_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  salesToken = signAccessToken({ userId: byEmail[SALES_EMAIL].id, role: byEmail[SALES_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  otherAdminToken = signAccessToken({ userId: byEmail[OTHER_ADMIN_EMAIL].id, role: byEmail[OTHER_ADMIN_EMAIL].role, organizationId: otherOrgId, subscriptionStatus: null });

  // Create a client, product, quote, sale, and installment for pay tests
  const client = await prisma.client.create({ data: { name: `${UNIQUE} Client`, taxId: `FIN${Date.now()}`, organizationId: testOrgId } });
  const product = await prisma.product.create({
    data: { name: `${UNIQUE} Prod`, basePrice: 10000, markupPercent: 20, finalPrice: 12000, stockQty: 0, organizationId: testOrgId },
  });
  const quote = await prisma.quote.create({ data: { clientId: client.id, organizationId: testOrgId, quoteNumber: Math.floor(Math.random() * 900000) + 100000 } });
  const version = await prisma.quoteVersion.create({
    data: {
      quoteId: quote.id, version: 1, subtotal: 12000, laborCost: 0, discount: 0, total: 12000,
      items: { create: [{ productId: product.id, quantity: 1, unitPrice: 12000, lineTotal: 12000 }] },
    },
  });
  await prisma.quote.update({ where: { id: quote.id }, data: { activeVersionId: version.id, status: 'ACCEPTED' } });
  const sale = await prisma.sale.create({
    data: { quoteId: quote.id, paymentType: 'INSTALLMENTS', downPayment: 0, total: 12000 },
  });
  const installment = await prisma.installment.create({
    data: { saleId: sale.id, dueDate: new Date(), amount: 12000 },
  });
  installmentId = installment.id;

  // Create a recurring expense and its log for pay tests
  const expense = await prisma.expense.create({
    data: { name: `${UNIQUE} Conta Luz`, amount: 30000, dueDay: 10, organizationId: testOrgId },
  });
  fixedExpenseId = expense.id;
  const now = businessDay(); // mês de São Paulo, como o app
  const log = await prisma.expenseLog.create({
    data: { expenseId: expense.id, month: now.getUTCMonth() + 1, year: now.getUTCFullYear() },
  });
  expenseLogId = log.id;
});

afterAll(async () => {
  // Clean up transactions first
  await prisma.cashTransaction.deleteMany({
    where: {
      organizationId: { in: [testOrgId ?? '__missing__', otherOrgId ?? '__missing__'] },
    },
  });

  // Clean up installment
  const inst = await prisma.installment.findUnique({ where: { id: installmentId }, select: { saleId: true } });
  if (inst) {
    await prisma.installment.deleteMany({ where: { saleId: inst.saleId } });
    await prisma.sale.delete({ where: { id: inst.saleId } });
  }

  // Clean up quote chain
  const clientRecord = await prisma.client.findFirst({ where: { name: `${UNIQUE} Client` }, select: { id: true } });
  if (clientRecord) {
    const quotes = await prisma.quote.findMany({ where: { clientId: clientRecord.id }, select: { id: true } });
    const qIds = quotes.map((q) => q.id);
    const versions = await prisma.quoteVersion.findMany({ where: { quoteId: { in: qIds } }, select: { id: true } });
    await prisma.quoteItem.deleteMany({ where: { quoteVersionId: { in: versions.map((v) => v.id) } } });
    await prisma.quote.updateMany({ where: { id: { in: qIds } }, data: { activeVersionId: null } });
    await prisma.quoteVersion.deleteMany({ where: { quoteId: { in: qIds } } });
    await prisma.quote.deleteMany({ where: { id: { in: qIds } } });
    await prisma.client.delete({ where: { id: clientRecord.id } });
  }

  // Clean up product
  await prisma.product.deleteMany({ where: { name: { startsWith: UNIQUE } } });

  // Clean up expense (log first due to FK)
  await prisma.expenseLog.deleteMany({ where: { expenseId: fixedExpenseId } });
  await prisma.expense.delete({ where: { id: fixedExpenseId } });

  // Clean up finance settings
  await prisma.financeSettings.deleteMany({ where: { organizationId: testOrgId } });

  // Clean up users
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Other Org ${UNIQUE}` } } });

  await prisma.$disconnect();
});

// ─── GET /finance/balance ─────────────────────────────────────────────────────

describe('GET /finance/balance', () => {
  it('returns openingBalance 0 when no settings exist (ADMIN)', async () => {
    const res = await request(app).get('/finance/balance').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.openingBalance).toBe(0);
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app).get('/finance/balance').set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get('/finance/balance');
    expect(res.status).toBe(401);
  });
});

// ─── PUT /finance/balance ─────────────────────────────────────────────────────

describe('PUT /finance/balance', () => {
  it('sets openingBalance (FINANCE)', async () => {
    const res = await request(app)
      .put('/finance/balance')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ openingBalance: 100000 });
    expect(res.status).toBe(200);
    expect(res.body.openingBalance).toBe(100000);
  });

  it('returns 400 VALIDATION_ERROR for negative amount', async () => {
    const res = await request(app)
      .put('/finance/balance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ openingBalance: -1 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── GET /finance/summary ─────────────────────────────────────────────────────

describe('GET /finance/summary', () => {
  it('returns summary with balance, projected, installments, expenseLogs (ADMIN)', async () => {
    const now = businessDay(); // mês de São Paulo, como o app
    const res = await request(app)
      .get(`/finance/summary?month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(typeof res.body.balance).toBe('number');
    expect(typeof res.body.projected.incoming).toBe('number');
    expect(typeof res.body.projected.outgoing).toBe('number');
    expect(typeof res.body.realized.netProfit).toBe('number');
    expect(Array.isArray(res.body.installments)).toBe(true);
    expect(Array.isArray(res.body.expenseLogs)).toBe(true);
  });

  it('auto-creates FixedExpenseLog for active expenses in the month (idempotent)', async () => {
    const now = businessDay(); // mês de São Paulo, como o app
    const params = `month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}`;
    await request(app).get(`/finance/summary?${params}`).set('Authorization', `Bearer ${adminToken}`);
    await request(app).get(`/finance/summary?${params}`).set('Authorization', `Bearer ${adminToken}`);
    const logs = await prisma.expenseLog.findMany({
      where: { expenseId: fixedExpenseId, month: now.getUTCMonth() + 1, year: now.getUTCFullYear() },
    });
    expect(logs).toHaveLength(1); // idempotent — no duplicates
  });

  it('includes manual transactions in summary, cashflow, and DRE while excluding other organizations', async () => {
    const now = businessDay(); // mês de São Paulo, como o app
    const month = now.getUTCMonth() + 1;
    const year = now.getUTCFullYear();
    const transactionDate = new Date(Date.UTC(year, now.getUTCMonth(), 15, 12, 0, 0));

    await prisma.financeSettings.upsert({
      where: { organizationId: testOrgId },
      create: { organizationId: testOrgId, openingBalance: 10000 },
      update: { openingBalance: 10000 },
    });

    const [manualIncome, manualExpense] = await Promise.all([
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'INCOME',
          amount: 7000,
          date: transactionDate,
          origin: 'MANUAL',
          description: 'Route manual income',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 2500,
          date: transactionDate,
          origin: 'MANUAL',
          description: 'Route manual expense',
          category: 'Manual Ops',
        },
      }),
    ]);

    const otherOrgTransaction = await prisma.cashTransaction.create({
      data: {
        organizationId: otherOrgId,
        type: 'INCOME',
        amount: 9900,
        date: transactionDate,
        origin: 'MANUAL',
        description: 'Other org hidden income',
      },
    });

    const [summaryRes, cashflowRes, dreRes] = await Promise.all([
      request(app)
        .get(`/finance/summary?month=${month}&year=${year}`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/finance/cashflow?months=1')
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get(`/finance/dre?month=${month}&year=${year}`)
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.balance).toBe(14500);
    expect(summaryRes.body.realized.netProfit).toBe(4500);

    expect(cashflowRes.status).toBe(200);
    expect(cashflowRes.body).toEqual([
      {
        month,
        year,
        income: 7000,
        expense: 2500,
      },
    ]);

    expect(dreRes.status).toBe(200);
    expect(dreRes.body.receitaRealizada).toBe(7000);
    expect(dreRes.body.despesaRealizada).toBe(2500);
    expect(dreRes.body.resultadoRealizado).toBe(4500);
    expect(dreRes.body.expensesByCategory).toEqual(
      expect.arrayContaining([
        {
          category: 'Manual Ops',
          previsto: 0,
          realizado: 2500,
        },
      ]),
    );

    await prisma.cashTransaction.deleteMany({
      where: {
        id: { in: [manualIncome.id, manualExpense.id, otherOrgTransaction.id] },
      },
    });
  });

  it('returns 400 VALIDATION_ERROR for missing month', async () => {
    const res = await request(app)
      .get('/finance/summary?year=2026')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .get('/finance/summary?month=1&year=2026')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(403);
  });
});

// ─── PATCH /finance/installments/:id/pay ─────────────────────────────────────

describe('PATCH /finance/installments/:id/pay', () => {
  it('marks installment as PAID and creates CashTransaction (ADMIN)', async () => {
    const res = await request(app)
      .patch(`/finance/installments/${installmentId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('PAID');
    expect(res.body.paidAt).toBeTruthy();
    const tx = await prisma.cashTransaction.findFirst({ where: { installmentId } });
    expect(tx).not.toBeNull();
    expect(tx!.type).toBe('INCOME');
    expect(tx!.amount).toBe(12000);
  });

  it('returns 400 ALREADY_PAID for already paid installment', async () => {
    const res = await request(app)
      .patch(`/finance/installments/${installmentId}/pay`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('ALREADY_PAID');
  });

  it('returns 404 for unknown installment', async () => {
    const res = await request(app)
      .patch('/finance/installments/nonexistent/pay')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });
});

// ─── PATCH /finance/expense-logs/:id/pay ─────────────────────────────────────

describe('PATCH /finance/expense-logs/:id/pay', () => {
  it('marks expense log as PAID and creates CashTransaction (FINANCE)', async () => {
    const res = await request(app)
      .patch(`/finance/expense-logs/${expenseLogId}/pay`)
      .set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('PAID');
    const tx = await prisma.cashTransaction.findFirst({ where: { expenseLogId } });
    expect(tx).not.toBeNull();
    expect(tx!.type).toBe('EXPENSE');
    expect(tx!.amount).toBe(30000);
    expect(tx!.organizationId).toBe(testOrgId);
    automaticExpenseTransactionId = tx!.id;
  });

  it('returns 400 ALREADY_PAID for already paid log', async () => {
    const res = await request(app)
      .patch(`/finance/expense-logs/${expenseLogId}/pay`)
      .set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('ALREADY_PAID');
  });

  it('returns 404 for unknown expense log', async () => {
    const res = await request(app)
      .patch('/finance/expense-logs/nonexistent/pay')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });
});

// ─── /finance/transactions manual CRUD ───────────────────────────────────────

describe('POST /finance/transactions', () => {
  it('creates a manual transaction, ignores spoofed origin, and returns editable=true', async () => {
    const res = await request(app)
      .post('/finance/transactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'EXPENSE',
        amount: 18750,
        date: '2026-08-24',
        origin: 'INSTALLMENT',
        description: 'Office fuel',
        category: 'Transport',
      });

    expect(res.status).toBe(201);
    expect(res.body.origin).toBe('MANUAL');
    expect(res.body.editable).toBe(true);
    expect(res.body.category).toBe('Transport');
    manualTransactionId = res.body.id;

    const stored = await prisma.cashTransaction.findUnique({ where: { id: manualTransactionId } });
    expect(stored).not.toBeNull();
    expect(stored!.organizationId).toBe(testOrgId);
    expect(stored!.origin).toBe('MANUAL');
    expect(stored!.date.toISOString()).toBe('2026-08-24T00:00:00.000Z');
  });

  it('returns 400 VALIDATION_ERROR for invalid amount', async () => {
    const res = await request(app)
      .post('/finance/transactions')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'EXPENSE',
        amount: 0,
        date: '2026-08-24',
        description: 'Invalid zero amount',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['missing description', { type: 'EXPENSE', amount: 1000, date: '2026-08-24' }],
    ['blank description', { type: 'EXPENSE', amount: 1000, date: '2026-08-24', description: '   ' }],
    ['datetime date', { type: 'EXPENSE', amount: 1000, date: '2026-08-24T00:00:00.000Z', description: 'Invalid date' }],
    ['impossible date', { type: 'EXPENSE', amount: 1000, date: '2026-02-30', description: 'Invalid date' }],
  ])('returns 400 VALIDATION_ERROR for %s', async (_caseName, body) => {
    const res = await request(app)
      .post('/finance/transactions')
      .set('Authorization', `Bearer ${financeToken}`)
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /finance/transactions', () => {
  it('lists only the authenticated organization transactions', async () => {
    await prisma.cashTransaction.create({
      data: {
        organizationId: otherOrgId,
        type: 'INCOME',
        amount: 9900,
        date: new Date('2026-08-24T00:00:00.000Z'),
        origin: 'MANUAL',
        description: 'Other org receipt',
      },
    });

    const res = await request(app)
      .get('/finance/transactions')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.some((tx: { id: string }) => tx.id === manualTransactionId)).toBe(true);
    expect(res.body.some((tx: { id: string }) => tx.id === automaticExpenseTransactionId)).toBe(true);
    expect(res.body.some((tx: { description: string }) => tx.description === 'Other org receipt')).toBe(false);
  });

  it('applies approved from, to, type, and origin filters within the authenticated organization', async () => {
    const [included, includedAtEnd, beforeRange, afterRange, wrongType, wrongOrigin] = await Promise.all([
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 1100,
          date: new Date('2031-02-10T00:00:00.000Z'),
          origin: 'MANUAL',
          description: 'Included filtered expense',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 1150,
          date: new Date('2031-02-28T23:59:59.999Z'),
          origin: 'MANUAL',
          description: 'Included at filtered end',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 1200,
          date: new Date('2031-01-31T23:59:59.999Z'),
          origin: 'MANUAL',
          description: 'Before filtered range',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 1250,
          date: new Date('2031-03-01T00:00:00.000Z'),
          origin: 'MANUAL',
          description: 'After filtered range',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'INCOME',
          amount: 1300,
          date: new Date('2031-02-10T00:00:00.000Z'),
          origin: 'MANUAL',
          description: 'Wrong filtered type',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: testOrgId,
          type: 'EXPENSE',
          amount: 1400,
          date: new Date('2031-02-28T23:59:59.999Z'),
          origin: 'FIXED_EXPENSE',
          description: 'Wrong filtered origin',
        },
      }),
      prisma.cashTransaction.create({
        data: {
          organizationId: otherOrgId,
          type: 'EXPENSE',
          amount: 1500,
          date: new Date('2031-02-10T00:00:00.000Z'),
          origin: 'MANUAL',
          description: 'Other org filtered expense',
        },
      }),
    ]);

    const res = await request(app)
      .get('/finance/transactions?from=2031-02-01&to=2031-02-28&type=EXPENSE&origin=MANUAL')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.map((tx: { id: string }) => tx.id)).toEqual([includedAtEnd.id, included.id]);
    expect(res.body.some((tx: { id: string }) => tx.id === beforeRange.id)).toBe(false);
    expect(res.body.some((tx: { id: string }) => tx.id === afterRange.id)).toBe(false);
    expect(res.body.some((tx: { id: string }) => tx.id === wrongType.id)).toBe(false);
    expect(res.body.some((tx: { id: string }) => tx.id === wrongOrigin.id)).toBe(false);
  });

  it.each([
    'from=2031-2-01',
    'to=2031-02-30',
    'type=UNKNOWN',
    'origin=UNKNOWN',
    'from=2031-03-01&to=2031-02-28',
  ])('returns 400 VALIDATION_ERROR for invalid filters: %s', async (query) => {
    const res = await request(app)
      .get(`/finance/transactions?${query}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /finance/transactions/:id', () => {
  it('updates manual transactions for the authenticated organization', async () => {
    const res = await request(app)
      .put(`/finance/transactions/${manualTransactionId}`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({
        type: 'EXPENSE',
        amount: 20500,
        date: '2026-08-25',
        description: 'Updated office fuel',
        category: 'Vehicle',
      });

    expect(res.status).toBe(200);
    expect(res.body.amount).toBe(20500);
    expect(res.body.date).toBe('2026-08-25');
    expect(res.body.category).toBe('Vehicle');
    expect(res.body.editable).toBe(true);
  });

  it('returns 400 when trying to mutate an automatic transaction', async () => {
    const res = await request(app)
      .put(`/finance/transactions/${automaticExpenseTransactionId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'EXPENSE',
        amount: 40000,
        date: '2026-08-25',
        description: 'Automatic transaction update attempt',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('AUTOMATIC_TRANSACTION');
  });

  it('returns 404 when the transaction belongs to another organization', async () => {
    const otherOrgManual = await prisma.cashTransaction.create({
      data: {
        organizationId: otherOrgId,
        type: 'EXPENSE',
        amount: 33300,
        date: new Date('2026-08-26T00:00:00.000Z'),
        origin: 'MANUAL',
        description: 'Other org private tx',
        category: 'Restricted',
      },
    });

    const res = await request(app)
      .put(`/finance/transactions/${otherOrgManual.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'EXPENSE',
        amount: 20500,
        date: '2026-08-25',
        description: 'Attempted takeover',
        category: 'Hijack',
      });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');

    const unchanged = await prisma.cashTransaction.findUnique({ where: { id: otherOrgManual.id } });
    expect(unchanged).not.toBeNull();
    expect(unchanged!.organizationId).toBe(otherOrgId);
    expect(unchanged!.amount).toBe(33300);
    expect(unchanged!.description).toBe('Other org private tx');
  });
});

describe('DELETE /finance/transactions/:id', () => {
  it('returns 400 when trying to delete an automatic transaction', async () => {
    const res = await request(app)
      .delete(`/finance/transactions/${automaticExpenseTransactionId}`)
      .set('Authorization', `Bearer ${financeToken}`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('AUTOMATIC_TRANSACTION');
  });

  it('returns 404 for unknown manual transaction id', async () => {
    const res = await request(app)
      .delete('/finance/transactions/nonexistent')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('returns 404 and leaves another organization manual transaction intact', async () => {
    const otherOrgManual = await prisma.cashTransaction.create({
      data: {
        organizationId: otherOrgId,
        type: 'INCOME',
        amount: 44400,
        date: new Date('2026-08-27T00:00:00.000Z'),
        origin: 'MANUAL',
        description: 'Other org keep me',
      },
    });

    const res = await request(app)
      .delete(`/finance/transactions/${otherOrgManual.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');

    const stillThere = await prisma.cashTransaction.findUnique({ where: { id: otherOrgManual.id } });
    expect(stillThere).not.toBeNull();
    expect(stillThere!.organizationId).toBe(otherOrgId);
    expect(stillThere!.description).toBe('Other org keep me');
  });

  it('deletes a manual transaction from the authenticated organization', async () => {
    const res = await request(app)
      .delete(`/finance/transactions/${manualTransactionId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(204);

    const deleted = await prisma.cashTransaction.findUnique({ where: { id: manualTransactionId } });
    expect(deleted).toBeNull();
  });
});

// ─── GET /finance/upcoming ────────────────────────────────────────────────────

describe('GET /finance/upcoming', () => {
  it('returns 200 with array for ADMIN', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 200 with array for FINANCE', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(403);
  });
});
