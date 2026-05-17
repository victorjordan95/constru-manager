# Multi-Tenancy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Isolate all business data per Organization so that each ADMIN operates in a fully independent workspace with no data leakage between organizations.

**Architecture:** Row-level multi-tenancy via an `Organization` model. Every business entity receives an `organizationId` FK. A new `SUPER_ADMIN` role (system owner) creates organizations and their first ADMIN user. All service functions receive `organizationId` injected from `req.user` by controllers.

**Tech Stack:** PostgreSQL · Prisma ORM · Express · TypeScript · React + Zustand (frontend)

---

## File Map

### New files
| File | Purpose |
|---|---|
| `server/src/features/organizations/organizations.service.ts` | CRUD for Organization + creating ADMIN users |
| `server/src/features/organizations/organizations.controller.ts` | Express handlers for org routes |
| `server/src/features/organizations/organizations.routes.ts` | Routes restricted to SUPER_ADMIN |
| `client/src/features/organizations/OrganizationsPage.tsx` | List orgs, create org, create ADMIN modals |

### Modified files (server)
| File | Change |
|---|---|
| `server/src/prisma/schema.prisma` | + Organization model, SUPER_ADMIN role, organizationId on 7 models |
| `server/src/features/auth/auth.types.ts` | organizationId in JwtPayload |
| `server/src/features/auth/auth.service.ts` | assertJwtPayload handles organizationId; coerce undefined→null |
| `server/src/features/auth/auth.controller.ts` | login fetches org; refresh passes org from token |
| `server/src/middlewares/authenticate.ts` | no change needed (verifyAccessToken already copies full payload) |
| `server/src/features/clients/clients.service.ts` | + organizationId param on all functions |
| `server/src/features/clients/clients.controller.ts` | inject req.user.organizationId |
| `server/src/features/products/products.service.ts` | + organizationId param |
| `server/src/features/products/products.controller.ts` | inject req.user.organizationId |
| `server/src/features/kits/kits.service.ts` | + organizationId param |
| `server/src/features/kits/kits.controller.ts` | inject req.user.organizationId |
| `server/src/features/quotes/quotes.service.ts` | + organizationId param |
| `server/src/features/quotes/quotes.controller.ts` | inject req.user.organizationId |
| `server/src/features/fixed-expenses/fixed-expenses.service.ts` | + organizationId param |
| `server/src/features/fixed-expenses/fixed-expenses.controller.ts` | inject req.user.organizationId |
| `server/src/features/finance/finance.service.ts` | + organizationId param; FinanceSettings upsert by org |
| `server/src/features/finance/finance.controller.ts` | inject req.user.organizationId |
| `server/src/features/users/users.controller.ts` | inherit organizationId from req.user when creating users |
| `server/src/app.ts` | register /organizations router |
| `server/src/prisma/seed.ts` | create org + SUPER_ADMIN + demo ADMIN |
| `server/src/features/auth/auth.routes.test.ts` | organizationId in token fixtures |
| `server/src/features/clients/clients.routes.test.ts` | org + organizationId in fixtures |
| `server/src/features/products/products.routes.test.ts` | org + organizationId in fixtures |
| `server/src/features/kits/kits.routes.test.ts` | org + organizationId in fixtures |
| `server/src/features/quotes/quotes.routes.test.ts` | org + organizationId in fixtures |
| `server/src/features/fixed-expenses/fixed-expenses.routes.test.ts` | org + organizationId in fixtures |
| `server/src/features/finance/finance.routes.test.ts` | org + organizationId in fixtures |

### Modified files (client)
| File | Change |
|---|---|
| `client/src/lib/jwt.ts` | AuthUser + organizationId |
| `client/src/stores/authStore.ts` | no change (persist already added) |
| `client/src/layouts/AppLayout.tsx` | show "Organizações" only for SUPER_ADMIN; hide business links |
| `client/src/router/index.tsx` | + /organizations route |

---

## Task 1 — Schema: Organization model + SUPER_ADMIN + organizationId columns

**Files:**
- Modify: `server/src/prisma/schema.prisma`

- [ ] **Step 1: Add SUPER_ADMIN to the Role enum**

In `server/src/prisma/schema.prisma`, change:
```prisma
enum Role {
  ADMIN
  SALES
  FINANCE
}
```
to:
```prisma
enum Role {
  SUPER_ADMIN
  ADMIN
  SALES
  FINANCE
}
```

- [ ] **Step 2: Add the Organization model**

After the enums block, insert:
```prisma
model Organization {
  id              String           @id @default(cuid())
  name            String
  isActive        Boolean          @default(true)
  createdAt       DateTime         @default(now())
  users           User[]
  clients         Client[]
  products        Product[]
  kits            Kit[]
  quotes          Quote[]
  fixedExpenses   FixedExpense[]
  financeSettings FinanceSettings?
}
```

- [ ] **Step 3: Add organizationId to User (nullable — SUPER_ADMIN has no org)**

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
}
```

- [ ] **Step 4: Add organizationId to Client, change taxId uniqueness**

```prisma
model Client {
  id             String       @id @default(cuid())
  name           String
  taxId          String
  nationalId     String?
  address        String?
  zipCode        String?
  email          String?
  phone          String?
  isActive       Boolean      @default(true)
  createdAt      DateTime     @default(now())
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id])
  quotes         Quote[]

  @@unique([taxId, organizationId])
}
```

- [ ] **Step 5: Add organizationId to Product, Kit, Quote, FixedExpense**

Replace each model definition:

```prisma
model Product {
  id             String          @id @default(cuid())
  name           String
  basePrice      Int
  markupPercent  Decimal         @db.Decimal(5, 2)
  finalPrice     Int
  unit           String?
  stockQty       Int             @default(0)
  minStock       Int?
  isActive       Boolean         @default(true)
  organizationId String
  organization   Organization    @relation(fields: [organizationId], references: [id])
  kitItems       KitItem[]
  quoteItems     QuoteItem[]
  stockMovements StockMovement[]
}

model Kit {
  id             String       @id @default(cuid())
  name           String
  totalPrice     Int
  isActive       Boolean      @default(true)
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id])
  items          KitItem[]
  quoteItems     QuoteItem[]
}

