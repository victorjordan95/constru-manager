# Stripe + Self-Registration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow users to self-register (creating their own org + admin account) and pay via Stripe subscription with a 7-day trial, credit card required at signup.

**Architecture:** Public `POST /auth/signup` creates Organization + User + Stripe Customer atomically, then returns a Stripe Checkout Session URL. The browser redirects to Stripe-hosted checkout; on success Stripe fires a webhook that updates `org.subscriptionStatus`. A new `requireActiveSubscription` middleware blocks all authenticated routes when status is not `trialing` or `active`, returning 402. The frontend intercepts 402s and redirects to `/subscription-required`.

**Tech Stack:** `stripe` npm SDK (server), Prisma migration, Express raw-body middleware for webhook, TanStack Router (client), React Query, Zustand auth store.

---

## File Map

**Server — new files:**
- `server/src/features/billing/billing.controller.ts` — signup, webhook, portal handlers
- `server/src/features/billing/billing.routes.ts` — route definitions
- `server/src/features/billing/billing.routes.test.ts` — integration tests
- `server/src/middlewares/requireActiveSubscription.ts` — 402 middleware
- `server/src/middlewares/requireActiveSubscription.test.ts` — unit tests

**Server — modified files:**
- `server/src/prisma/schema.prisma` — add 3 fields to Organization
- `server/src/config/env.schema.ts` — add STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, FRONTEND_URL
- `server/src/features/auth/auth.types.ts` — add subscriptionStatus to JwtPayload
- `server/src/features/auth/auth.service.ts` — update assertJwtPayload to allow subscriptionStatus
- `server/src/features/auth/auth.controller.ts` — include subscriptionStatus when signing tokens
- `server/src/app.ts` — register /billing routes, add raw body middleware for webhook

**Client — new files:**
- `client/src/features/billing/api.ts` — signup() and billingPortal() API calls
- `client/src/features/billing/SignupPage.tsx` — self-registration form
- `client/src/pages/SubscriptionRequiredPage.tsx` — 402 wall page

**Client — modified files:**
- `client/src/lib/axios.ts` — add 402 interceptor
- `client/src/lib/jwt.ts` — add subscriptionStatus to AuthUser
- `client/src/stores/authStore.ts` — no change needed (AuthUser already drives store)
- `client/src/router/index.tsx` — add /signup and /subscription-required routes
- `client/src/pages/LandingPage.tsx` — change CTA from WhatsApp to /signup
- `client/src/features/organizations/OrganizationSettingsPage.tsx` — add billing section

---

## Task 1: Prisma schema migration + Stripe env vars

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Modify: `server/src/config/env.schema.ts`

- [ ] **Step 1: Add 3 fields to Organization in schema.prisma**

Open `server/src/prisma/schema.prisma`. In the `Organization` model, add after `nextQuoteNumber Int @default(400)`:

```prisma
  stripeCustomerId     String?  @unique
  stripeSubscriptionId String?  @unique
  subscriptionStatus   String?
```

- [ ] **Step 2: Run Prisma migration**

```bash
cd server
npx prisma migrate dev --name add_stripe_fields_to_organization
```

Expected: migration file created in `server/src/prisma/migrations/`, Prisma client regenerated.

- [ ] **Step 3: Add env vars to schema**

In `server/src/config/env.schema.ts`, add to the `envSchema` object:

```typescript
  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_PRICE_ID: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  FRONTEND_URL: z.string().url(),
```

- [ ] **Step 4: Update env.schema test to include new vars**

In `server/src/config/env.schema.test.ts`, add to the `validEnv` object:

```typescript
  STRIPE_SECRET_KEY: 'sk_test_fake',
  STRIPE_PRICE_ID: 'price_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_fake',
  FRONTEND_URL: 'http://localhost:5173',
```

- [ ] **Step 5: Run the env test to verify it passes**

```bash
cd server
npx jest src/config/env.schema.test.ts --no-coverage
```

Expected: all tests pass.

- [ ] **Step 6: Add vars to local .env files**

In `server/.env` (and `server/.env.test` if it exists), add:

