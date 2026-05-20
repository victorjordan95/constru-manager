# Esqueci minha senha + Trocar senha — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add "forgot password" email-based reset flow and an authenticated "change password" page to the Cantrus app.

**Architecture:** Three new backend handlers (`forgotPassword`, `resetPassword`, `changePassword`) on the existing `authRouter`. DB gets a new `PasswordResetToken` model. Email is sent via Resend SDK. Frontend gains three new pages: `ForgotPasswordPage`, `ResetPasswordPage`, and `ChangePasswordPage` (at `/account`).

**Tech Stack:** Express + Prisma + Zod + Resend SDK (server), React + TanStack Router (client).

---

## File Map

**Create:**
- `server/src/lib/email.ts` — Resend wrapper
- `server/src/features/auth/auth.password.routes.test.ts` — integration tests for new routes
- `client/src/features/auth/ForgotPasswordPage.tsx`
- `client/src/features/auth/ResetPasswordPage.tsx`
- `client/src/features/auth/ChangePasswordPage.tsx`

**Modify:**
- `server/src/prisma/schema.prisma` — add `PasswordResetToken` model + relation on `User`
- `server/src/config/env.schema.ts` — add `RESEND_API_KEY`
- `server/src/features/auth/auth.controller.ts` — add 3 handlers
- `server/src/features/auth/auth.routes.ts` — add 3 routes + limiter
- `client/src/features/auth/api.ts` — add 3 API functions
- `client/src/features/auth/LoginPage.tsx` — add "Esqueceu sua senha?" link
- `client/src/router/index.tsx` — add 3 new routes
- `client/src/layouts/AppLayout.tsx` — add "Minha conta" link to sidebar footer

---

## Task 1: DB Schema + Env + Migration

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Modify: `server/src/config/env.schema.ts`

- [ ] **Step 1: Add `PasswordResetToken` model and update `User`**

In `server/src/prisma/schema.prisma`, add to the `User` model:

```prisma
model User {
  id             String        @id @default(cuid())
  email          String        @unique
  passwordHash   String
  role           Role
  isActive       Boolean       @default(true)
  createdAt      DateTime      @default(now())
  organizationId String?
  organization   Organization? @relation(fields: [organizationId], references: [id])
  passwordResetTokens PasswordResetToken[]
}
```

And add the new model at the end of the file (after `QuoteSelectedClause`):

```prisma
model PasswordResetToken {
  id        String    @id @default(cuid())
  token     String    @unique
  userId    String
  user      User      @relation(fields: [userId], references: [id])
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime  @default(now())
}
```

- [ ] **Step 2: Add `RESEND_API_KEY` to env schema**

In `server/src/config/env.schema.ts`, add to the `envSchema` object:

```ts
RESEND_API_KEY: z.string().min(1),
```

- [ ] **Step 3: Add `RESEND_API_KEY` to your local `.env` file**

Get an API key from resend.com (free plan). Add to `server/.env`:

```
RESEND_API_KEY=re_your_key_here
```

Also add a placeholder to any `.env.example` file if it exists.

- [ ] **Step 4: Run Prisma migration**

```bash
cd server
npx prisma migrate dev --name add_password_reset_token
```

Expected: Migration created and applied. `PasswordResetToken` table exists in DB.

- [ ] **Step 5: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/config/env.schema.ts
git commit -m "feat: add PasswordResetToken model and RESEND_API_KEY env"
```

---

## Task 2: Email Service

**Files:**
- Create: `server/src/lib/email.ts`

- [ ] **Step 1: Install Resend SDK**

```bash
cd server
npm install resend
```

Expected: `resend` appears in `server/package.json` dependencies.

- [ ] **Step 2: Create `server/src/lib/email.ts`**

```ts
import { Resend } from 'resend';
import { env } from '../config/env';

const resend = new Resend(env.RESEND_API_KEY);

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<void> {
  await resend.emails.send({
    from: 'Cantrus <noreply@cantrus.com.br>',
    to,
    subject: 'Redefinição de senha',
    html: `
      <p>Você solicitou a redefinição de senha da sua conta Cantrus.</p>
      <p><a href="${resetLink}">Clique aqui para redefinir sua senha</a></p>
      <p>O link expira em 1 hora. Se você não solicitou a redefinição, ignore este email.</p>
    `,
  });
}
```

> Note: Replace `noreply@cantrus.com.br` with the verified sender domain in your Resend account.

- [ ] **Step 3: Commit**

```bash
git add server/src/lib/email.ts server/package.json server/package-lock.json
git commit -m "feat: add Resend email service wrapper"
```

---

## Task 3: Backend — `forgotPassword` + `resetPassword`

**Files:**
- Modify: `server/src/features/auth/auth.controller.ts`
- Modify: `server/src/features/auth/auth.routes.ts`
- Create: `server/src/features/auth/auth.password.routes.test.ts`

- [ ] **Step 1: Write the failing tests first**

Create `server/src/features/auth/auth.password.routes.test.ts`:

```ts
import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword } from './auth.service';
import * as emailLib from '../../lib/email';