model Quote {
  id              String         @id @default(cuid())
  client          Client         @relation(fields: [clientId], references: [id])
  clientId        String
  status          QuoteStatus    @default(PENDING_REVIEW)
  activeVersionId String?        @unique
  activeVersion   QuoteVersion?  @relation("ActiveVersion", fields: [activeVersionId], references: [id])
  versions        QuoteVersion[] @relation("AllVersions")
  sale            Sale?
  organizationId  String
  organization    Organization   @relation(fields: [organizationId], references: [id])
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt
}

model FixedExpense {
  id             String            @id @default(cuid())
  name           String
  amount         Int
  dueDay         Int
  category       String?
  isActive       Boolean           @default(true)
  organizationId String
  organization   Organization      @relation(fields: [organizationId], references: [id])
  logs           FixedExpenseLog[]
}
```

- [ ] **Step 6: Update FinanceSettings to be per-org**

Replace the current `FinanceSettings` model:
```prisma
model FinanceSettings {
  id             String       @id @default(cuid())
  organizationId String       @unique
  organization   Organization @relation(fields: [organizationId], references: [id])
  openingBalance Int          @default(0)
  updatedAt      DateTime     @updatedAt
}
```

- [ ] **Step 7: Generate the migration (nullable pass)**

Prisma cannot add a non-nullable column with no default to a table that has rows. We first generate a migration with nullable columns, then manually add backfill SQL.

```bash
cd server
npx prisma migrate dev --name add_organization_multitenancy --create-only
```

Expected: creates `server/src/prisma/migrations/<timestamp>_add_organization_multitenancy/migration.sql` without applying it.

---

## Task 2 — Migration: Backfill + make NOT NULL

**Files:**
- Modify: `server/src/prisma/migrations/<timestamp>_add_organization_multitenancy/migration.sql`

- [ ] **Step 1: Open the generated migration file**

Open the file at `server/src/prisma/migrations/<timestamp>_add_organization_multitenancy/migration.sql`.

- [ ] **Step 2: Locate the ALTER TABLE statements and insert backfill SQL before the NOT NULL constraints**

Find the section where columns are added as nullable. Insert the following SQL block immediately after the `CREATE TABLE "Organization"` statement and before any `ALTER TABLE ... ALTER COLUMN ... SET NOT NULL`:

```sql
-- Seed default organization for existing data
INSERT INTO "Organization" (id, name, "isActive", "createdAt")
VALUES ('cldefaultorg0000000000000', 'Organização Demo', true, NOW());

-- Backfill all existing rows with the default org
UPDATE "User"          SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "Client"        SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "Product"       SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "Kit"           SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "Quote"         SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "FixedExpense"  SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;
UPDATE "FinanceSettings" SET "organizationId" = 'cldefaultorg0000000000000' WHERE "organizationId" IS NULL;

-- Make organizationId NOT NULL on business tables (User stays nullable for SUPER_ADMIN)
ALTER TABLE "Client"          ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Product"         ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Kit"             ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Quote"           ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "FixedExpense"    ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "FinanceSettings" ALTER COLUMN "organizationId" SET NOT NULL;
```

- [ ] **Step 3: Apply the migration**

```bash
cd server
npx prisma migrate deploy
```

Expected output: `1 migration applied successfully.`

- [ ] **Step 4: Regenerate Prisma client**

```bash
npx prisma generate
```

Expected: no errors, client updated.

- [ ] **Step 5: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/prisma/migrations/
git commit -m "feat(db): add Organization model and organizationId multi-tenancy migration"
```

---

## Task 3 — Auth types + service: organizationId in JwtPayload

**Files:**
- Modify: `server/src/features/auth/auth.types.ts`
- Modify: `server/src/features/auth/auth.service.ts`

- [ ] **Step 1: Write the failing test**

In `server/src/features/auth/auth.service.test.ts`, add after existing tests:

```ts
describe('decodeToken organizationId', () => {
  it('includes organizationId when present', () => {
    const token = signAccessToken({ userId: 'u1', role: 'ADMIN', organizationId: 'org1' });
    const payload = verifyAccessToken(token);
    expect(payload.organizationId).toBe('org1');
  });

  it('sets organizationId to null when absent', () => {
    const token = signAccessToken({ userId: 'u1', role: 'SUPER_ADMIN', organizationId: null });
    const payload = verifyAccessToken(token);
    expect(payload.organizationId).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd server
npx jest auth.service.test --no-coverage
```

Expected: TypeScript compilation error — `organizationId` not in `JwtPayload`.

- [ ] **Step 3: Update auth.types.ts**

Replace the file content:
```ts
import { Role } from '@prisma/client';
import { Request } from 'express';

export interface JwtPayload {
  userId: string;
  role: Role;
  organizationId: string | null;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
```

- [ ] **Step 4: Update assertJwtPayload in auth.service.ts**

Replace `assertJwtPayload`:
```ts
function assertJwtPayload(decoded: unknown): asserts decoded is JwtPayload {
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof (decoded as JwtPayload).userId !== 'string' ||
    typeof (decoded as JwtPayload).role !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }
  // Coerce missing organizationId (old tokens) to null
  const p = decoded as Record<string, unknown>;
  if (p.organizationId === undefined) p.organizationId = null;
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest auth.service.test --no-coverage
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add server/src/features/auth/auth.types.ts server/src/features/auth/auth.service.ts server/src/features/auth/auth.service.test.ts
git commit -m "feat(auth): add organizationId to JwtPayload"
```

---

## Task 4 — Auth controller: include organizationId in login + refresh tokens

**Files:**
- Modify: `server/src/features/auth/auth.controller.ts`
- Modify: `server/src/features/auth/auth.routes.test.ts`

- [ ] **Step 1: Write failing test**

In `server/src/features/auth/auth.routes.test.ts`, find the login success test and add an assertion:

```ts
it('login returns accessToken containing organizationId', async () => {
  const res = await request(app)
    .post('/auth/login')
    .send({ email: ADMIN_EMAIL, password: 'TestPass123!' });
  expect(res.status).toBe(200);
  expect(res.body.accessToken).toBeDefined();
  // Decode payload (middle part of JWT)
  const payload = JSON.parse(
    Buffer.from(res.body.accessToken.split('.')[1], 'base64url').toString(),
  );
  expect(payload.organizationId).toBeDefined();
});
```