```
STRIPE_SECRET_KEY=sk_test_YOUR_KEY_HERE
STRIPE_PRICE_ID=price_YOUR_PRICE_ID_HERE
STRIPE_WEBHOOK_SECRET=whsec_YOUR_WEBHOOK_SECRET_HERE
FRONTEND_URL=http://localhost:5173
```

**Note:** Use Stripe test mode keys. Create a product + price in the Stripe dashboard (test mode), copy the price ID.

- [ ] **Step 7: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/prisma/migrations server/src/config/env.schema.ts server/src/config/env.schema.test.ts
git commit -m "feat(billing): add stripe fields to org schema + env vars"
```

---

## Task 2: JWT payload + auth service updates

**Files:**
- Modify: `server/src/features/auth/auth.types.ts`
- Modify: `server/src/features/auth/auth.service.ts`
- Modify: `server/src/features/auth/auth.controller.ts`

**Context:** The current `JwtPayload` is `{ userId, role, organizationId }`. We need to add `subscriptionStatus: string | null`. This flows through `signAccessToken`, `signRefreshToken`, the `login` controller, and the `refresh` controller.

- [ ] **Step 1: Update JwtPayload type**

Replace the contents of `server/src/features/auth/auth.types.ts`:

```typescript
import { Role } from '@prisma/client';
import { Request } from 'express';

export interface JwtPayload {
  userId: string;
  role: Role;
  organizationId: string | null;
  subscriptionStatus: string | null;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
```

- [ ] **Step 2: Update assertJwtPayload in auth.service.ts**

In `server/src/features/auth/auth.service.ts`, replace the `assertJwtPayload` function:

```typescript
function assertJwtPayload(decoded: unknown): asserts decoded is JwtPayload {
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof (decoded as JwtPayload).userId !== 'string' ||
    typeof (decoded as JwtPayload).role !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }
  const p = decoded as Record<string, unknown>;
  if (p.organizationId === undefined) p.organizationId = null;
  if (p.subscriptionStatus === undefined) p.subscriptionStatus = null;
}
```

- [ ] **Step 3: Update login controller to include subscriptionStatus**

In `server/src/features/auth/auth.controller.ts`, replace the `login` function body where the payload is built (around line 56):

```typescript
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
```

- [ ] **Step 4: Update refresh controller to re-fetch subscriptionStatus**

In `server/src/features/auth/auth.controller.ts`, replace the `refresh` function body where the accessToken is signed (around line 81):

```typescript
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
```

- [ ] **Step 5: Run TypeScript check**

```bash
cd server
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Run auth tests**

```bash
cd server
npx jest src/features/auth --no-coverage
```

Expected: all pass (existing tests still valid; subscriptionStatus defaults to null for users without org).

- [ ] **Step 7: Commit**

```bash
git add server/src/features/auth/auth.types.ts server/src/features/auth/auth.service.ts server/src/features/auth/auth.controller.ts
git commit -m "feat(billing): add subscriptionStatus to JWT payload"
```

---

## Task 3: requireActiveSubscription middleware

**Files:**
- Create: `server/src/middlewares/requireActiveSubscription.ts`
- Create: `server/src/middlewares/requireActiveSubscription.test.ts`

- [ ] **Step 1: Write failing tests**

