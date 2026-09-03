import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, signAccessToken } from '../auth/auth.service';

const UNIQUE = `security-${Date.now()}`;

let orgAId: string;
let orgBId: string;
let adminAId: string;
let adminBId: string;
let adminTokenA: string;
let financeTokenA: string;
let superAdminToken: string;
let clientAId: string;
let clientBId: string;
let productAId: string;
let productBId: string;
let kitAId: string;
let kitBId: string;
let expenseAId: string;
let expenseBId: string;
let clauseAId: string;
let clauseBId: string;
let quoteAId: string;
let quoteBId: string;
let installmentBId: string;
let expenseLogBId: string;
let transactionAId: string;
let transactionBId: string;

beforeAll(async () => {
  const [orgA, orgB] = await Promise.all([
    prisma.organization.create({ data: { name: `${UNIQUE} A` } }),
    prisma.organization.create({ data: { name: `${UNIQUE} B` } }),
  ]);
  orgAId = orgA.id;
  orgBId = orgB.id;

  const passwordHash = await hashPassword('TestPass123!');
  const [adminA, financeA, adminB, superAdmin] = await Promise.all([
    prisma.user.create({ data: { email: `${UNIQUE}-admin-a@test.com`, passwordHash, role: 'ADMIN', organizationId: orgAId } }),
    prisma.user.create({ data: { email: `${UNIQUE}-finance-a@test.com`, passwordHash, role: 'FINANCE', organizationId: orgAId } }),
    prisma.user.create({ data: { email: `${UNIQUE}-admin-b@test.com`, passwordHash, role: 'ADMIN', organizationId: orgBId } }),
    prisma.user.create({ data: { email: `${UNIQUE}-super@test.com`, passwordHash, role: 'SUPER_ADMIN', organizationId: null } }),
  ]);
  adminAId = adminA.id;
  adminBId = adminB.id;

  adminTokenA = signAccessToken({ userId: adminA.id, role: 'ADMIN', organizationId: orgAId, subscriptionStatus: null });
  financeTokenA = signAccessToken({ userId: financeA.id, role: 'FINANCE', organizationId: orgAId, subscriptionStatus: null });
  superAdminToken = signAccessToken({ userId: superAdmin.id, role: 'SUPER_ADMIN', organizationId: null, subscriptionStatus: null });

  const [clientA, clientB, productA, productB, expenseA, expenseB, clauseA, clauseB] = await Promise.all([
    prisma.client.create({ data: { name: `${UNIQUE} Client A`, taxId: `${UNIQUE}-client-a`, organizationId: orgAId } }),
    prisma.client.create({ data: { name: `${UNIQUE} Client B`, taxId: `${UNIQUE}-client-b`, organizationId: orgBId } }),
    prisma.product.create({ data: { name: `${UNIQUE} Product A`, basePrice: 1000, markupPercent: 0, finalPrice: 1000, organizationId: orgAId } }),
    prisma.product.create({ data: { name: `${UNIQUE} Product B`, basePrice: 2000, markupPercent: 0, finalPrice: 2000, organizationId: orgBId } }),
    prisma.expense.create({ data: { name: `${UNIQUE} Expense A`, amount: 1000, isRecurring: true, dueDay: 10, organizationId: orgAId } }),
    prisma.expense.create({ data: { name: `${UNIQUE} Expense B`, amount: 2000, isRecurring: true, dueDay: 10, organizationId: orgBId } }),
    prisma.clause.create({ data: { title: `${UNIQUE} Clause A`, body: 'A', organizationId: orgAId } }),
    prisma.clause.create({ data: { title: `${UNIQUE} Clause B`, body: 'B', organizationId: orgBId } }),
  ]);
  clientAId = clientA.id;
  clientBId = clientB.id;
  productAId = productA.id;
  productBId = productB.id;
  expenseAId = expenseA.id;
  expenseBId = expenseB.id;
  clauseAId = clauseA.id;
  clauseBId = clauseB.id;

  const [kitA, kitB] = await Promise.all([
    prisma.kit.create({ data: { name: `${UNIQUE} Kit A`, totalPrice: 1000, organizationId: orgAId, items: { create: { productId: productAId, quantity: 1 } } } }),
    prisma.kit.create({ data: { name: `${UNIQUE} Kit B`, totalPrice: 2000, organizationId: orgBId, items: { create: { productId: productBId, quantity: 1 } } } }),
  ]);
  kitAId = kitA.id;
  kitBId = kitB.id;

  const [quoteA, quoteB] = await Promise.all([
    prisma.quote.create({ data: { clientId: clientAId, organizationId: orgAId, quoteNumber: 1001 } }),
    prisma.quote.create({ data: { clientId: clientBId, organizationId: orgBId, quoteNumber: 2001 } }),
  ]);
  quoteAId = quoteA.id;
  quoteBId = quoteB.id;
  const [versionA, versionB] = await Promise.all([
    prisma.quoteVersion.create({ data: { quoteId: quoteAId, version: 1, subtotal: 1000, laborCost: 0, discount: 0, total: 1000, items: { create: { productId: productAId, quantity: 1, unitPrice: 1000, lineTotal: 1000 } } } }),
    prisma.quoteVersion.create({ data: { quoteId: quoteBId, version: 1, subtotal: 2000, laborCost: 0, discount: 0, total: 2000, items: { create: { productId: productBId, quantity: 1, unitPrice: 2000, lineTotal: 2000 } } } }),
  ]);
  await Promise.all([
    prisma.quote.update({ where: { id: quoteAId }, data: { activeVersionId: versionA.id } }),
    prisma.quote.update({ where: { id: quoteBId }, data: { activeVersionId: versionB.id } }),
  ]);
  await prisma.quoteSelectedClause.create({ data: { quoteId: quoteAId, clauseId: clauseAId, order: 0 } });

  const saleB = await prisma.sale.create({
    data: {
      quoteId: quoteBId,
      paymentType: 'INSTALLMENTS',
      total: 2000,
      installments: { create: { dueDate: new Date('2099-01-15T00:00:00.000Z'), amount: 2000 } },
    },
    include: { installments: true },
  });
  installmentBId = saleB.installments[0].id;
  const expenseLogB = await prisma.expenseLog.create({ data: { expenseId: expenseBId, month: 1, year: 2099 } });
  expenseLogBId = expenseLogB.id;

  const [transactionA, transactionB] = await Promise.all([
    prisma.cashTransaction.create({ data: { organizationId: orgAId, type: 'INCOME', amount: 1000, date: new Date('2099-01-01T00:00:00.000Z'), origin: 'MANUAL', description: `${UNIQUE} tx A` } }),
    prisma.cashTransaction.create({ data: { organizationId: orgBId, type: 'INCOME', amount: 2000, date: new Date('2099-01-01T00:00:00.000Z'), origin: 'MANUAL', description: `${UNIQUE} tx B` } }),
  ]);
  transactionAId = transactionA.id;
  transactionBId = transactionB.id;
});