Also update the `beforeAll` that creates test users to include `organizationId`:
```ts
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Test Org ${UNIQUE}` } });
  testOrgId = org.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      // ... other users
    ],
  });
  // ...
});

afterAll(async () => {
  // delete users first, then org
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Test Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});
```

- [ ] **Step 2: Run to verify failure**

```bash
cd server
npx jest auth.routes.test --no-coverage
```

Expected: login test fails (organizationId missing from token payload).

- [ ] **Step 3: Update login in auth.controller.ts**

Replace the `login` function's payload construction:
```ts
// Find user's org to include in token
const payload = {
  userId: user.id,
  role: user.role,
  organizationId: user.organizationId ?? null,
};
const accessToken = signAccessToken(payload);
const refreshToken = signRefreshToken(payload);
```

- [ ] **Step 4: Update refresh in auth.controller.ts**

The `refresh` function currently re-signs without `organizationId`. Fix:
```ts
const accessToken = signAccessToken({
  userId: payload.userId,
  role: payload.role,
  organizationId: payload.organizationId ?? null,
});
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest auth.routes.test --no-coverage
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add server/src/features/auth/auth.controller.ts server/src/features/auth/auth.routes.test.ts
git commit -m "feat(auth): include organizationId in access and refresh tokens"
```

---

## Task 5 — Organizations feature (SUPER_ADMIN API)

**Files:**
- Create: `server/src/features/organizations/organizations.service.ts`
- Create: `server/src/features/organizations/organizations.controller.ts`
- Create: `server/src/features/organizations/organizations.routes.ts`
- Modify: `server/src/app.ts`

- [ ] **Step 1: Create organizations.service.ts**

```ts
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../auth/auth.service';

export function listOrganizations() {
  return prisma.organization.findMany({ orderBy: { createdAt: 'desc' } });
}

export function createOrganization(name: string) {
  return prisma.organization.create({ data: { name } });
}

export async function updateOrganization(id: string, data: { name?: string; isActive?: boolean }) {
  const org = await prisma.organization.findUnique({ where: { id } });
  if (!org) return null;
  return prisma.organization.update({ where: { id }, data });
}

export async function createAdminForOrg(
  organizationId: string,
  email: string,
  password: string,
) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) return { error: 'ORG_NOT_FOUND' as const };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { error: 'EMAIL_TAKEN' as const };

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, passwordHash, role: 'ADMIN', organizationId, isActive: true },
    select: { id: true, email: true, role: true, isActive: true, createdAt: true },
  });
  return { user };
}
```

- [ ] **Step 2: Create organizations.controller.ts**

```ts
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  listOrganizations,
  createOrganization,
  updateOrganization,
  createAdminForOrg,
} from './organizations.service';

const createOrgSchema = z.object({ name: z.string().min(1) });
const updateOrgSchema = z.object({
  name: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});
const createAdminSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export async function handleListOrgs(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.json(await listOrganizations());
  } catch (err) {
    next(err);
  }
}

export async function handleCreateOrg(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = createOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }
    res.status(201).json(await createOrganization(parsed.data.name));
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateOrg(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = updateOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }
    const org = await updateOrganization(req.params.id as string, parsed.data);
    if (!org) {
      res.status(404).json({ error: 'Organization not found', code: 'NOT_FOUND' });
      return;
    }
    res.json(org);
  } catch (err) {
    next(err);
  }
}

export async function handleCreateAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = createAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' });
      return;
    }
    const result = await createAdminForOrg(
      req.params.orgId as string,
      parsed.data.email,
      parsed.data.password,
    );
    if ('error' in result) {
      const status = result.error === 'ORG_NOT_FOUND' ? 404 : 409;
      res.status(status).json({ error: result.error, code: result.error });
      return;
    }
    res.status(201).json(result.user);
  } catch (err) {
    next(err);
  }
}
```

- [ ] **Step 3: Create organizations.routes.ts**

```ts
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import {
  handleListOrgs,
  handleCreateOrg,
  handleUpdateOrg,
  handleCreateAdmin,
} from './organizations.controller';

export const organizationsRouter = Router();

organizationsRouter.use(authenticate, authorize('SUPER_ADMIN'));

organizationsRouter.get('/', handleListOrgs);
organizationsRouter.post('/', handleCreateOrg);
organizationsRouter.patch('/:id', handleUpdateOrg);
organizationsRouter.post('/:orgId/admin', handleCreateAdmin);
```

- [ ] **Step 4: Register router in app.ts**

In `server/src/app.ts`, add:
```ts
import { organizationsRouter } from './features/organizations/organizations.routes';
```

And in the routes section:
```ts
app.use('/organizations', organizationsRouter);
```

- [ ] **Step 5: Verify TypeScript compiles**

```bash
cd server
./node_modules/.bin/tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add server/src/features/organizations/ server/src/app.ts
git commit -m "feat(organizations): add SUPER_ADMIN org management API"
```

---

## Task 6 — Clients: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/clients/clients.routes.test.ts`
- Modify: `server/src/features/clients/clients.service.ts`
- Modify: `server/src/features/clients/clients.controller.ts`

- [ ] **Step 1: Update test fixtures to include organizationId**

In `clients.routes.test.ts`, replace `beforeAll`/`afterAll` and token creation:

```ts
const UNIQUE = `p3-clients-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}-admin@test.com`;
const SALES_EMAIL = `${UNIQUE}-sales@test.com`;
const FINANCE_EMAIL = `${UNIQUE}-finance@test.com`;

let adminToken: string;
let salesToken: string;
let financeToken: string;
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: SALES_EMAIL, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
      { email: FINANCE_EMAIL, passwordHash: pw, role: 'FINANCE', organizationId: testOrgId },
    ],
  });
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, SALES_EMAIL, FINANCE_EMAIL] } },
    select: { id: true, email: true, role: true },
  });
  const byEmail = Object.fromEntries(users.map(u => [u.email, u]));
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: 'ADMIN', organizationId: testOrgId });
  salesToken = signAccessToken({ userId: byEmail[SALES_EMAIL].id, role: 'SALES', organizationId: testOrgId });
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: 'FINANCE', organizationId: testOrgId });
});

afterAll(async () => {
  await prisma.client.deleteMany({ where: { taxId: { startsWith: UNIQUE } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});
```

