import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, refresh, logout, register, forgotPassword, resetPassword, changePassword } from './auth.controller';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import { signup } from '../billing/billing.controller';
import { createDatabaseRateLimitStore } from '../../lib/database-rate-limit-store';

const AUTH_WINDOW_MS = 15 * 60 * 1000;

const loginLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: 5,
  store: createDatabaseRateLimitStore({ bucket: 'auth-login', windowMs: AUTH_WINDOW_MS }),
  message: {
    error: 'Too many login attempts. Try again in 15 minutes.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

const refreshLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: 30,
  store: createDatabaseRateLimitStore({ bucket: 'auth-refresh', windowMs: AUTH_WINDOW_MS }),
  message: {
    error: 'Too many token refresh attempts. Try again in 15 minutes.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

const forgotPasswordLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: 5,
  store: createDatabaseRateLimitStore({ bucket: 'auth-forgot-password', windowMs: AUTH_WINDOW_MS }),
  message: {
    error: 'Too many requests. Try again in 15 minutes.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, login);
authRouter.post('/refresh', refreshLimiter, refresh);
authRouter.post('/logout', authenticate, logout);
authRouter.post('/register', authenticate, authorize('ADMIN', 'SUPER_ADMIN'), register);
authRouter.post('/signup', signup);
authRouter.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
authRouter.post('/reset-password', resetPassword);
authRouter.patch('/change-password', authenticate, changePassword);