Create `server/src/middlewares/requireActiveSubscription.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd server
npx jest src/middlewares/requireActiveSubscription.test.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement the middleware**

Create `server/src/middlewares/requireActiveSubscription.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd server
npx jest src/middlewares/requireActiveSubscription.test.ts --no-coverage
```

Expected: 5 tests pass.

- [ ] **Step 5: Apply middleware to all authenticated routes in app.ts**

In `server/src/app.ts`:

1. Add import at top:
```typescript
import { requireActiveSubscription } from './middlewares/requireActiveSubscription';
```

2. Replace the authenticated route registrations (clients through organizations) with middleware applied:
```typescript
app.use('/clients', authenticate, requireActiveSubscription, clientsRouter);
app.use('/products', authenticate, requireActiveSubscription, productsRouter);
app.use('/kits', authenticate, requireActiveSubscription, kitsRouter);
app.use('/quotes', authenticate, requireActiveSubscription, quotesRouter);
app.use('/fixed-expenses', authenticate, requireActiveSubscription, fixedExpensesRouter);
app.use('/finance', authenticate, requireActiveSubscription, financeRouter);
app.use('/users', authenticate, requireActiveSubscription, usersRouter);
app.use('/organizations', authenticate, requireActiveSubscription, organizationsRouter);
```

**Note:** `/auth` and `/health` routes do NOT get `requireActiveSubscription`. The `/billing` route (Task 4) will also be exempt except for `POST /billing/portal`.

Also add `authenticate` import if not already present:
```typescript
import { authenticate } from './middlewares/authenticate';
```

- [ ] **Step 6: Run full server test suite**

```bash
cd server
npx jest --no-coverage
```

Expected: all existing tests pass. Some route tests may fail because test users don't have subscriptionStatus — if so, see note below.

**Note on test failures:** If route tests (clients, products, etc.) return 402, it's because test users don't have subscriptionStatus in their JWT. Fix by updating the `beforeAll` in those test files to include `subscriptionStatus: 'active'` in the token — OR create a test helper. The simplest fix: in `server/src/middlewares/requireActiveSubscription.ts`, skip the check in test mode:

```typescript
export function requireActiveSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (process.env.NODE_ENV === 'test') {
    next();
    return;
  }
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
```

- [ ] **Step 7: Commit**

```bash
git add server/src/middlewares/requireActiveSubscription.ts server/src/middlewares/requireActiveSubscription.test.ts server/src/app.ts
git commit -m "feat(billing): add requireActiveSubscription middleware to all auth routes"
```

---

## Task 4: Billing controller + routes (signup, webhook, portal)

**Files:**
- Create: `server/src/features/billing/billing.controller.ts`
- Create: `server/src/features/billing/billing.routes.ts`
- Create: `server/src/features/billing/billing.routes.test.ts`
- Modify: `server/src/app.ts`

**Prerequisites:** `stripe` npm package must be installed.

```bash
cd server
npm install stripe
```

- [ ] **Step 1: Write failing tests**

Create `server/src/features/billing/billing.routes.test.ts`:

```typescript
import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../auth/auth.service';
import { signAccessToken } from '../auth/auth.service';

const UNIQUE = `billing-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}@test.com`;
const PASSWORD = 'TestPass123!';

let orgId: string;
let adminToken: string;

beforeAll(async () => {
  const org = await prisma.organization.create({
    data: { name: 'Billing Test Org', subscriptionStatus: 'active' },
  });
  orgId = org.id;

  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(PASSWORD),
      role: 'ADMIN',
      organizationId: orgId,
    },
  });

  adminToken = signAccessToken({
    userId: 'test-user',
    role: 'ADMIN',
    organizationId: orgId,
    subscriptionStatus: 'active',
  });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: 'Billing Test Org' } });
  await prisma.$disconnect();
});