Also update any `createClient` calls in tests to include `organizationId: testOrgId`.

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd server
npx jest clients.routes.test --no-coverage
```

Expected: tests fail because `listClients()` no longer accepts organizationId and data is not scoped.

- [ ] **Step 3: Update clients.service.ts**

```ts
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateClientInput, UpdateClientInput } from './clients.types';

export function listClients(organizationId: string) {
  return prisma.client.findMany({
    where: { isActive: true, organizationId },
    orderBy: { createdAt: 'desc' },
  });
}

export function getClientById(id: string, organizationId: string) {
  return prisma.client.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createClient(data: CreateClientInput & { organizationId: string }) {
  return prisma.client.create({ data });
}

export async function updateClient(id: string, organizationId: string, data: UpdateClientInput) {
  try {
    return await prisma.client.update({ where: { id, organizationId }, data });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteClient(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.client.update({ where: { id, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
```

- [ ] **Step 4: Update clients.controller.ts**

```ts
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { listClients, getClientById, createClient, updateClient, softDeleteClient } from './clients.service';
import { createClientSchema, updateClientSchema } from './clients.types';
import { AuthenticatedRequest } from '../auth/auth.types';

export async function handleListClients(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    res.json(await listClients(organizationId!));
  } catch (err) { next(err); }
}

export async function handleGetClientById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const client = await getClientById(req.params.id as string, organizationId!);
    if (!client) { res.status(404).json({ error: 'Client not found', code: 'NOT_FOUND' }); return; }
    res.json(client);
  } catch (err) { next(err); }
}

export async function handleCreateClient(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = createClientSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    res.status(201).json(await createClient({ ...parsed.data, organizationId: organizationId! }));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      res.status(409).json({ error: 'Tax ID already in use', code: 'DUPLICATE_TAX_ID' });
      return;
    }
    next(err);
  }
}

export async function handleUpdateClient(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = updateClientSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const client = await updateClient(req.params.id as string, organizationId!, parsed.data);
    if (!client) { res.status(404).json({ error: 'Client not found', code: 'NOT_FOUND' }); return; }
    res.json(client);
  } catch (err) { next(err); }
}

export async function handleDeleteClient(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const ok = await softDeleteClient(req.params.id as string, organizationId!);
    if (!ok) { res.status(404).json({ error: 'Client not found', code: 'NOT_FOUND' }); return; }
    res.status(204).send();
  } catch (err) { next(err); }
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest clients.routes.test --no-coverage
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add server/src/features/clients/
git commit -m "feat(clients): scope all queries by organizationId"
```

---

## Task 7 — Products: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/products/products.routes.test.ts`
- Modify: `server/src/features/products/products.service.ts`
- Modify: `server/src/features/products/products.controller.ts`

- [ ] **Step 1: Update test fixtures (same pattern as Task 6)**

In `products.routes.test.ts`, add org creation in `beforeAll` and `organizationId` to tokens:
```ts
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: SALES_EMAIL, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
      { email: FINANCE_EMAIL, passwordHash: pw, role: 'FINANCE', organizationId: testOrgId },
    ],
  });
  // ... (same lookup pattern as clients test)
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: 'ADMIN', organizationId: testOrgId });
  salesToken = signAccessToken({ userId: byEmail[SALES_EMAIL].id, role: 'SALES', organizationId: testOrgId });
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: 'FINANCE', organizationId: testOrgId });
});

afterAll(async () => {
  await prisma.product.deleteMany({ where: { name: { startsWith: UNIQUE } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest products.routes.test --no-coverage
```

- [ ] **Step 3: Update products.service.ts**

```ts
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateProductInput, UpdateProductInput } from './products.types';

export function computeFinalPrice(basePrice: number, markupPercent: number): number {
  return Math.round(basePrice * (1 + markupPercent / 100));
}

export function listProducts(organizationId: string) {
  return prisma.product.findMany({ where: { isActive: true, organizationId }, orderBy: { name: 'asc' } });
}

export function getProduct(id: string, organizationId: string) {
  return prisma.product.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createProduct(data: CreateProductInput & { organizationId: string }) {
  const finalPrice = computeFinalPrice(data.basePrice, data.markupPercent);
  return prisma.product.create({
    data: {
      name: data.name,
      basePrice: data.basePrice,
      markupPercent: data.markupPercent,
      finalPrice,
      unit: data.unit,
      minStock: data.minStock,
      stockQty: data.stockQty ?? 0,
      organizationId: data.organizationId,
    },
  });
}

export async function updateProduct(id: string, organizationId: string, data: UpdateProductInput) {
  const current = await prisma.product.findFirst({ where: { id, organizationId } });
  if (!current) return null;

  const basePrice = data.basePrice ?? current.basePrice;
  const markupPercent = data.markupPercent !== undefined ? data.markupPercent : current.markupPercent.toNumber();
  const finalPrice = computeFinalPrice(basePrice, markupPercent);

  try {
    return await prisma.product.update({ where: { id }, data: { ...data, markupPercent, finalPrice } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteProduct(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.product.update({ where: { id, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
```

- [ ] **Step 4: Update products.controller.ts**

Replace the file:
```ts
import { Request, Response, NextFunction } from 'express';
import { listProducts, getProduct, createProduct, updateProduct, softDeleteProduct } from './products.service';
import { createProductSchema, updateProductSchema } from './products.types';
import { AuthenticatedRequest } from '../auth/auth.types';

export async function handleListProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    res.json(await listProducts(organizationId!));
  } catch (err) { next(err); }
}

export async function handleGetProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const product = await getProduct(req.params.id as string, organizationId!);
    if (!product) { res.status(404).json({ error: 'Product not found', code: 'NOT_FOUND' }); return; }
    res.json(product);
  } catch (err) { next(err); }
}

export async function handleCreateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    res.status(201).json(await createProduct({ ...parsed.data, organizationId: organizationId! }));
  } catch (err) { next(err); }
}

export async function handleUpdateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = updateProductSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const product = await updateProduct(req.params.id as string, organizationId!, parsed.data);
    if (!product) { res.status(404).json({ error: 'Product not found', code: 'NOT_FOUND' }); return; }
    res.json(product);
  } catch (err) { next(err); }
}

export async function handleDeleteProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const ok = await softDeleteProduct(req.params.id as string, organizationId!);
    if (!ok) { res.status(404).json({ error: 'Product not found', code: 'NOT_FOUND' }); return; }
    res.status(204).send();
  } catch (err) { next(err); }
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest products.routes.test --no-coverage
```

- [ ] **Step 6: Commit**

```bash
git add server/src/features/products/
git commit -m "feat(products): scope all queries by organizationId"
```

---

## Task 8 — Kits: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/kits/kits.routes.test.ts`
- Modify: `server/src/features/kits/kits.service.ts`
- Modify: `server/src/features/kits/kits.controller.ts`

- [ ] **Step 1: Update test fixtures (same pattern as Task 6)**

Same `beforeAll`/`afterAll` pattern. Also add `organizationId: testOrgId` to any `prisma.product.create` calls in kit tests (kits reference products).

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest kits.routes.test --no-coverage
```

- [ ] **Step 3: Update kits.service.ts**

Add `organizationId` parameter to all exported functions:

```ts
export function listKits(organizationId: string) {
  return prisma.kit.findMany({
    where: { isActive: true, organizationId },
    include: kitInclude,
    orderBy: { name: 'asc' },
  });
}

export function getKit(id: string, organizationId: string) {
  return prisma.kit.findFirst({ where: { id, isActive: true, organizationId }, include: kitInclude });
}

export async function createKit(data: CreateKitInput & { organizationId: string }) {
  const productIds = data.items.map(i => i.productId);
  // Scope product lookup to same org
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true, organizationId: data.organizationId },
    select: { id: true, finalPrice: true },
  });
  const priceMap = new Map(products.map(p => [p.id, p.finalPrice]));

  const missingIds = productIds.filter(id => !priceMap.has(id));
  if (missingIds.length > 0) return { error: 'INVALID_PRODUCT' as const, ids: missingIds };

  const totalPrice = computeKitTotalPriceFromMap(data.items, priceMap);
  return prisma.kit.create({
    data: {
      name: data.name,
      totalPrice,
      organizationId: data.organizationId,
      items: { create: data.items.map(i => ({ productId: i.productId, quantity: i.quantity })) },
    },
    include: kitInclude,
  });
}

