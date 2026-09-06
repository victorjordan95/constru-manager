import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { stripe } from '../../lib/stripe';
import { signAccessToken } from '../auth/auth.service';

afterEach(() => jest.restoreAllMocks());

describe('billing portal permissions', () => {
  it.each(['SALES', 'FINANCE', 'ADMIN'] as const)('checks the %s role before granting billing access', async (role) => {
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: 'user', role, organizationId: 'org', isActive: true } as never);
    jest.spyOn(prisma.organization, 'findUnique').mockResolvedValue({ stripeCustomerId: 'cus_test' } as never);
    jest.spyOn(stripe.billingPortal.sessions, 'create').mockResolvedValue({ url: 'https://billing.stripe.com/test' } as never);
    const token = signAccessToken({ userId: 'user', role, organizationId: 'org', subscriptionStatus: 'active' });
    const response = await request(app).post('/billing/portal').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(role === 'ADMIN' ? 200 : 403);
    if (role !== 'ADMIN') expect(response.body.code).toBe('FORBIDDEN');
  });
});