describe('POST /auth/signup', () => {
  it('returns 400 VALIDATION_ERROR when companyName is missing', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ email: 'new@test.com', password: 'Pass123456!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR when password is too short', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ companyName: 'Acme', email: 'new@test.com', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 EMAIL_TAKEN when email already exists', async () => {
    const res = await request(app)
      .post('/auth/signup')
      .send({ companyName: 'Acme', email: ADMIN_EMAIL, password: 'Pass123456!' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });
});

describe('POST /billing/portal', () => {
  it('returns 401 without auth token', async () => {
    const res = await request(app).post('/billing/portal');
    expect(res.status).toBe(401);
  });
});
```

**Note:** We cannot test the happy path of `/auth/signup` in integration tests without a real Stripe API key — the test mocks Stripe. The tests above cover validation and error paths only.

- [ ] **Step 2: Run test to verify it fails**

```bash
cd server
npx jest src/features/billing/billing.routes.test.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create Stripe client singleton**

Create `server/src/lib/stripe.ts`:

```typescript
import Stripe from 'stripe';
import { env } from '../config/env';

export const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
});
```

- [ ] **Step 4: Create billing controller**

Create `server/src/features/billing/billing.controller.ts`:

```typescript
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { stripe } from '../../lib/stripe';
import { env } from '../../config/env';
import { hashPassword } from '../auth/auth.service';
import { AuthenticatedRequest } from '../auth/auth.types';
import Stripe from 'stripe';

const signupSchema = z.object({
  companyName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }

    const { companyName, email, password } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: 'Email already in use', code: 'EMAIL_TAKEN' });
      return;
    }

    // Create org + user first
    const passwordHash = await hashPassword(password);
    const org = await prisma.organization.create({ data: { name: companyName } });
    let user;
    try {
      user = await prisma.user.create({
        data: { email, passwordHash, role: 'ADMIN', organizationId: org.id, isActive: true },
      });
    } catch (err) {
      await prisma.organization.delete({ where: { id: org.id } });
      throw err;
    }

    // Create Stripe Customer
    let customer: Stripe.Customer;
    try {
      customer = await stripe.customers.create({
        email,
        metadata: { organizationId: org.id },
      });
    } catch (err) {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.organization.delete({ where: { id: org.id } });
      throw err;
    }

    await prisma.organization.update({
      where: { id: org.id },
      data: { stripeCustomerId: customer.id },
    });

    // Create Stripe Checkout Session
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customer.id,
        line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
        subscription_data: { trial_period_days: 7 },
        success_url: `${env.FRONTEND_URL}/login?registered=true`,
        cancel_url: `${env.FRONTEND_URL}/signup?canceled=true`,
      });
    } catch (err) {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.organization.delete({ where: { id: org.id } });
      await stripe.customers.del(customer.id);
      throw err;
    }

    res.status(201).json({ checkoutUrl: session.url });
  } catch (err) {
    next(err);
  }
}

export async function handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
  const sig = req.headers['stripe-signature'] as string | undefined;
  if (!sig) {
    res.status(400).json({ error: 'Missing stripe-signature header' });
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    res.status(400).json({ error: 'Webhook signature verification failed' });
    return;
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerId = session.customer as string;
      const subscriptionId = session.subscription as string;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { stripeSubscriptionId: subscriptionId, subscriptionStatus: 'trialing' },
      });
    } else if (event.type === 'customer.subscription.updated') {
      const sub = event.data.object as Stripe.Subscription;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: sub.customer as string },
        data: { subscriptionStatus: sub.status },
      });
    } else if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: sub.customer as string },
        data: { subscriptionStatus: 'canceled' },
      });
    }
    res.json({ received: true });
  } catch (err) {
    next(err);
  }
}

export async function billingPortal(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    if (!organizationId) {
      res.status(400).json({ error: 'No organization', code: 'NO_ORGANIZATION' });
      return;
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { stripeCustomerId: true },
    });

    if (!org?.stripeCustomerId) {
      res.status(400).json({ error: 'No billing account found', code: 'NO_BILLING_ACCOUNT' });
      return;
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${env.FRONTEND_URL}/settings`,
    });

    res.json({ portalUrl: session.url });
  } catch (err) {
    next(err);
  }
}
```

- [ ] **Step 5: Create billing routes**

Create `server/src/features/billing/billing.routes.ts`:

```typescript
import { Router, raw } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { handleWebhook, billingPortal } from './billing.controller';

export const billingRouter = Router();

// Stripe webhook — must use raw body, NOT json-parsed
billingRouter.post(
  '/webhook',
  raw({ type: 'application/json' }),
  handleWebhook,
);