export async function updateKit(id: string, organizationId: string, data: UpdateKitInput) {
  const existing = await prisma.kit.findFirst({ where: { id, isActive: true, organizationId } });
  if (!existing) return null;
  // ... rest of update logic scoped to org (same as original but with organizationId check)
}

export async function softDeleteKit(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.kit.update({ where: { id, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
```

- [ ] **Step 4: Update kits.controller.ts**

Follow the same pattern as products.controller.ts: extract `organizationId` from `(req as AuthenticatedRequest).user` and pass to every service call.

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest kits.routes.test --no-coverage
```

- [ ] **Step 6: Commit**

```bash
git add server/src/features/kits/
git commit -m "feat(kits): scope all queries by organizationId"
```

---

## Task 9 — Quotes: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/quotes/quotes.routes.test.ts`
- Modify: `server/src/features/quotes/quotes.service.ts`
- Modify: `server/src/features/quotes/quotes.controller.ts`

- [ ] **Step 1: Update test fixtures**

Same `beforeAll`/`afterAll` pattern. Quote tests create clients and products — add `organizationId: testOrgId` to those fixtures too.

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest quotes.routes.test --no-coverage
```

- [ ] **Step 3: Update quotes.service.ts — add organizationId to all service functions**

Key functions to update:

```ts
export function listQuotes(organizationId: string) {
  return prisma.quote.findMany({
    where: { organizationId },
    include: quoteListInclude,
    orderBy: { createdAt: 'desc' },
  });
}

export function getQuote(id: string, organizationId: string) {
  return prisma.quote.findFirst({ where: { id, organizationId }, include: quoteDetailInclude });
}

export async function createQuote(data: CreateQuoteInput & { organizationId: string }) {
  // Validate client belongs to same org
  const client = await prisma.client.findFirst({ where: { id: data.clientId, isActive: true, organizationId: data.organizationId } });
  if (!client) return { error: 'CLIENT_NOT_FOUND' };
  // ... rest unchanged except pass organizationId to quote.create
  return { quote: await prisma.quote.create({
    data: { clientId: data.clientId, organizationId: data.organizationId, versions: { ... }, activeVersionId: ... },
    include: quoteDetailInclude,
  }) };
}

export async function addVersion(quoteId: string, organizationId: string, data: AddVersionInput) {
  const quote = await prisma.quote.findFirst({ where: { id: quoteId, organizationId } });
  if (!quote) return { error: 'QUOTE_NOT_FOUND' };
  // ... rest unchanged
}

export async function updateStatus(quoteId: string, organizationId: string, data: UpdateStatusInput) {
  const quote = await prisma.quote.findFirst({ where: { id: quoteId, organizationId } });
  if (!quote) return { error: 'QUOTE_NOT_FOUND' };
  // ... rest unchanged
}

export async function acceptQuote(quoteId: string, organizationId: string, data: AcceptQuoteInput) {
  const quote = await prisma.quote.findFirst({ where: { id: quoteId, organizationId }, include: quoteDetailInclude });
  if (!quote) return { error: 'QUOTE_NOT_FOUND' };
  // ... rest unchanged
}

export async function duplicateQuote(quoteId: string, organizationId: string) {
  const original = await prisma.quote.findFirst({ where: { id: quoteId, organizationId }, include: quoteDetailInclude });
  if (!original) return { error: 'QUOTE_NOT_FOUND' };
  // ... rest unchanged but pass organizationId to new quote
}
```

- [ ] **Step 4: Update quotes.controller.ts**

Extract `organizationId` from `(req as AuthenticatedRequest).user` and pass to every service call. Follow the same pattern as clients/products controllers.

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest quotes.routes.test --no-coverage
```

- [ ] **Step 6: Commit**

```bash
git add server/src/features/quotes/
git commit -m "feat(quotes): scope all queries by organizationId"
```

---

## Task 10 — Fixed Expenses: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/fixed-expenses/fixed-expenses.routes.test.ts`
- Modify: `server/src/features/fixed-expenses/fixed-expenses.service.ts`
- Modify: `server/src/features/fixed-expenses/fixed-expenses.controller.ts`

- [ ] **Step 1: Update test fixtures (same pattern as Task 6)**

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest fixed-expenses.routes.test --no-coverage
```

- [ ] **Step 3: Update fixed-expenses.service.ts**

```ts
export function listFixedExpenses(organizationId: string) {
  return prisma.fixedExpense.findMany({ where: { isActive: true, organizationId }, orderBy: { name: 'asc' } });
}

export function getFixedExpense(id: string, organizationId: string) {
  return prisma.fixedExpense.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createFixedExpense(data: CreateFixedExpenseInput & { organizationId: string }) {
  return prisma.fixedExpense.create({
    data: {
      name: data.name,
      amount: data.amount,
      dueDay: data.dueDay,
      category: data.category ?? null,
      organizationId: data.organizationId,
    },
  });
}

export async function updateFixedExpense(id: string, organizationId: string, data: UpdateFixedExpenseInput) {
  try {
    return await prisma.fixedExpense.update({
      where: { id, isActive: true, organizationId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.dueDay !== undefined && { dueDay: data.dueDay }),
        ...(data.category !== undefined && { category: data.category }),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteFixedExpense(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.fixedExpense.update({ where: { id, isActive: true, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
```

- [ ] **Step 4: Update fixed-expenses.controller.ts**

Follow same pattern as clients/products. Extract `organizationId` from `req.user` and pass to all service calls.

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest fixed-expenses.routes.test --no-coverage
```

- [ ] **Step 6: Commit**

```bash
git add server/src/features/fixed-expenses/
git commit -m "feat(fixed-expenses): scope all queries by organizationId"
```

---

## Task 11 — Finance: service + controller scoped by org (TDD)

**Files:**
- Modify: `server/src/features/finance/finance.routes.test.ts`
- Modify: `server/src/features/finance/finance.service.ts`
- Modify: `server/src/features/finance/finance.controller.ts`

- [ ] **Step 1: Update test fixtures (same pattern as Task 6)**

Finance tests may create FixedExpenses, Quotes, Sales — add `organizationId: testOrgId` to all those fixtures.

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest finance.routes.test --no-coverage
```

- [ ] **Step 3: Update finance.service.ts — getOpeningBalance + updateOpeningBalance**

```ts
export async function getOpeningBalance(organizationId: string): Promise<number> {
  const settings = await prisma.financeSettings.findUnique({ where: { organizationId } });
  return settings?.openingBalance ?? 0;
}

export async function updateOpeningBalance(openingBalance: number, organizationId: string): Promise<number> {
  const settings = await prisma.financeSettings.upsert({
    where: { organizationId },
    create: { organizationId, openingBalance },
    update: { openingBalance },
  });
  return settings.openingBalance;
}
```

- [ ] **Step 4: Update getFinanceSummary in finance.service.ts**

```ts
export async function getFinanceSummary(month: number, year: number, organizationId: string) {
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 1);

  // Auto-upsert FixedExpenseLogs for this org's active expenses
  const activeExpenses = await prisma.fixedExpense.findMany({ where: { isActive: true, organizationId } });
  for (const expense of activeExpenses) {
    await prisma.fixedExpenseLog.upsert({
      where: { fixedExpenseId_month_year: { fixedExpenseId: expense.id, month, year } },
      create: { fixedExpenseId: expense.id, month, year, status: 'PENDING' },
      update: {},
    });
  }

  const openingBalance = await getOpeningBalance(organizationId);

  // Transactions scoped to org via relationships
  const allTransactions = await prisma.cashTransaction.findMany({
    where: {
      OR: [
        { installment: { sale: { quote: { organizationId } } } },
        { fixedExpenseLog: { fixedExpense: { organizationId } } },
      ],
    },
    select: { type: true, amount: true },
  });
  const balance = computeBalance(openingBalance, allTransactions);

  const installments = await prisma.installment.findMany({
    where: { dueDate: { gte: monthStart, lt: monthEnd }, sale: { quote: { organizationId } } },
    include: { sale: { include: { quote: { include: { client: true } } } } },
  });

  const fixedExpenseLogs = await prisma.fixedExpenseLog.findMany({
    where: { month, year, fixedExpense: { organizationId } },
    include: { fixedExpense: true },
  });

  // ... rest of summary logic unchanged
}
```

Apply the same `organizationId` filter to `getDRE` — all `prisma.installment.findMany`, `prisma.fixedExpenseLog.findMany`, and `prisma.cashTransaction.findMany` calls get scoped via org relationship filters as shown above.

- [ ] **Step 5: Update finance.controller.ts**

Extract `organizationId` from `req.user` and pass to every service call.

- [ ] **Step 6: Run tests to verify they pass**

```bash
npx jest finance.routes.test --no-coverage
```

- [ ] **Step 7: Commit**

```bash
git add server/src/features/finance/
git commit -m "feat(finance): scope all queries by organizationId"
```

---

## Task 12 — Users controller: scope to org + inherit org on create

**Files:**
- Modify: `server/src/features/users/users.controller.ts`

- [ ] **Step 1: Update handleListUsers to scope to org**

```ts
export async function handleListUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const users = await prisma.user.findMany({
      where: { organizationId: organizationId ?? undefined },
      orderBy: { createdAt: 'desc' },
      select: USER_SELECT,
    });
    res.json(users);
  } catch (err) { next(err); }
}
```

- [ ] **Step 2: Update handleDeactivateUser to guard cross-org access**

Add org check before deactivating:
```ts
const existing = await prisma.user.findUnique({ where: { id: targetId } });
if (!existing || existing.organizationId !== authReq.user.organizationId) {
  res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
  return;
}
```

- [ ] **Step 3: Check that user creation (in auth.controller.ts register) inherits org**

The `register` endpoint in `auth.controller.ts` is currently unrestricted. It should now be restricted to ADMIN and inherit `organizationId` from the requesting ADMIN.

Update the `register` function in `auth.controller.ts`:
```ts
export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }

    const { email, password, role } = parsed.data;
    const { organizationId } = (req as AuthenticatedRequest).user;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) { res.status(400).json({ error: 'Email already in use', code: 'EMAIL_TAKEN' }); return; }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, role, organizationId: organizationId ?? undefined },
      select: { id: true, email: true, role: true, isActive: true, createdAt: true },
    });
    res.status(201).json(user);
  } catch (err) { next(err); }
}
```

Also update `registerSchema` to disallow `SUPER_ADMIN`:
```ts
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['ADMIN', 'SALES', 'FINANCE']),
});
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd server
./node_modules/.bin/tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add server/src/features/users/users.controller.ts server/src/features/auth/auth.controller.ts
git commit -m "feat(users): scope list/deactivate to org; register inherits org from req.user"
```

---

## Task 13 — Seed: SUPER_ADMIN + Organization + demo data

**Files:**
- Modify: `server/src/prisma/seed.ts`

- [ ] **Step 1: Replace seed.ts content**

```ts
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const SALT_ROUNDS = 12;

