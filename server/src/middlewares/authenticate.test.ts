import { Request, Response, NextFunction } from 'express';
import { authenticate } from './authenticate';
import { signAccessToken } from '../features/auth/auth.service';
import { AuthenticatedRequest } from '../features/auth/auth.types';
import { prisma } from '../lib/prisma';

jest.mock('../lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

function mockRes() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

const validPayload = { userId: 'user-1', role: 'ADMIN' as const, organizationId: null, subscriptionStatus: null };

beforeEach(() => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    id: validPayload.userId,
    role: validPayload.role,
    organizationId: validPayload.organizationId,
    isActive: true,
  } as never);
});

describe('authenticate middleware', () => {
  it('calls next() and injects req.user with valid Bearer token', async () => {
    const token = signAccessToken(validPayload);
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.userId).toBe(validPayload.userId);
    expect(req.user.role).toBe(validPayload.role);
  });

  it('returns 401 when Authorization header is missing', async () => {
    const req = { headers: {} } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'UNAUTHORIZED' }),
    );
  });

  it('returns 401 when token is invalid', async () => {
    const req = {
      headers: { authorization: 'Bearer not.a.valid.token' },
    } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 401 when the token user is inactive', async () => {
    jest.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-1',
      role: 'ADMIN',
      organizationId: 'org-1',
      isActive: false,
    } as never);
    const token = signAccessToken({
      userId: 'user-1',
      role: 'ADMIN',
      organizationId: 'org-1',
      subscriptionStatus: null,
    });
    const req = { headers: { authorization: `Bearer ${token}` } } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'UNAUTHORIZED' }));
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when the token organization differs from the database', async () => {
    jest.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-1',
      role: 'ADMIN',
      organizationId: 'org-2',
      isActive: true,
    } as never);
    const token = signAccessToken({
      userId: 'user-1',
      role: 'ADMIN',
      organizationId: 'org-1',
      subscriptionStatus: null,
    });
    const req = { headers: { authorization: `Bearer ${token}` } } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when the token role differs from the database', async () => {
    jest.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-1',
      role: 'SALES',
      organizationId: null,
      isActive: true,
    } as never);
    const token = signAccessToken(validPayload);
    const req = { headers: { authorization: `Bearer ${token}` } } as AuthenticatedRequest;
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
