import { Response, NextFunction } from 'express';
import { requireActiveSubscription } from './requireActiveSubscription';
import { AuthenticatedRequest } from '../features/auth/auth.types';

function mockRes() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
}

function makeReq(subscriptionStatus: string | null): AuthenticatedRequest {
  return {
    user: { userId: 'u1', role: 'ADMIN', organizationId: 'org1', subscriptionStatus },
  } as AuthenticatedRequest;
}

describe('requireActiveSubscription middleware', () => {
  it('calls next() when subscriptionStatus is trialing', () => {
    const req = makeReq('trialing');
    const res = mockRes();
    const next = jest.fn() as NextFunction;
    requireActiveSubscription(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('calls next() when subscriptionStatus is active', () => {
    const req = makeReq('active');
    const res = mockRes();
    const next = jest.fn() as NextFunction;
    requireActiveSubscription(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('returns 402 SUBSCRIPTION_REQUIRED when status is past_due', () => {
    const req = makeReq('past_due');
    const res = mockRes();
    const next = jest.fn() as NextFunction;
    requireActiveSubscription(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'SUBSCRIPTION_REQUIRED' }),
    );
  });

  it('returns 402 SUBSCRIPTION_REQUIRED when status is canceled', () => {
    const req = makeReq('canceled');
    const res = mockRes();
    const next = jest.fn() as NextFunction;
    requireActiveSubscription(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
  });

  it('returns 402 SUBSCRIPTION_REQUIRED when status is null', () => {
    const req = makeReq(null);
    const res = mockRes();
    const next = jest.fn() as NextFunction;
    requireActiveSubscription(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
  });
});