async function main() {
  console.log('Seeding...');

  // SUPER_ADMIN (no org)
  const superHash = await bcrypt.hash('super123', SALT_ROUNDS);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'super@constru.dev' },
    update: {},
    create: { email: 'super@constru.dev', passwordHash: superHash, role: 'SUPER_ADMIN', isActive: true },
  });

  // Demo organization
  const org = await prisma.organization.upsert({
    where: { id: 'cldefaultorg0000000000000' },
    update: {},
    create: { id: 'cldefaultorg0000000000000', name: 'Constru Demo', isActive: true },
  });

  // Demo users in org
  const adminHash   = await bcrypt.hash('admin123',   SALT_ROUNDS);
  const salesHash   = await bcrypt.hash('sales123',   SALT_ROUNDS);
  const financeHash = await bcrypt.hash('finance123', SALT_ROUNDS);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@constru.dev' },
    update: {},
    create: { email: 'admin@constru.dev', passwordHash: adminHash, role: 'ADMIN', isActive: true, organizationId: org.id },
  });

  await prisma.user.upsert({
    where: { email: 'vendas@constru.dev' },
    update: {},
    create: { email: 'vendas@constru.dev', passwordHash: salesHash, role: 'SALES', isActive: true, organizationId: org.id },
  });

  await prisma.user.upsert({
    where: { email: 'financeiro@constru.dev' },
    update: {},
    create: { email: 'financeiro@constru.dev', passwordHash: financeHash, role: 'FINANCE', isActive: true, organizationId: org.id },
  });

  console.log(`✓ SUPER_ADMIN → ${superAdmin.email} (senha: super123)`);
  console.log(`✓ Org Demo    → ${org.name} (id: ${org.id})`);
  console.log(`✓ ADMIN       → ${admin.email} (senha: admin123)`);
  console.log('Done.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
```

- [ ] **Step 2: Run the seed to verify it works**

```bash
cd server
npx prisma db seed
```

Expected: `Done.` with no errors.

- [ ] **Step 3: Run full test suite to verify no regressions**

```bash
npx jest --no-coverage
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
git add server/src/prisma/seed.ts
git commit -m "feat(seed): add SUPER_ADMIN and demo org to seed data"
```

---

## Task 14 — Frontend: update AuthUser type + AppLayout + router

**Files:**
- Modify: `client/src/lib/jwt.ts`
- Modify: `client/src/layouts/AppLayout.tsx`
- Modify: `client/src/router/index.tsx`

- [ ] **Step 1: Update AuthUser in jwt.ts**

In `client/src/lib/jwt.ts`, update `AuthUser` and `decodeToken`:
```ts
export interface AuthUser {
  userId: string
  role: 'SUPER_ADMIN' | 'ADMIN' | 'SALES' | 'FINANCE'
  organizationId: string | null
}

export function decodeToken(token: string): AuthUser {
  try {
    const base64url = token.split('.')[1]
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as {
      userId: string
      role: string
      organizationId?: string | null
    }
    if (!payload.userId || !payload.role) throw new Error('Token payload missing required fields')
    return {
      userId: payload.userId,
      role: payload.role as AuthUser['role'],
      organizationId: payload.organizationId ?? null,
    }
  } catch {
    throw new Error('Invalid token')
  }
}
```

- [ ] **Step 2: Update AppLayout.tsx to handle SUPER_ADMIN**

In `client/src/layouts/AppLayout.tsx`, update the nav `<ul>` section:

```tsx
<ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
  {user?.role === 'SUPER_ADMIN' ? (
    <li>
      <Link to="/organizations" style={linkStyle}>Organizações</Link>
    </li>
  ) : (
    <>
      {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
        <li><Link to="/clients" style={linkStyle}>Clientes</Link></li>
      )}
      {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
        <li><Link to="/products" style={linkStyle}>Produtos</Link></li>
      )}
      {user?.role === 'ADMIN' && (
        <li><Link to="/kits" style={linkStyle}>Kits</Link></li>
      )}
      {user?.role === 'ADMIN' && (
        <li><Link to="/users" style={linkStyle}>Usuários</Link></li>
      )}
      {(user?.role === 'SALES' || user?.role === 'ADMIN') && (
        <li><Link to="/quotes" style={linkStyle}>Orçamentos</Link></li>
      )}
      {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
        <li><Link to="/finance" style={linkStyle}>Financeiro</Link></li>
      )}
      {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
        <li><Link to="/dre" style={linkStyle}>DRE</Link></li>
      )}
      {(user?.role === 'ADMIN' || user?.role === 'FINANCE') && (
        <li><Link to="/fixed-expenses" style={linkStyle}>Despesas Fixas</Link></li>
      )}
    </>
  )}