jest.mock('../../lib/email', () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

const UNIQUE = `pwd-reset-${Date.now()}`;
const USER_EMAIL = `${UNIQUE}@test.com`;
const PASSWORD = 'TestPass123!';

let userId: string;
let adminToken: string;

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      email: USER_EMAIL,
      passwordHash: await hashPassword(PASSWORD),
      role: 'ADMIN',
    },
  });
  userId = user.id;

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email: USER_EMAIL, password: PASSWORD });
  adminToken = loginRes.body.accessToken as string;
});

afterAll(async () => {
  await prisma.passwordResetToken.deleteMany({ where: { userId } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.$disconnect();
});

// ─── POST /auth/forgot-password ───────────────────────────────────────────────

describe('POST /auth/forgot-password', () => {
  it('returns 200 even when email does not exist (no info leak)', async () => {
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'nobody@nowhere.com' });
    expect(res.status).toBe(200);
  });

  it('returns 200 and calls sendPasswordResetEmail for a real user', async () => {
    const spy = jest.spyOn(emailLib, 'sendPasswordResetEmail');
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: USER_EMAIL });
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith(USER_EMAIL, expect.stringContaining('/reset-password?token='));
  });

  it('returns 400 VALIDATION_ERROR on invalid email', async () => {
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── POST /auth/reset-password ────────────────────────────────────────────────

describe('POST /auth/reset-password', () => {
  it('returns 400 INVALID_TOKEN for unknown token', async () => {
    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: 'nonexistent-token', newPassword: 'NewPass123!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('resets the password with a valid token and marks it used', async () => {
    // Create a valid token directly in DB
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `valid-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'BrandNew456!' });
    expect(res.status).toBe(200);

    // Token is now marked used
    const used = await prisma.passwordResetToken.findUnique({ where: { id: token.id } });
    expect(used?.usedAt).not.toBeNull();

    // Can now login with new password
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: 'BrandNew456!' });
    expect(loginRes.status).toBe(200);
  });

  it('returns 400 INVALID_TOKEN for an already-used token', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `used-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        usedAt: new Date(),
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'AnotherPass789!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 400 INVALID_TOKEN for an expired token', async () => {
    const token = await prisma.passwordResetToken.create({
      data: {
        token: `expired-token-${Date.now()}`,
        userId,
        expiresAt: new Date(Date.now() - 1000), // already expired
      },
    });

    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: token.token, newPassword: 'Expired123!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 400 VALIDATION_ERROR if newPassword is too short', async () => {
    const res = await request(app)
      .post('/auth/reset-password')
      .send({ token: 'any', newPassword: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── PATCH /auth/change-password ──────────────────────────────────────────────

describe('PATCH /auth/change-password', () => {
  it('returns 401 without auth token', async () => {
    const res = await request(app)
      .patch('/auth/change-password')
      .send({ currentPassword: PASSWORD, newPassword: 'NewPass999!' });
    expect(res.status).toBe(401);
  });

  it('returns 400 INVALID_CURRENT_PASSWORD when current password is wrong', async () => {
    const res = await request(app)
      .patch('/auth/change-password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'NewPass999!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('changes the password successfully', async () => {
    // Reset password back to PASSWORD first via DB
    const { hashPassword: hp } = await import('./auth.service');
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hp(PASSWORD) },
    });

    // Re-login to get fresh token
    const freshLogin = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: PASSWORD });
    const freshToken = freshLogin.body.accessToken as string;

    const res = await request(app)
      .patch('/auth/change-password')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Changed999!' });
    expect(res.status).toBe(200);

    // Can login with new password
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: USER_EMAIL, password: 'Changed999!' });
    expect(loginRes.status).toBe(200);
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
cd server
npx jest auth.password.routes.test.ts --no-coverage
```

Expected: Tests fail with "Cannot find module" or 404 errors (routes don't exist yet).

- [ ] **Step 3: Add `forgotPassword` and `resetPassword` handlers to `auth.controller.ts`**

Add these imports at the top of `server/src/features/auth/auth.controller.ts`:

```ts
import crypto from 'crypto';
import { sendPasswordResetEmail } from '../../lib/email';
```

Add these schemas alongside the existing ones:

```ts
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
```

Add these three functions at the end of the file:

```ts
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
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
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
    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!resetToken || resetToken.usedAt !== null || resetToken.expiresAt < new Date()) {
      res.status(400).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: resetToken.userId },
      data: { passwordHash },
    });

    await prisma.passwordResetToken.update({
      where: { id: resetToken.id },
      data: { usedAt: new Date() },
    });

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
```

- [ ] **Step 4: Add routes to `auth.routes.ts`**

In `server/src/features/auth/auth.routes.ts`, add to the imports:

```ts
import { login, refresh, logout, register, forgotPassword, resetPassword, changePassword } from './auth.controller';
```

Add a new limiter after the existing `refreshLimiter`:

```ts
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: {
    error: 'Too many requests. Try again in 15 minutes.',
    code: 'RATE_LIMITED',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});
```

Add new routes at the end of the file:

```ts
authRouter.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
authRouter.post('/reset-password', resetPassword);
authRouter.patch('/change-password', authenticate, changePassword);
```

- [ ] **Step 5: Run tests to confirm they pass**

```bash
cd server
npx jest auth.password.routes.test.ts --no-coverage
```

Expected: All tests pass. (The `sendPasswordResetEmail` is mocked, so no real email is sent.)

- [ ] **Step 6: Run full test suite to check for regressions**

```bash
cd server
npx jest --no-coverage
```

Expected: All existing tests still pass.

- [ ] **Step 7: Commit**

```bash
git add server/src/features/auth/auth.controller.ts server/src/features/auth/auth.routes.ts server/src/features/auth/auth.password.routes.test.ts
git commit -m "feat(auth): add forgotPassword, resetPassword, changePassword endpoints"
```

---

## Task 4: Frontend API functions

**Files:**
- Modify: `client/src/features/auth/api.ts`

- [ ] **Step 1: Add three new API functions to `client/src/features/auth/api.ts`**

The file currently exports `login` and `logout`. Add at the end:

```ts
export async function forgotPassword(email: string): Promise<void> {
  await axios.post(`${config.apiBaseUrl}/auth/forgot-password`, { email });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await axios.post(`${config.apiBaseUrl}/auth/reset-password`, { token, newPassword });
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.patch('/auth/change-password', { currentPassword, newPassword });
}
```

> Note: `forgotPassword` and `resetPassword` use plain `axios` (no auth token needed). `changePassword` uses the `api` instance that attaches the Bearer token.

- [ ] **Step 2: Commit**

```bash
git add client/src/features/auth/api.ts
git commit -m "feat(auth): add forgotPassword, resetPassword, changePassword API functions"
```

---

## Task 5: `ForgotPasswordPage`

**Files:**
- Create: `client/src/features/auth/ForgotPasswordPage.tsx`

- [ ] **Step 1: Create `client/src/features/auth/ForgotPasswordPage.tsx`**

```tsx
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { forgotPassword } from './api'

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  marginTop: 4,
  boxSizing: 'border-box',
  fontSize: '1rem',
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch {
      setError('Erro ao enviar o email. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-neutral-100)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          width: 360,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', color: 'var(--color-primary)', margin: 0, fontFamily: 'var(--font-family)' }}>
          Cantrus
        </h1>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
          Informe seu email para receber o link de redefinição de senha.
        </p>

        {sent ? (
          <p
            style={{
              color: 'var(--color-success)',
              background: 'var(--color-success-bg)',
              padding: 'var(--space-1)',
              borderRadius: 6,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            Se esse email estiver cadastrado, você receberá um link em breve.
          </p>
        ) : (
          <>
            {error && (
              <p
                style={{
                  color: 'var(--color-danger)',
                  background: 'var(--color-danger-bg)',
                  padding: 'var(--space-1)',
                  borderRadius: 4,
                  margin: 0,
                  fontSize: '0.875rem',
                }}
              >
                {error}
              </p>
            )}
            <label>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                style={inputStyle}
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              style={{
                background: 'var(--color-primary)',
                color: 'var(--color-surface)',
                border: 'none',
                padding: 'var(--space-1) var(--space-2)',
                borderRadius: 4,
                cursor: loading ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                fontSize: '1rem',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? 'Enviando...' : 'Enviar link'}
            </button>
          </>
        )}

        <Link
          to="/login"
          style={{ fontSize: '0.875rem', color: 'var(--color-primary)', textAlign: 'center' }}
        >
          Voltar para o login
        </Link>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add client/src/features/auth/ForgotPasswordPage.tsx
git commit -m "feat(auth): add ForgotPasswordPage"
```

---

## Task 6: `ResetPasswordPage`

**Files:**
- Create: `client/src/features/auth/ResetPasswordPage.tsx`

- [ ] **Step 1: Create `client/src/features/auth/ResetPasswordPage.tsx`**

```tsx
import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { resetPassword } from './api'

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  marginTop: 4,
  boxSizing: 'border-box',
  fontSize: '1rem',
}

export function ResetPasswordPage() {
  const search = useSearch({ from: '/reset-password' })
  const token = (search as { token?: string }).token ?? ''
  const navigate = useNavigate()

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (newPassword.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)
    try {
      await resetPassword(token, newPassword)
      setSuccess(true)
      setTimeout(() => { void navigate({ to: '/login' }) }, 2000)
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      if (code === 'INVALID_TOKEN') {
        setError('Link inválido ou expirado. Solicite um novo.')
      } else {
        setError('Erro ao redefinir a senha. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-neutral-100)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          width: 360,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', color: 'var(--color-primary)', margin: 0, fontFamily: 'var(--font-family)' }}>
          Cantrus
        </h1>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
          Defina sua nova senha.
        </p>

        {success ? (
          <p
            style={{
              color: 'var(--color-success)',
              background: 'var(--color-success-bg)',
              padding: 'var(--space-1)',
              borderRadius: 6,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            Senha redefinida com sucesso! Redirecionando para o login...
          </p>
        ) : (
          <>
            {error && (
              <p
                style={{
                  color: 'var(--color-danger)',
                  background: 'var(--color-danger-bg)',
                  padding: 'var(--space-1)',
                  borderRadius: 4,
                  margin: 0,
                  fontSize: '0.875rem',
                }}
              >
                {error}
              </p>
            )}
            <label>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Nova senha</span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                style={inputStyle}
              />
            </label>
            <label>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Confirmar nova senha</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                style={inputStyle}
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              style={{
                background: 'var(--color-primary)',
                color: 'var(--color-surface)',
                border: 'none',
                padding: 'var(--space-1) var(--space-2)',
                borderRadius: 4,
                cursor: loading ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                fontSize: '1rem',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? 'Salvando...' : 'Redefinir senha'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add client/src/features/auth/ResetPasswordPage.tsx
git commit -m "feat(auth): add ResetPasswordPage"
```

---

## Task 7: `ChangePasswordPage`

**Files:**
- Create: `client/src/features/auth/ChangePasswordPage.tsx`

- [ ] **Step 1: Create `client/src/features/auth/ChangePasswordPage.tsx`**

```tsx
import { useState } from 'react'
import { changePassword } from './api'

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  marginTop: 4,
  boxSizing: 'border-box',
  fontSize: '1rem',
}

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (newPassword.length < 8) {
      setError('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)
    try {
      await changePassword(currentPassword, newPassword)
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      if (code === 'INVALID_CURRENT_PASSWORD') {
        setError('Senha atual incorreta.')
      } else {
        setError('Erro ao alterar a senha. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 480 }}>
      <h2 style={{ marginTop: 0, marginBottom: 'var(--space-3)', fontSize: '1.125rem' }}>
        Alterar senha
      </h2>
      <form
        onSubmit={handleSubmit}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        {success && (
          <p
            style={{
              color: 'var(--color-success)',
              background: 'var(--color-success-bg)',
              padding: 'var(--space-1)',
              borderRadius: 6,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            Senha alterada com sucesso!
          </p>
        )}
        {error && (
          <p
            style={{
              color: 'var(--color-danger)',
              background: 'var(--color-danger-bg)',
              padding: 'var(--space-1)',
              borderRadius: 4,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            {error}
          </p>
        )}
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Senha atual</span>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
            style={inputStyle}
          />
        </label>
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Nova senha</span>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
            style={inputStyle}
          />
        </label>
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Confirmar nova senha</span>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
            style={inputStyle}
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          style={{
            background: 'var(--color-primary)',
            color: 'var(--color-surface)',
            border: 'none',
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 4,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontWeight: 600,
            fontSize: '1rem',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? 'Salvando...' : 'Alterar senha'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add client/src/features/auth/ChangePasswordPage.tsx
git commit -m "feat(auth): add ChangePasswordPage"
```

---

## Task 8: Wire up frontend routes + nav

**Files:**
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/features/auth/LoginPage.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Add imports to `client/src/router/index.tsx`**

Add these three imports alongside the other page imports:

```ts
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
```

- [ ] **Step 2: Add the three route definitions in `client/src/router/index.tsx`**

After `loginRoute`, add:

```ts
const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
})

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
})

const accountRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/account',
  component: ChangePasswordPage,
})
```

- [ ] **Step 3: Add the routes to the route tree in `client/src/router/index.tsx`**

In `rootRoute.addChildren`, add `forgotPasswordRoute` and `resetPasswordRoute` alongside `loginRoute`, and add `accountRoute` inside `authenticatedRoute`. Replace the entire `routeTree` constant:

```ts
const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  landingRoute,
  signupRoute,
  subscriptionRequiredRoute,
  authenticatedRoute.addChildren([
    homeRoute,
    clientsRoute,
    clientCreateRoute,
    clientEditRoute,
    productsRoute,
    productCreateRoute,
    productEditRoute,
    kitsRoute,
    kitCreateRoute,
    kitEditRoute,
    quotesRoute,
    quoteCreateRoute,
    quoteDetailRoute,
    quoteAddVersionRoute,
    fixedExpensesRoute,
    fixedExpenseCreateRoute,
    fixedExpenseEditRoute,
    financeDashboardRoute,
    dreRoute,
    usersRoute,
    userCreateRoute,
    organizationsRoute,
    settingsRoute,
    clausesRoute,
    accountRoute,
  ]),
])
```

- [ ] **Step 4: Add "Esqueceu sua senha?" link to `LoginPage.tsx`**

In `client/src/features/auth/LoginPage.tsx`, the file already imports from `@tanstack/react-router`. Change the existing import line from:

```ts
import { useNavigate, useSearch } from '@tanstack/react-router'
```

to:

```ts
import { useNavigate, useSearch, Link } from '@tanstack/react-router'
```

Inside the form, after the password `<label>` block and before the submit `<button>`, add:

```tsx
<div style={{ textAlign: 'right' }}>
  <Link
    to="/forgot-password"
    style={{ fontSize: '0.8125rem', color: 'var(--color-primary)' }}
  >
    Esqueceu sua senha?
  </Link>
</div>
```

- [ ] **Step 5: Add "Minha conta" link to sidebar in `AppLayout.tsx`**

In `client/src/layouts/AppLayout.tsx`, add this icon path to the `icons` object:

```ts
account: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
```

In the sidebar footer `<div>`, add a "Minha conta" link **above** the version/role row. The full footer `<div>` becomes:

```tsx
<div style={{ borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
  <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 var(--space-1) 0', display: 'flex', flexDirection: 'column', gap: 2 }}>
    <NavItem to="/account" label="Minha conta" iconPath={icons.account} onClick={close} currentPath={path} />
  </ul>
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
    <p style={{ fontSize: '0.72rem', margin: 0, opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{user?.role}</p>
    <span style={{ fontSize: '0.68rem', opacity: 0.35, letterSpacing: '0.03em' }}>v{__APP_VERSION__}</span>
  </div>
  <button
    onClick={() => void handleLogout()}
    style={{ background: 'none', border: '1px solid rgba(255,255,255,0.3)', color: 'var(--color-surface)', padding: '6px var(--space-1)', borderRadius: 4, cursor: 'pointer', width: '100%', fontSize: '0.875rem', opacity: 0.8 }}
  >
    Sair
  </button>
</div>
```

- [ ] **Step 6: Build the client to confirm no TypeScript errors**

```bash
cd client
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 7: Commit**

```bash
git add client/src/router/index.tsx client/src/features/auth/LoginPage.tsx client/src/layouts/AppLayout.tsx
git commit -m "feat(auth): wire up forgot/reset/change-password routes and nav links"
```

---

## Task 9: Smoke test the full flow

- [ ] **Step 1: Start the dev servers**

In one terminal: `cd server && npm run dev`
In another: `cd client && npm run dev`

- [ ] **Step 2: Test "Esqueci minha senha" flow**

1. Go to `/login` — confirm "Esqueceu sua senha?" link appears below the password field.
2. Click it → `/forgot-password` loads.
3. Enter your email and submit → success message appears.
4. Check your email inbox for the reset link.
5. Click the link → `/reset-password?token=...` loads.
6. Enter a new password and confirm → success message, then redirect to `/login` after 2 seconds.
7. Log in with the new password → works.

- [ ] **Step 3: Test "Minha conta" flow**

1. Log in → sidebar shows "Minha conta" link in the footer.
2. Click it → `/account` loads with the change password form.
3. Enter wrong current password → "Senha atual incorreta." error appears.
4. Enter correct current password + new password → "Senha alterada com sucesso!".
5. Log out, log in with new password → works.

- [ ] **Step 4: Final commit if needed**

If you made any minor tweaks during smoke testing, commit them:

```bash
git add -p
git commit -m "fix(auth): minor adjustments from smoke testing"
```
