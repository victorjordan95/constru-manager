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
} from './auth.service';
import { AuthenticatedRequest } from './auth.types';
import { sendPasswordResetEmail } from '../../lib/email';
import { env } from '../../config/env';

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

    // Fetch org subscription status
    let subscriptionStatus: string | null = null;
    if (user.organizationId) {
      const org = await prisma.organization.findUnique({
        where: { id: user.organizationId },
        select: { subscriptionStatus: true },
      });
      subscriptionStatus = org?.subscriptionStatus ?? null;
    }

    const payload = {
      userId: user.id,
      role: user.role,
      organizationId: user.organizationId ?? null,
      subscriptionStatus,
    };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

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

    // Re-fetch subscriptionStatus so the new token reflects latest billing state
    let subscriptionStatus: string | null = payload.subscriptionStatus ?? null;
    if (payload.organizationId) {
      const org = await prisma.organization.findUnique({
        where: { id: payload.organizationId },
        select: { subscriptionStatus: true },
      });
      subscriptionStatus = org?.subscriptionStatus ?? null;
    }
    const accessToken = signAccessToken({
      userId: payload.userId,
      role: payload.role,
      organizationId: payload.organizationId ?? null,
      subscriptionStatus,
    });
    res.json({ accessToken });
  } catch (err: unknown) {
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
    const token = (req as AuthenticatedRequest).cookies?.refreshToken as string | undefined;
    if (token) {
      blacklistRefreshToken(token);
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

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { email } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    // Always return 200 — never reveal whether email exists
    if (!user || !user.isActive) {
      res.json({ message: 'If that email is registered, you will receive a reset link.' });
      return;
    }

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

    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
    await sendPasswordResetEmail(email, resetLink);

    res.json({ message: 'If that email is registered, you will receive a reset link.' });
  } catch (err) {
    next(err);
  }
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

    if (!resetToken || resetToken.usedAt !== null || resetToken.expiresAt < new Date()) {
      res.status(400).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({ where: { id: resetToken.userId }, data: { passwordHash } });
    await prisma.passwordResetToken.update({ where: { id: resetToken.id }, data: { usedAt: new Date() } });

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
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    next(err);
  }
}