</ul>
```

- [ ] **Step 3: Add /organizations route in router/index.tsx**

Import the new page:
```ts
import { OrganizationsPage } from '@/features/organizations/OrganizationsPage'
```

Add route:
```ts
const organizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/organizations',
  component: OrganizationsPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'SUPER_ADMIN') throw redirect({ to: '/' })
  },
})
```

Add to routeTree:
```ts
authenticatedRoute.addChildren([
  // ... existing routes
  organizationsRoute,
])
```

- [ ] **Step 4: Verify client TypeScript compiles**

```bash
cd client
./node_modules/.bin/tsc --noEmit
```

Expected: one error about missing `OrganizationsPage` — that's ok, Task 15 will create it.

- [ ] **Step 5: Commit**

```bash
git add client/src/lib/jwt.ts client/src/layouts/AppLayout.tsx client/src/router/index.tsx
git commit -m "feat(client): add SUPER_ADMIN role and /organizations route"
```

---

## Task 15 — Frontend: OrganizationsPage

**Files:**
- Create: `client/src/features/organizations/OrganizationsPage.tsx`
- Create: `client/src/features/organizations/api.ts`
- Create: `client/src/features/organizations/hooks.ts`
- Create: `client/src/features/organizations/types.ts`

- [ ] **Step 1: Create types.ts**

```ts
export interface Organization {
  id: string
  name: string
  isActive: boolean
  createdAt: string
}
```

- [ ] **Step 2: Create api.ts**

```ts
import { api } from '@/lib/axios'
import type { Organization } from './types'

