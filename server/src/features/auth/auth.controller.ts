import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  blacklistRefreshToken,
  isRefreshTokenBlacklisted,
  hashRefreshToken,
  getTokenExpirationDate,
} from './auth.service';
import { AuthenticatedRequest } from './auth.types';
import { sendPasswordResetEmail } from '../../lib/email';
import { env } from '../../config/env';
import { rollbar } from '../../lib/rollbar';

// In production the SPA and the API are on different origins, so the refresh
// cookie is cross-site: SameSite=Strict makes the browser drop it and the user
// is kicked to /login as soon as the access token expires.
const isProduction = env.NODE_ENV === 'production';

// Deleting the cookie only works when the attributes match the ones it was set
// with — a cross-site Set-Cookie without SameSite=None; Secure is rejected.
const COOKIE_ATTRIBUTES = {
  httpOnly: true,
  sameSite: isProduction ? ('none' as const) : ('strict' as const),
  secure: isProduction,
  path: '/auth',
};

const COOKIE_OPTIONS = {
  ...COOKIE_ATTRIBUTES,
  // Without maxAge this is a session cookie: closing the browser logs the user
  // out even though the refresh token itself is still valid. Mirrors the
  // default JWT_REFRESH_EXPIRES_IN (7d) — a mismatch only costs an extra login,
  // since the token inside is what actually decides validity.
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['ADMIN', 'SALES', 'FINANCE'] as const),
  organizationId: z.string().optional(),
});

type RefreshFailureCode = 'INVALID_TOKEN' | 'TOKEN_EXPIRED' | 'TOKEN_REUSED';

function throwRefreshFailure(code: RefreshFailureCode): never {
  const messages: Record<RefreshFailureCode, string> = {
    INVALID_TOKEN: 'Invalid token',
    TOKEN_EXPIRED: 'Refresh token expired',
    TOKEN_REUSED: 'Token has already been used',
  };
  throw Object.assign(new Error(messages[code]), {
    name: 'RefreshTokenError',
    code,
  });
}

async function getSubscriptionStatus(
  organizationId: string | null,
  fallback: string | null,
): Promise<string | null> {
  if (!organizationId) return fallback;

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { subscriptionStatus: true },
  });
  return organization?.subscriptionStatus ?? null;
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
      return;
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
      return;
    }

    const subscriptionStatus = await getSubscriptionStatus(user.organizationId, null);
    const sessionId = crypto.randomUUID();

    const payload = {
      userId: user.id,
      role: user.role,
      organizationId: user.organizationId ?? null,
      subscriptionStatus,
      sessionId,
    };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    await prisma.authSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: getTokenExpirationDate(refreshToken),
      },
    });

    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
    res.json({ accessToken });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.refreshToken as string | undefined;
    if (!token) {
      res.status(401).json({ error: 'No refresh token', code: 'INVALID_TOKEN' });
      return;
    }

    if (isRefreshTokenBlacklisted(token)) {
      res.status(401).json({ error: 'Token has been revoked', code: 'TOKEN_BLACKLISTED' });
      return;
    }

    const payload = verifyRefreshToken(token);

    // Tokens issued before persistent sessions remain temporarily readable so
    // existing clients can obtain a new session-bound token.
    if (!payload.sessionId) {
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, role: true, organizationId: true, isActive: true },
      });
      const tokenMatchesUser = user
        && user.isActive
        && user.role === payload.role
        && user.organizationId === payload.organizationId;
      if (!tokenMatchesUser) throwRefreshFailure('INVALID_TOKEN');

      const subscriptionStatus = await getSubscriptionStatus(
        user.organizationId,
        payload.subscriptionStatus ?? null,
      );
      const sessionId = crypto.randomUUID();
      const nextPayload = {
        userId: user.id,
        role: user.role,
        organizationId: user.organizationId ?? null,
        subscriptionStatus,
        sessionId,
      };
      const nextRefreshToken = signRefreshToken(nextPayload);
      await prisma.authSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          tokenHash: hashRefreshToken(nextRefreshToken),
          expiresAt: getTokenExpirationDate(nextRefreshToken),
        },
      });
      res.cookie('refreshToken', nextRefreshToken, COOKIE_OPTIONS);
      res.json({ accessToken: signAccessToken(nextPayload) });
      return;
    }

    const session = await prisma.authSession.findUnique({
      where: { id: payload.sessionId },
      include: {
        user: {
          select: { id: true, role: true, organizationId: true, isActive: true },
        },
      },
    });
    if (!session || session.userId !== payload.userId) {
      throwRefreshFailure('INVALID_TOKEN');
    }
    if (session.revokedAt || session.tokenHash !== hashRefreshToken(token)) {
      throwRefreshFailure('TOKEN_REUSED');
    }
    if (session.expiresAt <= new Date()) {
      throwRefreshFailure('TOKEN_EXPIRED');
    }

    const user = session.user;
    const tokenMatchesUser = user.isActive
      && user.role === payload.role
      && user.organizationId === payload.organizationId;
    if (!tokenMatchesUser) throwRefreshFailure('INVALID_TOKEN');

    const subscriptionStatus = await getSubscriptionStatus(
      user.organizationId,
      payload.subscriptionStatus ?? null,
    );
    const nextSessionId = crypto.randomUUID();
    const nextPayload = {
      userId: user.id,
      role: user.role,
      organizationId: user.organizationId ?? null,
      subscriptionStatus,
      sessionId: nextSessionId,
    };
    const nextRefreshToken = signRefreshToken(nextPayload);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const revoked = await tx.authSession.updateMany({
        where: {
          id: session.id,
          userId: user.id,
          tokenHash: hashRefreshToken(token),
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now, lastUsedAt: now },
      });
      if (revoked.count !== 1) throwRefreshFailure('TOKEN_REUSED');

      await tx.authSession.create({
        data: {
          id: nextSessionId,
          userId: user.id,
          tokenHash: hashRefreshToken(nextRefreshToken),
          expiresAt: getTokenExpirationDate(nextRefreshToken),
        },
      });
    });

    res.cookie('refreshToken', nextRefreshToken, COOKIE_OPTIONS);
    res.json({ accessToken: signAccessToken(nextPayload) });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'RefreshTokenError') {
      const code = (err as Error & { code: RefreshFailureCode }).code;
      res.status(401).json({ error: err.message, code });
      return;
    }
    if (err instanceof Error && err.name === 'TokenExpiredError') {
      res.status(401).json({ error: 'Refresh token expired', code: 'TOKEN_EXPIRED' });
      return;
    }
    if (err instanceof Error && err.name === 'JsonWebTokenError') {
      res.status(401).json({ error: 'Invalid token', code: 'INVALID_TOKEN' });
      return;
    }
    next(err);
  }
}

