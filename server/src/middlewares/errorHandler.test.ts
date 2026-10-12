import { Request, Response, NextFunction } from 'express';
import { errorHandler, AppError } from './errorHandler';
import { rollbar } from '../lib/rollbar';

jest.mock('../lib/rollbar', () => ({ rollbar: { error: jest.fn() } }));

describe('redactUrl', () => {
  const { redactUrl } = jest.requireActual<typeof import('../lib/rollbar')>('../lib/rollbar');

  it('masks public share tokens and drops the query string', () => {
    expect(redactUrl('https://api.x/public/quotes/abc.def/accept?x=1')).toBe('https://api.x/public/quotes/[token]/accept');
    expect(redactUrl('https://api.x/clients?search=Maria')).toBe('https://api.x/clients');
  });
});

function mockRes() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
}

function fail(err: AppError, req = {} as Request) {
  const res = mockRes();
  errorHandler(err, req, res, jest.fn() as NextFunction);
  return res;
}

describe('errorHandler', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));

  it('reports unexpected errors to Rollbar with the user as person', () => {
    const req = { user: { userId: 'u1', organizationId: 'o1' } } as unknown as Request;
    const err = new Error('boom');

    const res = fail(err, req);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(rollbar.error).toHaveBeenCalledWith(err, req, { code: 'INTERNAL_ERROR', organizationId: 'o1' });
    expect((req as Request & { rollbar_person?: unknown }).rollbar_person).toEqual({ id: 'u1' });
  });

  it('does not report operational 4xx errors', () => {
    const err: AppError = Object.assign(new Error('not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const res = fail(err);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(rollbar.error).not.toHaveBeenCalled();
  });
});
