import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../features/auth/auth.types';

const ALLOWED_STATUSES = new Set(['trialing', 'active']);

export function requireActiveSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const user = (req as AuthenticatedRequest).user;
  if (!user) {
    res.status(401).json({ error: 'Unauthenticated', code: 'UNAUTHORIZED' });
    return;
  }
  if (user.role === 'SUPER_ADMIN') {
    next();
    return;
  }
  const status = user.subscriptionStatus;
  if (ALLOWED_STATUSES.has(status ?? '')) {
    next();
    return;
  }
  res.status(402).json({
    error: 'Active subscription required',
    code: 'SUBSCRIPTION_REQUIRED',
  });
}