export async function logout(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authRequest = req as AuthenticatedRequest;
    const token = authRequest.cookies?.refreshToken as string | undefined;
    if (token) {
      blacklistRefreshToken(token);
    }

    const sessionIds = new Set<string>();
    if (authRequest.user.sessionId) sessionIds.add(authRequest.user.sessionId);
    if (token) {
      try {
        const refreshPayload = verifyRefreshToken(token);
        if (
          refreshPayload.sessionId
          && refreshPayload.userId === authRequest.user.userId
        ) {
          sessionIds.add(refreshPayload.sessionId);
        }
      } catch {
        // Logout remains idempotent even when the refresh cookie is malformed.
      }
    }
    if (sessionIds.size > 0) {
      await prisma.authSession.updateMany({
        where: {
          id: { in: [...sessionIds] },
          userId: authRequest.user.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie('refreshToken', COOKIE_ATTRIBUTES);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { email, password, role, organizationId: bodyOrgId } = parsed.data;
    const { organizationId: userOrgId, role: callerRole } = (req as AuthenticatedRequest).user;
    // ADMIN can only create users within their own org; SUPER_ADMIN may specify any org
    const organizationId =
      callerRole === 'SUPER_ADMIN' ? (bodyOrgId ?? userOrgId ?? undefined) : (userOrgId ?? undefined);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: 'Email already in use', code: 'EMAIL_TAKEN' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, role, organizationId },
      select: { id: true, email: true, role: true, isActive: true, createdAt: true },
    });

    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
}

export function forgotPassword(req: Request, res: Response): void {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
    return;
  }

  // Respond before any lookup or SMTP round-trip so response time never reveals whether the
  // email is registered. Failures surface in Rollbar instead of the response.
  res.json({ message: 'If that email is registered, you will receive a reset link.' });
  issuePasswordReset(parsed.data.email).catch((err) => {
    console.error('[forgot-password]', err);
    rollbar.error(err);
  });
}

export async function issuePasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return;

  // Invalidate any pending tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = crypto.randomBytes(32).toString('hex');
  await prisma.passwordResetToken.create({
    data: {
      token,
      userId: user.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  await sendPasswordResetEmail(email, `${env.FRONTEND_URL}/reset-password?token=${token}`);
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { token, newPassword } = parsed.data;
    const resetToken = await prisma.passwordResetToken.findUnique({ where: { token } });
    const now = new Date();

    if (!resetToken || resetToken.usedAt !== null || resetToken.expiresAt <= now) {
      res.status(400).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    const resetSucceeded = await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetToken.id,
          token,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return false;

      await tx.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      await tx.authSession.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    }, { maxWait: 10000, timeout: 15000 });

    if (!resetSucceeded) {
      res.status(400).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
      return;
    }

    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { currentPassword, newPassword } = parsed.data;
    const { userId } = (req as AuthenticatedRequest).user;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }

    const isValid = await verifyPassword(currentPassword, user.passwordHash);
    if (!isValid) {
      res.status(400).json({ error: 'Current password is incorrect', code: 'INVALID_CURRENT_PASSWORD' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    next(err);
  }
}