afterAll(async () => {
  if (!orgAId || !orgBId) return;
  await prisma.cashTransaction.deleteMany({ where: { id: { in: [transactionAId, transactionBId] } } });
  await prisma.expenseLog.deleteMany({ where: { id: expenseLogBId } });
  await prisma.installment.deleteMany({ where: { id: installmentBId } });
  await prisma.sale.deleteMany({ where: { quoteId: quoteBId } });
  const versions = await prisma.quoteVersion.findMany({ where: { quoteId: { in: [quoteAId, quoteBId] } }, select: { id: true } });
  const versionIds = versions.map((version) => version.id);
  await prisma.quoteItem.deleteMany({ where: { quoteVersionId: { in: versionIds } } });
  await prisma.quoteVersion.deleteMany({ where: { id: { in: versionIds } } });
  await prisma.quote.deleteMany({ where: { id: { in: [quoteAId, quoteBId] } } });
  await prisma.kitItem.deleteMany({ where: { kitId: { in: [kitAId, kitBId] } } });
  await prisma.kit.deleteMany({ where: { id: { in: [kitAId, kitBId] } } });
  await prisma.product.deleteMany({ where: { id: { in: [productAId, productBId] } } });
  await prisma.client.deleteMany({ where: { taxId: { startsWith: UNIQUE } } });
  await prisma.clause.deleteMany({ where: { id: { in: [clauseAId, clauseBId] } } });
  await prisma.expense.deleteMany({ where: { id: { in: [expenseAId, expenseBId] } } });
  await prisma.user.deleteMany({ where: { id: { in: [adminAId, adminBId] } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { id: { in: [orgAId, orgBId] } } });
  await prisma.$disconnect();
});

describe('multi-tenant list isolation', () => {
  it.each(['/clients', '/products', '/kits', '/quotes', '/expenses', '/clauses', '/finance/transactions'])
  ('does not list organization B data from %s', async (path) => {
    const response = await request(app).get(path).set('Authorization', `Bearer ${adminTokenA}`);
    expect(response.status).toBe(200);
    expect(JSON.stringify(response.body)).not.toContain(orgBId);
  });
});

describe('multi-tenant resource access', () => {
  it.each([
    [`/clients/${clientBId}`, 'GET'],
    [`/products/${productBId}`, 'GET'],
    [`/kits/${kitBId}`, 'GET'],
    [`/quotes/${quoteBId}`, 'GET'],
    [`/expenses/${expenseBId}`, 'GET'],
  ])('returns 404 when A reads B resource %s', async (path) => {
    const response = await request(app).get(path).set('Authorization', `Bearer ${adminTokenA}`);
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it('returns 404 and leaves B client unchanged when A updates it', async () => {
    const response = await request(app)
      .put(`/clients/${clientBId}`)
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ name: 'must-not-change' });
    expect(response.status).toBe(404);
    const stored = await prisma.client.findUnique({ where: { id: clientBId } });
    expect(stored?.name).toBe(`${UNIQUE} Client B`);
  });

  it('returns 404 and leaves B product unchanged when A deletes it', async () => {
    const response = await request(app)
      .delete(`/products/${productBId}`)
      .set('Authorization', `Bearer ${adminTokenA}`);
    expect(response.status).toBe(404);
    const stored = await prisma.product.findUnique({ where: { id: productBId } });
    expect(stored?.isActive).toBe(true);
  });

  it('returns 404 when A pays a B installment or expense log', async () => {
    const installment = await request(app)
      .patch(`/finance/installments/${installmentBId}/pay`)
      .set('Authorization', `Bearer ${financeTokenA}`);
    const expenseLog = await request(app)
      .patch(`/finance/expense-logs/${expenseLogBId}/pay`)
      .set('Authorization', `Bearer ${financeTokenA}`);
    expect(installment.status).toBe(404);
    expect(expenseLog.status).toBe(404);

    const [storedInstallment, storedExpenseLog] = await Promise.all([
      prisma.installment.findUnique({ where: { id: installmentBId } }),
      prisma.expenseLog.findUnique({ where: { id: expenseLogBId } }),
    ]);
    expect(storedInstallment?.status).toBe('PENDING');
    expect(storedExpenseLog?.status).toBe('PENDING');
  });

  it('returns 404 when A mutates a B manual transaction', async () => {
    const response = await request(app)
      .put(`/finance/transactions/${transactionBId}`)
      .set('Authorization', `Bearer ${financeTokenA}`)
      .send({ type: 'EXPENSE', amount: 999, date: '2099-01-01', description: 'must-not-change' });
    expect(response.status).toBe(404);
    const stored = await prisma.cashTransaction.findUnique({ where: { id: transactionBId } });
    expect(stored?.organizationId).toBe(orgBId);
    expect(stored?.description).toBe(`${UNIQUE} tx B`);
  });
});

describe('multi-tenant references and authorization', () => {
  it('uses the authenticated organization when a client body includes another organization id', async () => {
    const response = await request(app)
      .post('/clients')
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ name: `${UNIQUE} Body Override`, taxId: `${UNIQUE}-override`, organizationId: orgBId });
    expect(response.status).toBe(201);
    const stored = await prisma.client.findUnique({ where: { id: response.body.id } });
    expect(stored?.organizationId).toBe(orgAId);
  });

  it('rejects a quote with a client from another organization', async () => {
    const response = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ clientId: clientBId, sections: [{ name: 'Section', items: [{ productId: productAId, quantity: 1 }] }] });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('CLIENT_NOT_FOUND');
  });

  it('rejects a quote with a product from another organization', async () => {
    const response = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ clientId: clientAId, sections: [{ name: 'Section', items: [{ productId: productBId, quantity: 1 }] }] });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_ITEM');
  });

  it('rejects a quote with a clause from another organization', async () => {
    const response = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({
        clientId: clientAId,
        sections: [{ name: 'Section', items: [{ productId: productAId, quantity: 1 }] }],
        selectedClauseIds: [clauseBId],
      });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_CLAUSE');
  });

  it('rejects a B clause id instead of silently dropping it from an A quote', async () => {
    const response = await request(app)
      .put(`/quotes/${quoteAId}/clauses`)
      .set('Authorization', `Bearer ${adminTokenA}`)
      .send({ clauseIds: [clauseAId, clauseBId] });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_CLAUSE');
    const selected = await prisma.quoteSelectedClause.findMany({ where: { quoteId: quoteAId } });
    expect(selected.map((clause) => clause.clauseId)).toEqual([clauseAId]);
  });

  it('rejects duplicating a quote whose selected clause belongs to another organization', async () => {
    await prisma.quoteSelectedClause.create({ data: { quoteId: quoteAId, clauseId: clauseBId, order: 1 } });
    try {
      const response = await request(app)
        .post(`/quotes/${quoteAId}/duplicate`)
        .set('Authorization', `Bearer ${adminTokenA}`);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('INVALID_CLAUSE');
    } finally {
      await prisma.quoteSelectedClause.deleteMany({ where: { quoteId: quoteAId, clauseId: clauseBId } });
    }
  });

  it('allows SUPER_ADMIN to list organizations but not business data routes', async () => {
    const organizations = await request(app)
      .get('/organizations')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(organizations.status).toBe(200);
    expect(organizations.body.map((org: { id: string }) => org.id)).toEqual(expect.arrayContaining([orgAId, orgBId]));

    const clients = await request(app)
      .get('/clients')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(clients.status).toBe(403);

    const users = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(users.status).toBe(403);
  });

  it('rejects a previously issued token after the user is deactivated', async () => {
    await prisma.user.update({ where: { id: adminAId }, data: { isActive: false } });
    const response = await request(app)
      .get('/clients')
      .set('Authorization', `Bearer ${adminTokenA}`);
    expect(response.status).toBe(401);
    await prisma.user.update({ where: { id: adminAId }, data: { isActive: true } });
  });
});
