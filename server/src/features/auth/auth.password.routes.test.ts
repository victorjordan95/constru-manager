import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, verifyAccessToken } from './auth.service';
import * as emailLib from '../../lib/email';

jest.mock('../../lib/email', () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

jest.setTimeout(60000);

const UNIQUE = `pwd-reset-${Date.now()}`;
const USER_EMAIL = `${UNIQUE}@test.com`;
const PASSWORD = 'TestPass123!';

let userId: string;
let adminToken: string;

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      email: USER_EMAIL,
      passwordHash: await hashPassword(PASSWORD),
      role: 'ADMIN',
    },
  });
  userId = user.id;

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email: USER_EMAIL, password: PASSWORD });
  adminToken = loginRes.body.accessToken as string;
});

afterAll(async () => {
  await prisma.passwordResetToken.deleteMany({ where: { userId } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.$disconnect();
});

// ─── POST /auth/forgot-password ───────────────────────────────────────────────

describe('POST /auth/forgot-password', () => {
  it('returns 200 even when email does not exist (no info leak)', async () => {
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'nobody@nowhere.com' });
    expect(res.status).toBe(200);
  });

  it('returns 200 and calls sendPasswordResetEmail for a real user', async () => {
    const spy = jest.spyOn(emailLib, 'sendPasswordResetEmail');
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: USER_EMAIL });
    expect(res.status).toBe(200);
    // The reset is issued after the response is sent.
    for (let i = 0; i < 100 && !spy.mock.calls.length; i++) await new Promise((r) => setTimeout(r, 20));
    expect(spy).toHaveBeenCalledWith(USER_EMAIL, expect.stringContaining('/reset-password?token='));
  });

  it('returns 400 VALIDATION_ERROR on invalid email', async () => {
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── POST /auth/reset-password ────────────────────────────────────────────────

describe('POST /auth/reset-password', () => {
  it('returns 400 INVALID_TOKEN for unknown token', async () => {
    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: 'nonexistent-token', newPassword: 'NewPass123!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('resets the password with a valid token and marks it used', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `valid-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'BrandNew456!' });
    expect(res.status).toBe(200);

    const used = await prisma.passwordResetToken.findUnique({ where: { id: token.id } });
    expect(used?.usedAt).not.toBeNull();

    const oldSessionId = verifyAccessToken(adminToken).sessionId;
    const oldSession = oldSessionId
      ? await prisma.authSession.findUnique({ where: { id: oldSessionId } })
      : null;
    expect(oldSession?.revokedAt).not.toBeNull();

    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: 'BrandNew456!' });
    expect(loginRes.status).toBe(200);
    adminToken = loginRes.body.accessToken as string;
  });

  it('allows a reset token to be consumed only once under concurrent requests', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `concurrent-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const responses = await Promise.all([
      request(app)
        .post('/auth/reset-password')
        .send({ token: token.token, newPassword: 'Concurrent123!' }),
      request(app)
        .post('/auth/reset-password')
        .send({ token: token.token, newPassword: 'Concurrent456!' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    expect(responses.find((response) => response.status === 400)?.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 400 INVALID_TOKEN for an already-used token', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `used-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        usedAt: new Date(),
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'AnotherPass789!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 400 INVALID_TOKEN for an expired token', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `expired-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'Expired123!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 400 VALIDATION_ERROR if newPassword is too short', async () => {
    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: 'any', newPassword: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── PATCH /auth/change-password ──────────────────────────────────────────────

describe('PATCH /auth/change-password', () => {
  it('returns 401 without auth token', async () => {
    const res = await request(app)
      .patch('/auth/change-password')
      .send({ currentPassword: PASSWORD, newPassword: 'NewPass999!' });
    expect(res.status).toBe(401);
  });

  it('returns 400 INVALID_CURRENT_PASSWORD when current password is wrong', async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(PASSWORD) },
    });
    const freshLogin = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: PASSWORD });
    const freshToken = freshLogin.body.accessToken as string;

    const res = await request(app)
      .patch('/auth/change-password')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'NewPass999!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('changes the password successfully', async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(PASSWORD) },
    });

    const freshLogin = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: PASSWORD });
    const freshToken = freshLogin.body.accessToken as string;

    const res = await request(app)
      .patch('/auth/change-password')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Changed999!' });
    expect(res.status).toBe(200);

    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: 'Changed999!' });
    expect(loginRes.status).toBe(200);

    const oldSessionId = verifyAccessToken(freshToken).sessionId;
    const oldSession = oldSessionId
      ? await prisma.authSession.findUnique({ where: { id: oldSessionId } })
      : null;
    expect(oldSession?.revokedAt).not.toBeNull();
  });
});
