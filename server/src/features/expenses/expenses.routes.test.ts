import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, signAccessToken } from '../auth/auth.service';

const UNIQUE = `p5-expenses-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}-admin@test.com`;
const FINANCE_EMAIL = `${UNIQUE}-finance@test.com`;
const SALES_EMAIL = `${UNIQUE}-sales@test.com`;

let adminToken: string;
let financeToken: string;
let salesToken: string;
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: FINANCE_EMAIL, passwordHash: pw, role: 'FINANCE', organizationId: testOrgId },
      { email: SALES_EMAIL, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
    ],
  });
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, FINANCE_EMAIL, SALES_EMAIL] } },
    select: { id: true, email: true, role: true },
  });
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: byEmail[ADMIN_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: byEmail[FINANCE_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  salesToken = signAccessToken({ userId: byEmail[SALES_EMAIL].id, role: byEmail[SALES_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
});

afterAll(async () => {
  const expenses = await prisma.expense.findMany({
    where: { name: { startsWith: UNIQUE } },
    select: { id: true },
  });
  const ids = expenses.map((e) => e.id);
  await prisma.expenseLog.deleteMany({ where: { expenseId: { in: ids } } });
  await prisma.expense.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});

// ─── POST /expenses (recurring) ───────────────────────────────────────────────

describe('POST /expenses — recurring', () => {
  it('rejects clearing required recurrence day and adding an incompatible one-off date', async () => {
    const created = await request(app).post('/expenses').set('Authorization', `Bearer ${adminToken}`).send({ isRecurring: true, name: `${UNIQUE} Required date`, amount: 10000, dueDay: 5 })
    await request(app).put(`/expenses/${created.body.id}`).set('Authorization', `Bearer ${adminToken}`).send({ dueDay: null }).expect(400)
    await request(app).put(`/expenses/${created.body.id}`).set('Authorization', `Bearer ${adminToken}`).send({ dueDate: '2027-01-01T00:00:00.000Z' }).expect(400)
    expect((await prisma.expense.findUnique({ where: { id: created.body.id } }))!.dueDay).toBe(5)
  })
  it('creates recurring expense (ADMIN)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Aluguel`, amount: 200000, dueDay: 5, category: 'Aluguel' });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe(`${UNIQUE} Aluguel`);
    expect(res.body.isRecurring).toBe(true);
    expect(res.body.dueDay).toBe(5);
    expect(res.body.dueDate).toBeNull();
    expect(res.body.isActive).toBe(true);
  });

  it('creates recurring expense (FINANCE)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Internet`, amount: 15000, dueDay: 10 });
    expect(res.status).toBe(201);
    expect(res.body.category).toBeNull();
  });

  it('returns 400 VALIDATION_ERROR for missing dueDay on recurring', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Bad`, amount: 10000 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for dueDay > 28', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Bad2`, amount: 10000, dueDay: 31 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Blocked`, amount: 10000, dueDay: 5 });
    expect(res.status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post('/expenses')
      .send({ isRecurring: true, name: `${UNIQUE} NoAuth`, amount: 10000, dueDay: 5 });
    expect(res.status).toBe(401);
  });
});

// ─── POST /expenses (one-time) ────────────────────────────────────────────────

describe('POST /expenses — one-time', () => {
  it('creates one-time expense with dueDate (ADMIN)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: false, name: `${UNIQUE} Boleto`, amount: 50000, dueDate: '2026-06-15T12:00:00.000Z' });
    expect(res.status).toBe(201);
    expect(res.body.isRecurring).toBe(false);
    expect(res.body.dueDay).toBeNull();
    expect(res.body.dueDate).toBeTruthy();
  });

  it('returns 400 VALIDATION_ERROR for missing dueDate on one-time', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: false, name: `${UNIQUE} NoDueDate`, amount: 10000 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── GET /expenses ────────────────────────────────────────────────────────────

describe('GET /expenses', () => {
  it('returns 200 array (ADMIN)', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 200 array (FINANCE)', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(403);
  });
});

// ─── GET /expenses/:id ────────────────────────────────────────────────────────

describe('GET /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToGet`, amount: 30000, dueDay: 7 });
    expenseId = res.body.id;
  });

  it('returns the expense by id (ADMIN)', async () => {
    const res = await request(app)
      .get(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(expenseId);
    expect(res.body.name).toBe(`${UNIQUE} ToGet`);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .get('/expenses/nonexistent')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

// ─── PUT /expenses/:id ────────────────────────────────────────────────────────

describe('PUT /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToEdit`, amount: 50000, dueDay: 15 });
    expenseId = res.body.id;
  });

  it('updates name and amount (ADMIN)', async () => {
    const res = await request(app)
      .put(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${UNIQUE} Edited`, amount: 60000 });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(`${UNIQUE} Edited`);
    expect(res.body.amount).toBe(60000);
    expect(res.body.dueDay).toBe(15);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .put('/expenses/nonexistent')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'X' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

// ─── DELETE /expenses/:id ─────────────────────────────────────────────────────

describe('DELETE /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToDelete`, amount: 10000, dueDay: 20 });
    expenseId = res.body.id;
  });

  it('soft-deletes (ADMIN) returns 204', async () => {
    const res = await request(app)
      .delete(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(204);
  });

  it('returns 404 after soft-delete', async () => {
    const res = await request(app)
      .delete(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });
});
