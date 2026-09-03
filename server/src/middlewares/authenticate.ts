import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../features/auth/auth.service';
import { AuthenticatedRequest } from '../features/auth/auth.types';
import { prisma } from '../lib/prisma';

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): void | Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Missing or invalid Authorization header',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const token = authHeader.slice(7);

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    res.status(401).json({
      error: 'Invalid or expired token',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  return prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, role: true, organizationId: true, isActive: true },
  }).then(async (user) => {
    const tokenMatchesUser = user
      && user.isActive
      && user.role === payload.role
      && user.organizationId === payload.organizationId;

    let sessionIsActive = true;
    if (tokenMatchesUser && payload.sessionId) {
      const session = await prisma.authSession.findUnique({
        where: { id: payload.sessionId },
        select: { userId: true, revokedAt: true, expiresAt: true },
      });
      sessionIsActive = Boolean(
        session
        && session.userId === payload.userId
        && session.revokedAt === null
        && session.expiresAt > new Date(),
      );
    }

    if (!tokenMatchesUser || !sessionIsActive) {
      res.status(401).json({
        error: 'Invalid or expired token',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    (req as AuthenticatedRequest).user = payload;
    next();
  }).catch((err: unknown) => {
    next(err);
  });
}
