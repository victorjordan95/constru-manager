import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../auth/auth.service';
import { signAccessToken } from '../auth/auth.service';

const UNIQUE = `billing-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}@test.com`;
const PASSWORD = 'TestPass123!';

let orgId: string;
let adminToken: string;

beforeAll(async () => {
  const org = await prisma.organization.create({
    data: { name: 'Billing Test Org', subscriptionStatus: 'active' },
  });
  orgId = org.id;

  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(PASSWORD),
      role: 'ADMIN',
      organizationId: orgId,
    },
  });

  adminToken = signAccessToken({
    userId: 'test-user',
    role: 'ADMIN',
    organizationId: orgId,
    subscriptionStatus: 'active',
  });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: 'Billing Test Org' } });
  await prisma.$disconnect();
});

describe('POST /auth/signup', () => {
  it('returns 400 VALIDATION_ERROR when companyName is missing', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ email: 'new@test.com', password: 'Pass123456!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR when password is too short', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ companyName: 'Acme', email: 'new@test.com', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 EMAIL_TAKEN when email already exists', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ companyName: 'Acme', email: ADMIN_EMAIL, password: 'Pass123456!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });
});

describe('POST /billing/portal', () => {
  it('returns 401 without auth token', async () => {
    const res = await request(app).post('/billing/portal');
    expect(res.status).toBe(401);
  });
});