export async function listOrganizations(): Promise<Organization[]> {
  const { data } = await api.get<Organization[]>('/organizations')
  return data
}

export async function createOrganization(name: string): Promise<Organization> {
  const { data } = await api.post<Organization>('/organizations', { name })
  return data
}

export async function createAdminForOrg(
  orgId: string,
  email: string,
  password: string,
): Promise<void> {
  await api.post(`/organizations/${orgId}/admin`, { email, password })
}
```

- [ ] **Step 3: Create hooks.ts**

```ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { listOrganizations, createOrganization, createAdminForOrg } from './api'

export function useOrganizations() {
  return useQuery({ queryKey: ['organizations'], queryFn: listOrganizations })
}

export function useCreateOrganization() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => createOrganization(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organizations'] }),
  })
}

export function useCreateAdmin() {
  return useMutation({
    mutationFn: ({ orgId, email, password }: { orgId: string; email: string; password: string }) =>
      createAdminForOrg(orgId, email, password),
  })
}
```

- [ ] **Step 4: Create OrganizationsPage.tsx**

```tsx
import { useState } from 'react'
import { useOrganizations, useCreateOrganization, useCreateAdmin } from './hooks'

export function OrganizationsPage() {
  const { data: orgs, isLoading } = useOrganizations()
  const createOrgMutation = useCreateOrganization()
  const createAdminMutation = useCreateAdmin()

  const [newOrgName, setNewOrgName] = useState('')
  const [orgError, setOrgError] = useState<string | null>(null)

  const [adminModal, setAdminModal] = useState<{ orgId: string; orgName: string } | null>(null)
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminError, setAdminError] = useState<string | null>(null)

  const inputStyle: React.CSSProperties = {
    display: 'block', width: '100%', padding: 'var(--space-1)',
    borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '1rem',
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault()
    setOrgError(null)
    try {
      await createOrgMutation.mutateAsync(newOrgName)
      setNewOrgName('')
    } catch {
      setOrgError('Erro ao criar organização.')
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault()
    if (!adminModal) return
    setAdminError(null)
    try {
      await createAdminMutation.mutateAsync({ orgId: adminModal.orgId, email: adminEmail, password: adminPassword })
      setAdminModal(null)
      setAdminEmail('')
      setAdminPassword('')
    } catch {
      setAdminError('Erro ao criar admin. Verifique se o e-mail já está em uso.')
    }
  }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>

  return (
    <div style={{ maxWidth: 720 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Organizações</h1>

      {/* Create org form */}
      <form onSubmit={handleCreateOrg} style={{ display: 'flex', gap: 'var(--space-1)', marginBottom: 'var(--space-3)' }}>
        <input
          style={{ ...inputStyle, flex: 1 }}
          placeholder="Nome da organização"
          value={newOrgName}
          onChange={e => setNewOrgName(e.target.value)}
          required
        />
        <button
          type="submit"
          disabled={createOrgMutation.isPending}
          style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}
        >
          + Nova Org
        </button>
      </form>
      {orgError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>{orgError}</p>}

      {/* Organizations table */}
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, border: '1px solid var(--color-neutral-300)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Nome</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Status</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Criada em</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {orgs?.length === 0 && (
              <tr><td colSpan={4} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>Nenhuma organização.</td></tr>
            )}
            {orgs?.map((org, i) => (
              <tr key={org.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td style={{ padding: 'var(--space-1) var(--space-2)' }}>{org.name}</td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', color: org.isActive ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {org.isActive ? 'Ativa' : 'Inativa'}
                </td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>
                  {new Date(org.createdAt).toLocaleDateString('pt-BR')}
                </td>
                <td style={{ padding: 'var(--space-1) var(--space-2)' }}>
                  <button
                    onClick={() => setAdminModal({ orgId: org.id, orgName: org.name })}
                    style={{ background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
                  >
                    Criar Admin
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create admin modal */}
      {adminModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <form
            onSubmit={handleCreateAdmin}
            style={{ background: 'var(--color-surface)', padding: 'var(--space-4)', borderRadius: 8, width: 380, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
          >
            <h2 style={{ fontSize: '1.1rem', margin: 0 }}>Criar Admin — {adminModal.orgName}</h2>
            {adminError && <p style={{ color: 'var(--color-danger)', margin: 0, fontSize: '0.875rem' }}>{adminError}</p>}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>E-mail</span>
              <input type="email" style={inputStyle} value={adminEmail} onChange={e => setAdminEmail(e.target.value)} required />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>Senha (mín. 8 caracteres)</span>
              <input type="password" style={inputStyle} value={adminPassword} onChange={e => setAdminPassword(e.target.value)} required minLength={8} />
            </label>
            <div style={{ display: 'flex', gap: 'var(--space-1)', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setAdminModal(null)} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" disabled={createAdminMutation.isPending} style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
                {createAdminMutation.isPending ? 'Criando...' : 'Criar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Verify client builds**

```bash
cd client
npm run build
```

Expected: build succeeds with no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add client/src/features/organizations/
git commit -m "feat(client): add OrganizationsPage for SUPER_ADMIN"
```

---

## Task 16 — Final: full test suite + build verification

- [ ] **Step 1: Run all server tests**

```bash
cd server
npx jest --no-coverage
```

Expected: all tests pass.

- [ ] **Step 2: Run client build**

```bash
cd client
npm run build
```

Expected: no TypeScript errors, build succeeds.

- [ ] **Step 3: Run seed on a clean DB to verify end-to-end setup**

```bash
cd server
npx prisma migrate reset --force
```

Expected: migrations applied, seed runs, no errors.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: multi-tenancy — Organization model, SUPER_ADMIN role, all data scoped by org"
git push origin main
```