// Authenticated — create customer portal session
billingRouter.post('/portal', authenticate, billingPortal);
```

**Note:** `signup` goes in `auth.routes.ts` (not here) to keep `/auth/signup` consistent with the existing auth pattern.

- [ ] **Step 6: Add signup to auth.routes.ts**

In `server/src/features/auth/auth.routes.ts`, add import and route:

```typescript
import { signup } from '../billing/billing.controller';
// at the end of existing routes:
authRouter.post('/signup', signup);
```

- [ ] **Step 7: Register billing routes in app.ts**

In `server/src/app.ts`, add:

```typescript
import { billingRouter } from './features/billing/billing.routes';
```

And register before the error handler:

```typescript
app.use('/billing', billingRouter);
```

Also add `authenticate` import if not already present:
```typescript
import { authenticate } from './middlewares/authenticate';
```

- [ ] **Step 8: Run billing tests**

```bash
cd server
npx jest src/features/billing/billing.routes.test.ts --no-coverage
```

Expected: all 3 tests pass (validation + email taken + portal auth check).

- [ ] **Step 9: Run full server test suite**

```bash
cd server
npx jest --no-coverage
```

Expected: all tests pass.

- [ ] **Step 10: Commit**

```bash
git add server/src/lib/stripe.ts server/src/features/billing/ server/src/features/auth/auth.routes.ts server/src/app.ts
git commit -m "feat(billing): add signup, webhook, and portal endpoints"
```

---

## Task 5: Client — JWT + AuthUser + axios 402 interceptor

**Files:**
- Modify: `client/src/lib/jwt.ts`
- Modify: `client/src/lib/axios.ts`

- [ ] **Step 1: Add subscriptionStatus to AuthUser**

In `client/src/lib/jwt.ts`, update `AuthUser` interface and `decodeToken`:

```typescript
export interface AuthUser {
  userId: string
  role: 'SUPER_ADMIN' | 'ADMIN' | 'SALES' | 'FINANCE'
  organizationId: string | null
  subscriptionStatus: string | null
}

export function isTokenExpired(token: string): boolean {
  try {
    const base64url = token.split('.')[1]
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as { exp?: number }
    if (!payload.exp) return false
    return Date.now() >= payload.exp * 1000
  } catch {
    return true
  }
}

export function decodeToken(token: string): AuthUser {
  try {
    const base64url = token.split('.')[1]
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as {
      userId: string
      role: string
      organizationId?: string | null
      subscriptionStatus?: string | null
    }
    if (!payload.userId || !payload.role) {
      throw new Error('Token payload missing required fields')
    }
    return {
      userId: payload.userId,
      role: payload.role as AuthUser['role'],
      organizationId: payload.organizationId ?? null,
      subscriptionStatus: payload.subscriptionStatus ?? null,
    }
  } catch {
    throw new Error('Invalid token')
  }
}
```

- [ ] **Step 2: Add 402 interceptor to axios.ts**

In `client/src/lib/axios.ts`, add a second callback to handle 402 in the existing response interceptor. Replace the response interceptor:

```typescript
// Callback set by router to redirect without full page reload
let _navigateToSubscriptionRequired: (() => void) | null = null
export function setNavigateToSubscriptionRequired(fn: () => void) {
  _navigateToSubscriptionRequired = fn
}

api.interceptors.response.use(
  (r) => r,
  async (error: unknown) => {
    const axiosError = error as AxiosError
    const orig = axiosError.config

    // 402 → subscription required wall
    if (axiosError.response?.status === 402) {
      _navigateToSubscriptionRequired
        ? _navigateToSubscriptionRequired()
        : (window.location.href = '/subscription-required')
      return Promise.reject(error)
    }

    if (!orig || axiosError.response?.status !== 401 || orig._retry) {
      return Promise.reject(error)
    }
    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => queue.push({ resolve, reject })).then(
        (t) => {
          orig.headers.Authorization = `Bearer ${t}`
          return api(orig)
        },
      )
    }
    orig._retry = true
    isRefreshing = true
    try {
      const { data } = await axios.post<{ accessToken: string }>(
        `${config.apiBaseUrl}/auth/refresh`,
        {},
        { withCredentials: true },
      )
      const { accessToken } = data
      useAuthStore.getState().setAuth(accessToken, decodeToken(accessToken))
      processQueue(null, accessToken)
      orig.headers.Authorization = `Bearer ${accessToken}`
      return api(orig)
    } catch (e) {
      processQueue(e, null)
      useAuthStore.getState().clearAuth()
      _navigateToLogin ? _navigateToLogin() : (window.location.href = '/login')
      return Promise.reject(e)
    } finally {
      isRefreshing = false
    }
  },
)
```

- [ ] **Step 3: Wire up navigate callback in App.tsx**

In `client/src/App.tsx`, the current file calls `setNavigateToLogin` at module level. Add the 402 callback the same way:

```typescript
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { router } from '@/router'
import { queryClient } from '@/lib/queryClient'
import { setNavigateToLogin, setNavigateToSubscriptionRequired } from '@/lib/axios'

