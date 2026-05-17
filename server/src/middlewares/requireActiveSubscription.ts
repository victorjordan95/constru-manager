import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../features/auth/auth.types';

const ALLOWED_STATUSES = new Set(['trialing', 'active']);

export function requireActiveSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const status = req.user?.subscriptionStatus ?? null;
  if (ALLOWED_STATUSES.has(status ?? '')) {
    next();
    return;
  }
  res.status(402).json({
    error: 'Active subscription required',
    code: 'SUBSCRIPTION_REQUIRED',
  });
}