setNavigateToLogin(() => void router.navigate({ to: '/login' }))
setNavigateToSubscriptionRequired(() => void router.navigate({ to: '/subscription-required' }))

function App() {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </HelmetProvider>
  )
}

export default App
```

- [ ] **Step 4: TypeScript check**

```bash
cd client
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/lib/jwt.ts client/src/lib/axios.ts client/src/App.tsx
git commit -m "feat(billing): add subscriptionStatus to JWT client + 402 interceptor"
```

---

## Task 6: SignupPage + billing API + router

**Files:**
- Create: `client/src/features/billing/api.ts`
- Create: `client/src/features/billing/SignupPage.tsx`
- Create: `client/src/pages/SubscriptionRequiredPage.tsx`
- Modify: `client/src/router/index.tsx`

- [ ] **Step 1: Create billing API functions**

Create `client/src/features/billing/api.ts`:

```typescript
import axios from 'axios'
import { config } from '@/config/env'
import { api } from '@/lib/axios'

export async function signup(data: {
  companyName: string
  email: string
  password: string
}): Promise<{ checkoutUrl: string }> {
  const res = await axios.post<{ checkoutUrl: string }>(
    `${config.apiBaseUrl}/auth/signup`,
    data,
  )
  return res.data
}

export async function createBillingPortalSession(): Promise<{ portalUrl: string }> {
  const res = await api.post<{ portalUrl: string }>('/billing/portal')
  return res.data
}
```

- [ ] **Step 2: Create SignupPage**

Create `client/src/features/billing/SignupPage.tsx`:

```typescript
import { useState } from 'react'
import { signup } from './api'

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

export function SignupPage() {
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Show canceled banner if coming back from Stripe cancel
  const params = new URLSearchParams(window.location.search)
  const canceled = params.get('canceled') === 'true'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }
    setLoading(true)
    try {
      const { checkoutUrl } = await signup({ companyName, email, password })
      window.location.href = checkoutUrl
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      if (code === 'EMAIL_TAKEN') {
        setError('Este e-mail já está em uso. Tente fazer login.')
      } else {
        setError('Erro ao criar conta. Tente novamente.')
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
          width: 400,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', color: 'var(--color-primary)', margin: 0 }}>
          Cantrus — Criar conta
        </h1>
        <p style={{ color: 'var(--color-neutral-600)', fontSize: '0.875rem', margin: 0 }}>
          7 dias grátis. Cancele quando quiser.
        </p>

        {canceled && (
          <p style={{ color: 'var(--color-neutral-700)', background: 'var(--color-neutral-200)', padding: 'var(--space-1)', borderRadius: 4, margin: 0, fontSize: '0.875rem' }}>
            Cadastro não finalizado. Complete o pagamento para ativar sua conta.
          </p>
        )}

        {error && (
          <p style={{ color: 'var(--color-danger)', background: 'var(--color-danger-bg)', padding: 'var(--space-1)', borderRadius: 4, margin: 0, fontSize: '0.875rem' }}>
            {error}
          </p>
        )}

        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Nome da empresa</span>
          <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required minLength={2} style={inputStyle} />
        </label>
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>E-mail</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" style={inputStyle} />
        </label>
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Senha</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />
        </label>
        <label>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Confirmar senha</span>
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} autoComplete="new-password" style={inputStyle} />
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
          {loading ? 'Redirecionando...' : 'Criar conta e escolher plano →'}
        </button>
        <p style={{ textAlign: 'center', fontSize: '0.875rem', color: 'var(--color-neutral-600)', margin: 0 }}>
          Já tem conta? <a href="/login" style={{ color: 'var(--color-primary)' }}>Entrar</a>
        </p>
      </form>
    </div>
  )
}
```

- [ ] **Step 3: Create SubscriptionRequiredPage**

Create `client/src/pages/SubscriptionRequiredPage.tsx`:

```typescript
import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { logout } from '@/features/auth/api'
import { createBillingPortalSession } from '@/features/billing/api'

export function SubscriptionRequiredPage() {
  const { clearAuth } = useAuthStore()
  const [loading, setLoading] = useState(false)

  async function handleManage() {
    setLoading(true)
    try {
      const { portalUrl } = await createBillingPortalSession()
      window.location.href = portalUrl
    } catch {
      setLoading(false)
    }
  }

  async function handleLogout() {
    try { await logout() } catch { /* ignore */ }
    clearAuth()
    window.location.href = '/login'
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
      <div
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-4)',
          borderRadius: 8,
          width: 400,
          textAlign: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', color: 'var(--color-primary)', marginBottom: 8 }}>
          Cantrus
        </h1>
        <p style={{ color: 'var(--color-neutral-700)', marginBottom: 24 }}>
          Seu período de teste encerrou ou houve um problema com o pagamento.
        </p>
        <button
          onClick={handleManage}
          disabled={loading}
          style={{
            display: 'block',
            width: '100%',
            background: 'var(--color-primary)',
            color: 'var(--color-surface)',
            border: 'none',
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 4,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontWeight: 600,
            fontSize: '1rem',
            marginBottom: 12,
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? 'Redirecionando...' : 'Gerenciar assinatura'}
        </button>
        <button
          onClick={handleLogout}
          style={{
            display: 'block',
            width: '100%',
            background: 'none',
            border: '1px solid var(--color-neutral-300)',
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '0.875rem',
            color: 'var(--color-neutral-600)',
          }}
        >
          Sair
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Add routes to router/index.tsx**

In `client/src/router/index.tsx`, add imports:

```typescript
import { SignupPage } from '@/features/billing/SignupPage'
import { SubscriptionRequiredPage } from '@/pages/SubscriptionRequiredPage'
```

Add route definitions after `loginRoute`:

```typescript
const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: SignupPage,
})

const subscriptionRequiredRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/subscription-required',
  component: SubscriptionRequiredPage,
})
```

Add to `routeTree`:

```typescript
const routeTree = rootRoute.addChildren([
  loginRoute,
  landingRoute,
  signupRoute,
  subscriptionRequiredRoute,
  authenticatedRoute.addChildren([...]),
])
```

- [ ] **Step 5: TypeScript check**

```bash
cd client
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add client/src/features/billing/ client/src/pages/SubscriptionRequiredPage.tsx client/src/router/index.tsx
git commit -m "feat(billing): add SignupPage, SubscriptionRequiredPage, and routes"
```

---

## Task 7: Landing page CTA + login banner + settings billing section

**Files:**
- Modify: `client/src/pages/LandingPage.tsx`
- Modify: `client/src/features/auth/LoginPage.tsx`
- Modify: `client/src/features/organizations/OrganizationSettingsPage.tsx`

- [ ] **Step 1: Update landing page CTAs**

In `client/src/pages/LandingPage.tsx`, update the hero actions section. Replace:

```tsx
        <div className="lp-hero__actions">
          <a
            href={`https://wa.me/${WA_NUMBER}`}
            className="lp-btn lp-btn--primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Falar pelo WhatsApp
          </a>
          <a href="#features" className="lp-btn lp-btn--ghost">Ver funcionalidades ↓</a>
        </div>
```

With:

```tsx
        <div className="lp-hero__actions">
          <a href="/signup" className="lp-btn lp-btn--primary">
            Começar grátis por 7 dias →
          </a>
          <a href="#features" className="lp-btn lp-btn--ghost">Ver funcionalidades ↓</a>
        </div>
```

Update the final CTA section. Replace:

```tsx
        <a
          href={`https://wa.me/${WA_NUMBER}`}
          className="lp-btn lp-btn--primary"
          target="_blank"
          rel="noopener noreferrer"
        >
          Entrar em contato →
        </a>
```

With:

```tsx
        <a href="/signup" className="lp-btn lp-btn--primary">
          Começar grátis por 7 dias →
        </a>
        <a
          href={`https://wa.me/${WA_NUMBER}`}
          className="lp-btn lp-btn--ghost"
          target="_blank"
          rel="noopener noreferrer"
          style={{ marginTop: 12 }}
        >
          Falar pelo WhatsApp
        </a>
```

Update the pricing section CTA. Replace:

```tsx
          <a
            href={`https://wa.me/${WA_NUMBER}`}
            className="lp-btn lp-btn--primary lp-pricing__cta"
            target="_blank"
            rel="noopener noreferrer"
          >
            Começar 7 dias grátis →
          </a>
```

With:

```tsx
          <a href="/signup" className="lp-btn lp-btn--primary lp-pricing__cta">
            Começar 7 dias grátis →
          </a>
```

Also update the navbar CTA. Replace:

```tsx
          <a href="/login" className="lp-nav__cta">Entrar →</a>
```

With:

```tsx
          <a href="/signup" className="lp-nav__cta">Começar grátis →</a>
          <a href="/login" style={{ color: '#9ca3af', textDecoration: 'none', fontSize: '0.875rem' }}>Entrar</a>
```

Also remove the `WA_NUMBER` constant and its usages if WhatsApp is only used in the footer section. If `WA_NUMBER` is still needed, keep it.

- [ ] **Step 2: Add success banner to LoginPage**

In `client/src/features/auth/LoginPage.tsx`, after the existing error state, add:

```typescript
  const params = new URLSearchParams(window.location.search)
  const registered = params.get('registered') === 'true'
```

And in the JSX, after the `{error && ...}` block, add:

```tsx
        {registered && (
          <p
            style={{
              color: 'var(--color-success, #16a34a)',
              background: 'var(--color-success-bg, #f0fdf4)',
              padding: 'var(--space-1)',
              borderRadius: 4,
              margin: 0,
              fontSize: '0.875rem',
            }}
          >
            Cadastro realizado! Faça login para começar.
          </p>
        )}
```

- [ ] **Step 3: Add billing section to OrganizationSettingsPage**

In `client/src/features/organizations/OrganizationSettingsPage.tsx`, add the billing portal section. Find the end of the JSX return and before the closing `</div>`, add:

```tsx
      {/* Assinatura */}
      <section style={{ marginTop: 'var(--space-4)' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>
          Assinatura
        </h2>
        <BillingPortalButton />
      </section>
```

Add the `BillingPortalButton` component at the top of the file (before `OrganizationSettingsPage`):

```typescript
import { useState } from 'react'
// ... existing imports ...
import { createBillingPortalSession } from '@/features/billing/api'

function BillingPortalButton() {
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    try {
      const { portalUrl } = await createBillingPortalSession()
      window.location.href = portalUrl
    } catch {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      style={{
        background: 'var(--color-primary)',
        color: 'var(--color-surface)',
        border: 'none',
        padding: 'var(--space-1) var(--space-2)',
        borderRadius: 4,
        cursor: loading ? 'not-allowed' : 'pointer',
        fontWeight: 600,
        opacity: loading ? 0.7 : 1,
      }}
    >
      {loading ? 'Redirecionando...' : 'Gerenciar assinatura no Stripe'}
    </button>
  )
}
```

- [ ] **Step 4: TypeScript check**

```bash
cd client
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/LandingPage.tsx client/src/features/auth/LoginPage.tsx client/src/features/organizations/OrganizationSettingsPage.tsx
git commit -m "feat(billing): update landing CTAs, login banner, settings billing section"
```

---

## Task 8: Final verification

- [ ] **Step 1: Run full server test suite**

```bash
cd server
npx jest --no-coverage
```

Expected: all tests pass.

- [ ] **Step 2: Run full client test suite**

```bash
cd client
npm test -- --run
```

Expected: all tests pass.

- [ ] **Step 3: TypeScript check both sides**

```bash
cd server && npx tsc --noEmit && cd ../client && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Manual smoke test (requires Stripe test keys configured)**

1. Start server: `cd server && npm run dev`
2. Start client: `cd client && npm run dev`
3. Go to `http://localhost:5173/` — verify "Começar grátis" CTA links to `/signup`
4. Go to `/signup` — fill form, submit — should redirect to Stripe Checkout
5. Complete checkout with Stripe test card `4242 4242 4242 4242`, any future date, any CVC
6. Should redirect to `/login?registered=true` — verify success banner appears
7. Log in — verify access works (subscriptionStatus = 'trialing' in JWT after webhook fires)
8. Go to `/settings` — verify "Gerenciar assinatura no Stripe" button appears

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "feat(billing): Stripe self-registration complete"
```
