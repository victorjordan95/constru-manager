# Expenses Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the "Despesas Fixas" module to "Despesas" and add support for one-time expenses (avulsas) alongside recurring ones, with month-based filtering on the list page.

**Architecture:** Prisma models renamed in TypeScript via `@@map` and `@map` directives (zero DB table/column renames — only new columns added via migration). Finance service updated to skip one-time expense log creation for months that don't match the expense's `dueDate`. Frontend folder renamed and form extended with an `isRecurring` toggle that shows/hides conditional fields.

**Tech Stack:** Prisma 6, Express 5, TypeScript 6, Zod 4, React/Vite, TanStack Router, TanStack Query, Zustand.

---

## File Map

**Backend — create (replacing fixed-expenses folder):**
- `server/src/features/expenses/expenses.types.ts`
- `server/src/features/expenses/expenses.service.ts`
- `server/src/features/expenses/expenses.controller.ts`
- `server/src/features/expenses/expenses.routes.ts`
- `server/src/features/expenses/expenses.routes.test.ts`

**Backend — modify:**
- `server/src/prisma/schema.prisma`
- `server/src/prisma/migrations/20260521000002_expenses_redesign/migration.sql` (create)
- `server/src/features/finance/finance.service.ts`
- `server/src/app.ts`

**Backend — delete:**
- `server/src/features/fixed-expenses/fixed-expenses.types.ts`
- `server/src/features/fixed-expenses/fixed-expenses.service.ts`
- `server/src/features/fixed-expenses/fixed-expenses.controller.ts`
- `server/src/features/fixed-expenses/fixed-expenses.routes.ts`
- `server/src/features/fixed-expenses/fixed-expenses.routes.test.ts`

**Frontend — create (replacing fixed-expenses folder):**
- `client/src/features/expenses/types.ts`
- `client/src/features/expenses/api.ts`
- `client/src/features/expenses/hooks.ts`
- `client/src/features/expenses/categories.ts`
- `client/src/features/expenses/index.ts`
- `client/src/features/expenses/ExpensesListPage.tsx`
- `client/src/features/expenses/ExpenseFormPage.tsx`

**Frontend — modify:**
- `client/src/features/finance/types.ts`
- `client/src/features/finance/FinanceDashboardPage.tsx`
- `client/src/router/index.tsx`
- `client/src/layouts/AppLayout.tsx`

**Frontend — delete:**
- All files under `client/src/features/fixed-expenses/`

---

## Task 1: Prisma schema + migration

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Create: `server/src/prisma/migrations/20260521000002_expenses_redesign/migration.sql`

- [ ] **Step 1: Update schema.prisma — rename FixedExpense → Expense**

Replace the `FixedExpense` model block (lines 252–263):

```prisma
model Expense {
  id             String       @id @default(cuid())
  name           String
  amount         Int
  isRecurring    Boolean      @default(true)
  dueDay         Int?
  dueDate        DateTime?
  category       String?
  isActive       Boolean      @default(true)
  endsAt         DateTime?
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id])
  logs           ExpenseLog[]

  @@map("FixedExpense")
}
```

- [ ] **Step 2: Update schema.prisma — rename FixedExpenseLog → ExpenseLog**

Replace the `FixedExpenseLog` model block (lines 265–276):

```prisma
model ExpenseLog {
  id          String           @id @default(cuid())
  expense     Expense          @relation(fields: [expenseId], references: [id])
  expenseId   String           @map("fixedExpenseId")
  month       Int
  year        Int
  status      ExpenseLogStatus @default(PENDING)
  paidAt      DateTime?
  transaction CashTransaction?

  @@unique([expenseId, month, year], map: "FixedExpenseLog_fixedExpenseId_month_year_key")
  @@map("FixedExpenseLog")
}
```

- [ ] **Step 3: Update schema.prisma — Organization relation**

In the `Organization` model, replace:
```prisma
  fixedExpenses   FixedExpense[]
```
with:
```prisma
  expenses        Expense[]
```

- [ ] **Step 4: Update schema.prisma — CashTransaction fields**

In the `CashTransaction` model, replace:
```prisma
  fixedExpenseLogId String?          @unique
  fixedExpenseLog   FixedExpenseLog? @relation(fields: [fixedExpenseLogId], references: [id])
```
with:
```prisma
  expenseLogId   String?     @unique @map("fixedExpenseLogId")
  expenseLog     ExpenseLog? @relation(fields: [expenseLogId], references: [id])
```

- [ ] **Step 5: Create the migration SQL file**

Create file `server/src/prisma/migrations/20260521000002_expenses_redesign/migration.sql`:

```sql
-- Add isRecurring column (default true = all existing are recurring)
ALTER TABLE "FixedExpense" ADD COLUMN "isRecurring" BOOLEAN NOT NULL DEFAULT true;

-- Add dueDate column for one-time expenses
ALTER TABLE "FixedExpense" ADD COLUMN "dueDate" TIMESTAMP(3);

-- Make dueDay optional (one-time expenses won't have it)
ALTER TABLE "FixedExpense" ALTER COLUMN "dueDay" DROP NOT NULL;
```

- [ ] **Step 6: Run prisma generate**

```bash
cd server && npx prisma generate
```

Expected: `✔ Generated Prisma Client` with no errors. The client now exposes `prisma.expense` and `prisma.expenseLog`.

- [ ] **Step 7: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/prisma/migrations/
git commit -m "feat(schema): rename FixedExpense→Expense, add isRecurring+dueDate fields"
```

---

## Task 2: Backend — expenses feature folder

**Files:**
- Create: `server/src/features/expenses/expenses.types.ts`
- Create: `server/src/features/expenses/expenses.service.ts`
- Create: `server/src/features/expenses/expenses.controller.ts`
- Create: `server/src/features/expenses/expenses.routes.ts`

- [ ] **Step 1: Create expenses.types.ts**

```typescript
import { z } from 'zod';

export const createExpenseSchema = z.discriminatedUnion('isRecurring', [
  z.object({
    isRecurring: z.literal(true),
    name: z.string().min(1, 'name is required'),
    amount: z.number().int().min(1),
    dueDay: z.number().int().min(1).max(28),
    dueDate: z.null().optional(),
    category: z.string().optional(),
    endsAt: z.string().datetime().optional().nullable(),
  }),
  z.object({
    isRecurring: z.literal(false),
    name: z.string().min(1, 'name is required'),
    amount: z.number().int().min(1),
    dueDate: z.string().datetime(),
    dueDay: z.null().optional(),
    category: z.string().optional(),
    endsAt: z.null().optional(),
  }),
]);

export const updateExpenseSchema = z.object({
  name: z.string().min(1).optional(),
  amount: z.number().int().min(1).optional(),
  dueDay: z.number().int().min(1).max(28).optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  category: z.string().optional(),
  endsAt: z.string().datetime().optional().nullable(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
```

- [ ] **Step 2: Create expenses.service.ts**

```typescript
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateExpenseInput, UpdateExpenseInput } from './expenses.types';

export function listExpenses(organizationId: string) {
  return prisma.expense.findMany({ where: { isActive: true, organizationId }, orderBy: { name: 'asc' } });
}

export function getExpense(id: string, organizationId: string) {
  return prisma.expense.findFirst({ where: { id, isActive: true, organizationId } });
}

export function createExpense(data: CreateExpenseInput & { organizationId: string }) {
  return prisma.expense.create({
    data: {
      name: data.name,
      amount: data.amount,
      isRecurring: data.isRecurring,
      dueDay: data.isRecurring ? data.dueDay : null,
      dueDate: data.isRecurring ? null : (data.dueDate ? new Date(data.dueDate) : null),
      category: data.category ?? null,
      endsAt: data.isRecurring && data.endsAt ? new Date(data.endsAt) : null,
      organizationId: data.organizationId,
    },
  });
}

export async function updateExpense(id: string, organizationId: string, data: UpdateExpenseInput) {
  try {
    return await prisma.expense.update({
      where: { id, isActive: true, organizationId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.dueDay !== undefined && { dueDay: data.dueDay }),
        ...(data.dueDate !== undefined && { dueDate: data.dueDate ? new Date(data.dueDate) : null }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.endsAt !== undefined && { endsAt: data.endsAt ? new Date(data.endsAt) : null }),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}

export async function softDeleteExpense(id: string, organizationId: string): Promise<boolean> {
  try {
    await prisma.expense.update({ where: { id, isActive: true, organizationId }, data: { isActive: false } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return false;
    throw err;
  }
}
```

- [ ] **Step 3: Create expenses.controller.ts**

```typescript
import { Request, Response, NextFunction } from 'express';
import { listExpenses, getExpense, createExpense, updateExpense, softDeleteExpense } from './expenses.service';
import { createExpenseSchema, updateExpenseSchema } from './expenses.types';
import { AuthenticatedRequest } from '../auth/auth.types';

export async function handleListExpenses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    res.json(await listExpenses(organizationId!));
  } catch (err) { next(err); }
}

export async function handleGetExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const expense = await getExpense(req.params.id as string, organizationId!);
    if (!expense) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.json(expense);
  } catch (err) { next(err); }
}

export async function handleCreateExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    res.status(201).json(await createExpense({ ...parsed.data, organizationId: organizationId! }));
  } catch (err) { next(err); }
}

export async function handleUpdateExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const parsed = updateExpenseSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return; }
    const result = await updateExpense(req.params.id as string, organizationId!, parsed.data);
    if (!result) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.json(result);
  } catch (err) { next(err); }
}

export async function handleDeleteExpense(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const ok = await softDeleteExpense(req.params.id as string, organizationId!);
    if (!ok) { res.status(404).json({ error: 'Expense not found', code: 'NOT_FOUND' }); return; }
    res.status(204).send();
  } catch (err) { next(err); }
}
```

- [ ] **Step 4: Create expenses.routes.ts**

```typescript
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import {
  handleListExpenses,
  handleGetExpense,
  handleCreateExpense,
  handleUpdateExpense,
  handleDeleteExpense,
} from './expenses.controller';

export const expensesRouter = Router();

expensesRouter.use(authenticate, authorize('ADMIN', 'FINANCE'));

expensesRouter.get('/', handleListExpenses);
expensesRouter.get('/:id', handleGetExpense);
expensesRouter.post('/', handleCreateExpense);
expensesRouter.put('/:id', handleUpdateExpense);
expensesRouter.delete('/:id', handleDeleteExpense);
```

- [ ] **Step 5: Update app.ts**

Replace:
```typescript
import { fixedExpensesRouter } from './features/fixed-expenses/fixed-expenses.routes';
```
with:
```typescript
import { expensesRouter } from './features/expenses/expenses.routes';
```

Replace:
```typescript
app.use('/fixed-expenses', authenticate, activeSubCheck, fixedExpensesRouter);
```
with:
```typescript
app.use('/expenses', authenticate, activeSubCheck, expensesRouter);
```

- [ ] **Step 6: Delete old fixed-expenses files**

```bash
rm server/src/features/fixed-expenses/fixed-expenses.types.ts
rm server/src/features/fixed-expenses/fixed-expenses.service.ts
rm server/src/features/fixed-expenses/fixed-expenses.controller.ts
rm server/src/features/fixed-expenses/fixed-expenses.routes.ts
```

(Leave the test file for now — will be replaced in Task 4.)

- [ ] **Step 7: Build check**

```bash
cd server && npx tsc --noEmit
```

Expected: zero errors. Fix any import issues before continuing.

- [ ] **Step 8: Commit**

```bash
git add server/src/features/expenses/ server/src/app.ts
git rm server/src/features/fixed-expenses/fixed-expenses.types.ts server/src/features/fixed-expenses/fixed-expenses.service.ts server/src/features/fixed-expenses/fixed-expenses.controller.ts server/src/features/fixed-expenses/fixed-expenses.routes.ts
git commit -m "feat(expenses): rename fixed-expenses feature, add isRecurring/dueDate support"
```

---

## Task 3: Backend — finance.service.ts

**Files:**
- Modify: `server/src/features/finance/finance.service.ts`

- [ ] **Step 1: Update getFinanceSummary — expense log seeding loop**

Replace the block starting at line 39 (`const activeExpenses = await prisma.fixedExpense...`):

```typescript
  const activeExpenses = await prisma.expense.findMany({ where: { isActive: true, organizationId } });
  for (const expense of activeExpenses) {
    if (expense.endsAt && expense.endsAt < monthStart) {
      await prisma.expense.update({ where: { id: expense.id }, data: { isActive: false } });
      continue;
    }
    if (!expense.isRecurring) {
      if (!expense.dueDate) continue;
      const d = expense.dueDate;
      if (d.getFullYear() !== year || d.getMonth() + 1 !== month) continue;
    }
    await prisma.expenseLog.upsert({
      where: { expenseId_month_year: { expenseId: expense.id, month, year } },
      create: { expenseId: expense.id, month, year, status: 'PENDING' },
      update: {},
    });
  }
```

- [ ] **Step 2: Update getFinanceSummary — allTransactions query**

Replace the `allTransactions` query (references `fixedExpenseLog`):
```typescript
  const allTransactions = await prisma.cashTransaction.findMany({
    where: {
      OR: [
        { installment: { sale: { quote: { organizationId } } } },
        { expenseLog: { expense: { organizationId } } },
      ],
    },
    select: { type: true, amount: true },
  });
```

- [ ] **Step 3: Update getFinanceSummary — expenseLogs query**

Replace the `expenseLogs` query:
```typescript
  const expenseLogs = await prisma.expenseLog.findMany({
    where: { month, year, expense: { organizationId, isActive: true } },
    include: { expense: { select: { name: true, category: true, dueDay: true, dueDate: true, isRecurring: true, amount: true } } },
    orderBy: [{ expense: { dueDay: { sort: 'asc', nulls: 'last' } } }],
  });
```

- [ ] **Step 4: Update getFinanceSummary — outgoing + monthTransactions**

Replace the `outgoing` line:
```typescript
  const outgoing = expenseLogs.filter((l) => l.status === 'PENDING').reduce((s, l) => s + l.expense.amount, 0);
```

Replace the `monthTransactions` query:
```typescript
  const monthTransactions = await prisma.cashTransaction.findMany({
    where: {
      date: { gte: monthStart, lt: monthEnd },
      OR: [
        { installment: { sale: { quote: { organizationId } } } },
        { expenseLog: { expense: { organizationId } } },
      ],
    },
    select: { type: true, amount: true },
  });
```

- [ ] **Step 5: Update getFinanceSummary — expenseLogs mapping in return**

Replace the `expenseLogs:` block in the return statement:
```typescript
    expenseLogs: expenseLogs.map((l) => ({
      id: l.id,
      expenseName: l.expense.name,
      category: l.expense.category,
      dueDay: l.expense.dueDay ?? null,
      dueDate: l.expense.dueDate ? l.expense.dueDate.toISOString().slice(0, 10) : null,
      isRecurring: l.expense.isRecurring,
      amount: l.expense.amount,
      status: l.status,
    })),
```

- [ ] **Step 6: Update payExpenseLog function**

Replace the entire `payExpenseLog` function body:
```typescript
export async function payExpenseLog(id: string, organizationId: string) {
  const log = await prisma.expenseLog.findFirst({
    where: { id, expense: { organizationId } },
    include: { expense: { select: { name: true, amount: true } } },
  });
  if (!log) return { error: 'NOT_FOUND' as const };
  if (log.status === 'PAID') return { error: 'ALREADY_PAID' as const };

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.expenseLog.update({ where: { id }, data: { status: 'PAID', paidAt: now } });
    await tx.cashTransaction.create({
      data: {
        type: 'EXPENSE',
        amount: log.expense.amount,
        date: now,
        origin: 'FIXED_EXPENSE',
        description: log.expense.name,
        expenseLogId: id,
      },
    });
  });

  const updated = await prisma.expenseLog.findUnique({ where: { id } });
  return { log: updated };
}
```

- [ ] **Step 7: Update getDRE — expense log seeding loop**

Replace the `activeExpenses` block in `getDRE` (starts at line 272):
```typescript
  const activeExpenses = await prisma.expense.findMany({ where: { isActive: true, organizationId } });
  for (const expense of activeExpenses) {
    if (expense.endsAt && expense.endsAt < monthStart) {
      await prisma.expense.update({ where: { id: expense.id }, data: { isActive: false } });
      continue;
    }
    if (!expense.isRecurring) {
      if (!expense.dueDate) continue;
      const d = expense.dueDate;
      if (d.getFullYear() !== year || d.getMonth() + 1 !== month) continue;
    }
    await prisma.expenseLog.upsert({
      where: { expenseId_month_year: { expenseId: expense.id, month, year } },
      create: { expenseId: expense.id, month, year, status: 'PENDING' },
      update: {},
    });
  }
```

- [ ] **Step 8: Update getDRE — Promise.all queries**

Replace the four queries in `Promise.all`:
```typescript
  const [installments, expenseLogs, incomeTransactions, expenseTransactions] = await Promise.all([
    prisma.installment.findMany({
      where: { dueDate: { gte: monthStart, lt: monthEnd }, status: { not: 'PAID' }, sale: { quote: { organizationId } } },
      select: { amount: true },
    }),
    prisma.expenseLog.findMany({
      where: { month, year, status: 'PENDING', expense: { organizationId, isActive: true } },
      include: { expense: { select: { amount: true, category: true } } },
    }),
    prisma.cashTransaction.findMany({
      where: {
        type: 'INCOME',
        date: { gte: monthStart, lt: monthEnd },
        installment: { sale: { quote: { organizationId } } },
      },
      select: { amount: true },
    }),
    prisma.cashTransaction.findMany({
      where: {
        type: 'EXPENSE',
        date: { gte: monthStart, lt: monthEnd },
        expenseLog: { expense: { organizationId } },
      },
      include: {
        expenseLog: { include: { expense: { select: { category: true } } } },
      },
    }),
  ]);
```

- [ ] **Step 9: Update getDRE — category mapping**

Replace the two reduce lines and category maps:
```typescript
  const despesaPrevista  = expenseLogs.reduce((s, l) => s + l.expense.amount, 0);

  // ... (receitaPrevista, receitaRealizada, despesaRealizada unchanged)

  for (const log of expenseLogs) {
    const cat = log.expense.category ?? null;
    prevMap.set(cat, (prevMap.get(cat) ?? 0) + log.expense.amount);
  }

  for (const tx of expenseTransactions) {
    const cat = tx.expenseLog?.expense.category ?? null;
    realMap.set(cat, (realMap.get(cat) ?? 0) + tx.amount);
  }
```

- [ ] **Step 10: Update getCashflow — OR clause**

In `getCashflow`, replace the `OR` clause in the transactions query:
```typescript
        OR: [
          { installment: { sale: { quote: { organizationId } } } },
          { expenseLog: { expense: { organizationId } } },
        ],
```

- [ ] **Step 11: Build check**

```bash
cd server && npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 12: Commit**

```bash
git add server/src/features/finance/finance.service.ts
git commit -m "feat(finance): update service to use Expense/ExpenseLog, support one-time expense logs"
```

---

## Task 4: Backend — tests

**Files:**
- Create: `server/src/features/expenses/expenses.routes.test.ts`
- Delete: `server/src/features/fixed-expenses/fixed-expenses.routes.test.ts`

- [ ] **Step 1: Create expenses.routes.test.ts**

```typescript
import request from 'supertest';
import app from '../../app';
import { prisma } from '../../lib/prisma';
import { hashPassword, signAccessToken } from '../auth/auth.service';

const UNIQUE = `p5-expenses-${Date.now()}`;
const ADMIN_EMAIL = `${UNIQUE}-admin@test.com`;
const FINANCE_EMAIL = `${UNIQUE}-finance@test.com`;
const SALES_EMAIL = `${UNIQUE}-sales@test.com`;

let adminToken: string;
let financeToken: string;
let salesToken: string;
let testOrgId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } });
  testOrgId = org.id;
  const pw = await hashPassword('TestPass123!');
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: FINANCE_EMAIL, passwordHash: pw, role: 'FINANCE', organizationId: testOrgId },
      { email: SALES_EMAIL, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
    ],
  });
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, FINANCE_EMAIL, SALES_EMAIL] } },
    select: { id: true, email: true, role: true },
  });
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: byEmail[ADMIN_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: byEmail[FINANCE_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
  salesToken = signAccessToken({ userId: byEmail[SALES_EMAIL].id, role: byEmail[SALES_EMAIL].role, organizationId: testOrgId, subscriptionStatus: null });
});

afterAll(async () => {
  const expenses = await prisma.expense.findMany({
    where: { name: { startsWith: UNIQUE } },
    select: { id: true },
  });
  const ids = expenses.map((e) => e.id);
  await prisma.expenseLog.deleteMany({ where: { expenseId: { in: ids } } });
  await prisma.expense.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } });
  await prisma.$disconnect();
});

// ─── POST /expenses (recurring) ───────────────────────────────────────────────

describe('POST /expenses — recurring', () => {
  it('creates recurring expense (ADMIN)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Aluguel`, amount: 200000, dueDay: 5, category: 'Aluguel' });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe(`${UNIQUE} Aluguel`);
    expect(res.body.isRecurring).toBe(true);
    expect(res.body.dueDay).toBe(5);
    expect(res.body.dueDate).toBeNull();
    expect(res.body.isActive).toBe(true);
  });

  it('creates recurring expense (FINANCE)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Internet`, amount: 15000, dueDay: 10 });
    expect(res.status).toBe(201);
    expect(res.body.category).toBeNull();
  });

  it('returns 400 VALIDATION_ERROR for missing dueDay on recurring', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Bad`, amount: 10000 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for dueDay > 28', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Bad2`, amount: 10000, dueDay: 31 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} Blocked`, amount: 10000, dueDay: 5 });
    expect(res.status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post('/expenses')
      .send({ isRecurring: true, name: `${UNIQUE} NoAuth`, amount: 10000, dueDay: 5 });
    expect(res.status).toBe(401);
  });
});

// ─── POST /expenses (one-time) ────────────────────────────────────────────────

describe('POST /expenses — one-time', () => {
  it('creates one-time expense with dueDate (ADMIN)', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: false, name: `${UNIQUE} Boleto`, amount: 50000, dueDate: '2026-06-15T12:00:00.000Z' });
    expect(res.status).toBe(201);
    expect(res.body.isRecurring).toBe(false);
    expect(res.body.dueDay).toBeNull();
    expect(res.body.dueDate).toBeTruthy();
  });

  it('returns 400 VALIDATION_ERROR for missing dueDate on one-time', async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: false, name: `${UNIQUE} NoDueDate`, amount: 10000 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

// ─── GET /expenses ────────────────────────────────────────────────────────────

describe('GET /expenses', () => {
  it('returns 200 array (ADMIN)', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 200 array (FINANCE)', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .get('/expenses')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(res.status).toBe(403);
  });
});

// ─── GET /expenses/:id ────────────────────────────────────────────────────────

describe('GET /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToGet`, amount: 30000, dueDay: 7 });
    expenseId = res.body.id;
  });

  it('returns the expense by id (ADMIN)', async () => {
    const res = await request(app)
      .get(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(expenseId);
    expect(res.body.name).toBe(`${UNIQUE} ToGet`);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .get('/expenses/nonexistent')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

// ─── PUT /expenses/:id ────────────────────────────────────────────────────────

describe('PUT /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToEdit`, amount: 50000, dueDay: 15 });
    expenseId = res.body.id;
  });

  it('updates name and amount (ADMIN)', async () => {
    const res = await request(app)
      .put(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${UNIQUE} Edited`, amount: 60000 });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(`${UNIQUE} Edited`);
    expect(res.body.amount).toBe(60000);
    expect(res.body.dueDay).toBe(15);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .put('/expenses/nonexistent')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'X' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

// ─── DELETE /expenses/:id ─────────────────────────────────────────────────────

describe('DELETE /expenses/:id', () => {
  let expenseId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post('/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRecurring: true, name: `${UNIQUE} ToDelete`, amount: 10000, dueDay: 20 });
    expenseId = res.body.id;
  });

  it('soft-deletes (ADMIN) returns 204', async () => {
    const res = await request(app)
      .delete(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(204);
  });

  it('returns 404 after soft-delete', async () => {
    const res = await request(app)
      .delete(`/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 2: Delete old test file**

```bash
git rm server/src/features/fixed-expenses/fixed-expenses.routes.test.ts
```

- [ ] **Step 3: Run the tests (requires DB running)**

```bash
cd server && npm test -- --testPathPattern=expenses.routes
```

Expected: All test suites pass. If DB is not running, skip this step and mark for CI verification.

- [ ] **Step 4: Commit**

```bash
git add server/src/features/expenses/expenses.routes.test.ts
git commit -m "test(expenses): update integration tests for renamed/extended expenses API"
```

---

## Task 5: Frontend — expenses feature folder

**Files:**
- Create: `client/src/features/expenses/types.ts`
- Create: `client/src/features/expenses/api.ts`
- Create: `client/src/features/expenses/hooks.ts`
- Create: `client/src/features/expenses/categories.ts`
- Create: `client/src/features/expenses/index.ts`

- [ ] **Step 1: Create types.ts**

```typescript
export interface Expense {
  id: string
  name: string
  amount: number
  isRecurring: boolean
  dueDay: number | null
  dueDate: string | null
  category: string | null
  isActive: boolean
  endsAt: string | null
}

export interface CreateExpensePayload {
  isRecurring: boolean
  name: string
  amount: number
  dueDay?: number | null
  dueDate?: string | null
  category?: string
  endsAt?: string | null
}

export type UpdateExpensePayload = Partial<Omit<CreateExpensePayload, 'isRecurring'>>
```

- [ ] **Step 2: Create api.ts**

```typescript
import { api } from '@/lib/axios'
import type { Expense, CreateExpensePayload, UpdateExpensePayload } from './types'

export async function listExpenses(): Promise<Expense[]> {
  const { data } = await api.get<Expense[]>('/expenses')
  return data
}

export async function getExpense(id: string): Promise<Expense> {
  const { data } = await api.get<Expense>(`/expenses/${id}`)
  return data
}

export async function createExpense(payload: CreateExpensePayload): Promise<Expense> {
  const { data } = await api.post<Expense>('/expenses', payload)
  return data
}

export async function updateExpense(id: string, payload: UpdateExpensePayload): Promise<Expense> {
  const { data } = await api.put<Expense>(`/expenses/${id}`, payload)
  return data
}

export async function deleteExpense(id: string): Promise<void> {
  await api.delete(`/expenses/${id}`)
}
```

- [ ] **Step 3: Create hooks.ts**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { listExpenses, getExpense, createExpense, updateExpense, deleteExpense } from './api'
import type { CreateExpensePayload, UpdateExpensePayload } from './types'

export function useExpenses() {
  return useQuery({ queryKey: ['expenses'], queryFn: listExpenses })
}

export function useExpense(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['expenses', id],
    queryFn: () => getExpense(id),
    enabled: (options?.enabled ?? true) && Boolean(id),
  })
}

export function useCreateExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateExpensePayload) => createExpense(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}

export function useUpdateExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateExpensePayload }) =>
      updateExpense(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}

export function useDeleteExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteExpense(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  })
}
```

- [ ] **Step 4: Create categories.ts**

```typescript
export const EXPENSE_CATEGORIES = [
  'Imposto',
  'Financiamento',
  'Contabilidade',
  'Utilidades',
  'Mensalidade',
  'Aluguel',
  'Pessoal',
  'Seguro',
] as const

export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number] | 'Outros'

export function isOtherCategory(cat: string | null | undefined): boolean {
  if (!cat) return false
  return !(EXPENSE_CATEGORIES as readonly string[]).includes(cat)
}
```

- [ ] **Step 5: Create index.ts**

```typescript
// Expenses feature public API
```

- [ ] **Step 6: Commit**

```bash
git add client/src/features/expenses/
git commit -m "feat(expenses): add frontend types, api, hooks for expenses feature"
```

---

## Task 6: Frontend — router + AppLayout

**Files:**
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Update router/index.tsx — imports**

Replace lines 21–22:
```typescript
import { FixedExpensesListPage } from '@/features/fixed-expenses/FixedExpensesListPage'
import { FixedExpenseFormPage } from '@/features/fixed-expenses/FixedExpenseFormPage'
```
with:
```typescript
import { ExpensesListPage } from '@/features/expenses/ExpensesListPage'
import { ExpenseFormPage } from '@/features/expenses/ExpenseFormPage'
```

- [ ] **Step 2: Update router/index.tsx — route definitions**

Replace the three route definitions for fixed-expenses (lines 204–220):
```typescript
const expensesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses',
  component: ExpensesListPage,
})

const expenseCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/new',
  component: ExpenseFormPage,
})

const expenseEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/$id/edit',
  component: ExpenseFormPage,
})
```

- [ ] **Step 3: Update router/index.tsx — routeTree**

In the `routeTree` definition, replace `fixedExpensesRoute, fixedExpenseCreateRoute, fixedExpenseEditRoute` with `expensesRoute, expenseCreateRoute, expenseEditRoute`.

(Search for `fixedExpensesRoute` in the routeTree children array and replace all three.)

- [ ] **Step 4: Update AppLayout.tsx — nav link**

Replace:
```typescript
<NavItem to="/fixed-expenses" label="Despesas Fixas" iconPath={icons.expenses} onClick={close} currentPath={path} />
```
with:
```typescript
<NavItem to="/expenses" label="Despesas" iconPath={icons.expenses} onClick={close} currentPath={path} />
```

- [ ] **Step 5: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: zero errors related to these files.

- [ ] **Step 6: Commit**

```bash
git add client/src/router/index.tsx client/src/layouts/AppLayout.tsx
git commit -m "feat(expenses): update routes /expenses and nav label"
```

---

## Task 7: Frontend — ExpenseFormPage

**Files:**
- Create: `client/src/features/expenses/ExpenseFormPage.tsx`

- [ ] **Step 1: Create ExpenseFormPage.tsx**

```tsx
import { useState, useEffect } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useExpense, useCreateExpense, useUpdateExpense } from './hooks'
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput'
import { EXPENSE_CATEGORIES, isOtherCategory } from './categories'
import { usePageTitle } from '@/hooks/usePageTitle'

type FormState = {
  name: string
  amountBrl: string
  isRecurring: boolean
  dueDay: string
  dueDate: string
  categorySelect: string
  categoryOther: string
  endsAt: string
}

const emptyRecurring: FormState = {
  name: '', amountBrl: '', isRecurring: true,
  dueDay: '1', dueDate: '', categorySelect: '', categoryOther: '', endsAt: '',
}

export function ExpenseFormPage() {
  usePageTitle('Despesas')
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { id?: string }
  const id = params.id
  const isEdit = Boolean(id)

  const { data: existing } = useExpense(id ?? '', { enabled: isEdit })
  const createMutation = useCreateExpense()
  const updateMutation = useUpdateExpense()
  const isPending = createMutation.isPending || updateMutation.isPending

  const [form, setForm] = useState<FormState>(emptyRecurring)
  const [serverError, setServerError] = useState<string | null>(null)

  useEffect(() => {
    if (existing) {
      const cat = existing.category ?? ''
      const other = isOtherCategory(cat)
      setForm({
        name: existing.name,
        amountBrl: centsToMasked(existing.amount),
        isRecurring: existing.isRecurring,
        dueDay: existing.dueDay != null ? String(existing.dueDay) : '1',
        dueDate: existing.dueDate ? existing.dueDate.slice(0, 10) : '',
        categorySelect: cat === '' ? '' : other ? 'Outros' : cat,
        categoryOther: other ? cat : '',
        endsAt: existing.endsAt ? existing.endsAt.slice(0, 10) : '',
      })
    } else if (!isEdit) {
      setForm(emptyRecurring)
      setServerError(null)
    }
  }, [existing, isEdit, id])

  function set(field: keyof FormState, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError(null)
    const amount = parseCurrencyInput(form.amountBrl)
    if (isNaN(amount) || amount <= 0) { setServerError('Valor inválido.'); return }

    const categoryValue =
      form.categorySelect === 'Outros'
        ? form.categoryOther.trim() || undefined
        : form.categorySelect || undefined

    if (form.isRecurring) {
      const dueDay = parseInt(form.dueDay, 10)
      if (isNaN(dueDay) || dueDay < 1 || dueDay > 28) {
        setServerError('Dia de vencimento deve ser entre 1 e 28.')
        return
      }
      const payload = {
        isRecurring: true as const,
        name: form.name.trim(),
        amount,
        dueDay,
        ...(categoryValue !== undefined && { category: categoryValue }),
        endsAt: form.endsAt ? new Date(form.endsAt + 'T12:00:00').toISOString() : null,
      }
      try {
        if (isEdit && id) {
          await updateMutation.mutateAsync({ id, payload })
        } else {
          await createMutation.mutateAsync(payload)
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        void navigate({ to: '/expenses' as any })
      } catch { setServerError('Erro ao salvar. Verifique os dados.') }
    } else {
      if (!form.dueDate) { setServerError('Data de vencimento obrigatória.'); return }
      const payload = {
        isRecurring: false as const,
        name: form.name.trim(),
        amount,
        dueDate: new Date(form.dueDate + 'T12:00:00').toISOString(),
        ...(categoryValue !== undefined && { category: categoryValue }),
      }
      try {
        if (isEdit && id) {
          await updateMutation.mutateAsync({ id, payload })
        } else {
          await createMutation.mutateAsync(payload)
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        void navigate({ to: '/expenses' as any })
      } catch { setServerError('Erro ao salvar. Verifique os dados.') }
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: 'var(--space-1) var(--space-2)',
    border: '1px solid var(--color-neutral-300)', borderRadius: 4,
    fontSize: '1rem', boxSizing: 'border-box',
  }
  const labelStyle: React.CSSProperties = { display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.875rem' }
  const fieldStyle: React.CSSProperties = { marginBottom: 'var(--space-3)' }

  return (
    <div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>
        {isEdit ? 'Editar Despesa' : 'Nova Despesa'}
      </h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        {/* Type toggle */}
        <div style={fieldStyle}>
          <label style={labelStyle}>Tipo</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {[{ label: 'Recorrente', value: true }, { label: 'Avulsa', value: false }].map(({ label, value }) => (
              <button
                key={label}
                type="button"
                onClick={() => set('isRecurring', value)}
                style={{
                  padding: '6px 16px', borderRadius: 4, cursor: 'pointer', fontWeight: 600,
                  fontSize: '0.875rem', border: '1px solid',
                  background: form.isRecurring === value ? 'var(--color-primary)' : 'transparent',
                  color: form.isRecurring === value ? 'var(--color-surface)' : 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={fieldStyle}>
          <label htmlFor="exp-name" style={labelStyle}>Nome *</label>
          <input id="exp-name" style={inputStyle} value={form.name} onChange={(e) => set('name', e.target.value)} required />
        </div>

        <div style={fieldStyle}>
          <label htmlFor="exp-amount" style={labelStyle}>Valor (R$) *</label>
          <input
            id="exp-amount" inputMode="numeric" style={inputStyle}
            value={form.amountBrl} onChange={(e) => set('amountBrl', maskCurrency(e.target.value))}
            required placeholder="0,00"
          />
        </div>

        {form.isRecurring ? (
          <div style={fieldStyle}>
            <label htmlFor="exp-dueDay" style={labelStyle}>Dia de Vencimento (1–28) *</label>
            <input
              id="exp-dueDay" style={inputStyle} type="number" min="1" max="28"
              value={form.dueDay} onChange={(e) => set('dueDay', e.target.value)} required
            />
          </div>
        ) : (
          <div style={fieldStyle}>
            <label htmlFor="exp-dueDate" style={labelStyle}>Data de Vencimento *</label>
            <input
              id="exp-dueDate" style={inputStyle} type="date"
              value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} required
            />
          </div>
        )}

        <div style={fieldStyle}>
          <label htmlFor="exp-category" style={labelStyle}>Categoria</label>
          <select id="exp-category" style={inputStyle} value={form.categorySelect} onChange={(e) => set('categorySelect', e.target.value)}>
            <option value="">Sem categoria</option>
            {EXPENSE_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            <option value="Outros">Outros (digitar)</option>
          </select>
          {form.categorySelect === 'Outros' && (
            <input
              style={{ ...inputStyle, marginTop: 6 }}
              placeholder="Digite a categoria..."
              value={form.categoryOther}
              onChange={(e) => set('categoryOther', e.target.value)}
            />
          )}
        </div>

        {form.isRecurring && (
          <div style={fieldStyle}>
            <label htmlFor="exp-endsAt" style={labelStyle}>Válida até (opcional)</label>
            <input id="exp-endsAt" style={inputStyle} type="date" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
            <p style={{ fontSize: '0.78rem', color: 'var(--color-neutral-500)', marginTop: 4 }}>
              Deixe em branco para despesa recorrente sem data limite.
            </p>
          </div>
        )}

        {serverError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>{serverError}</p>}

        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="submit" disabled={isPending}
            style={{
              background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none',
              padding: 'var(--space-1) var(--space-3)', borderRadius: 4,
              cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
          </button>
          <button
            type="button"
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onClick={() => void navigate({ to: '/expenses' as any })}
            style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: 'var(--space-1) var(--space-3)', borderRadius: 4, cursor: 'pointer' }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add client/src/features/expenses/ExpenseFormPage.tsx
git commit -m "feat(expenses): add ExpenseFormPage with isRecurring toggle and conditional fields"
```

---

## Task 8: Frontend — ExpensesListPage

**Files:**
- Create: `client/src/features/expenses/ExpensesListPage.tsx`

- [ ] **Step 1: Create ExpensesListPage.tsx**

```tsx
import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useExpenses, useDeleteExpense } from './hooks'
import { formatCurrency } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/ConfirmModal'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'

const ICON_EXPENSES = 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'

type SortKey = 'name' | 'dueDay'
type SortDir = 'asc' | 'desc'

const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

function SortableHeader({
  label, sortKey, currentSort, onSort,
}: {
  label: string
  sortKey: SortKey
  currentSort: { key: SortKey; dir: SortDir }
  onSort: (key: SortKey) => void
}) {
  const isActive = currentSort.key === sortKey
  return (
    <th
      onClick={() => onSort(sortKey)}
      style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
    >
      {label}{isActive ? (currentSort.dir === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  )
}

function TypeBadge({ isRecurring }: { isRecurring: boolean }) {
  return (
    <span style={{
      background: isRecurring ? 'var(--color-neutral-200)' : 'var(--color-warning-bg)',
      color: isRecurring ? 'var(--color-neutral-600)' : 'var(--color-warning)',
      padding: '1px 6px', borderRadius: 10, fontSize: '0.72rem', fontWeight: 600,
      marginLeft: 6, whiteSpace: 'nowrap',
    }}>
      {isRecurring ? 'Recorrente' : 'Avulsa'}
    </span>
  )
}

function EndsAtBadge({ endsAt }: { endsAt: string | null }) {
  if (!endsAt) return <span style={{ color: 'var(--color-neutral-400)' }}>—</span>
  const date = new Date(endsAt.includes('T') ? endsAt : endsAt + 'T12:00:00')
  const now = new Date()
  const daysLeft = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  const label = date.toLocaleDateString('pt-BR')
  const isUrgent = daysLeft <= 30
  return (
    <span style={{
      background: isUrgent ? 'var(--color-warning-bg)' : 'var(--color-neutral-100)',
      color: isUrgent ? 'var(--color-warning)' : 'var(--color-neutral-500)',
      padding: '2px 8px', borderRadius: 10, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      até {label}
    </span>
  )
}

function formatDueDate(dueDate: string): string {
  const d = new Date(dueDate.includes('T') ? dueDate : dueDate + 'T12:00:00')
  return d.toLocaleDateString('pt-BR')
}

export function ExpensesListPage() {
  usePageTitle('Despesas')
  const { data: expenses, isLoading, error } = useExpenses()
  const deleteMutation = useDeleteExpense()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'dueDay', dir: 'asc' })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [monthFilter, setMonthFilter] = useState<{ month: number; year: number } | null>(null)
  const PAGE_SIZE = 10

  const now = new Date()
  const [filterMonth, setFilterMonth] = useState(String(now.getMonth() + 1))
  const [filterYear, setFilterYear] = useState(String(now.getFullYear()))

  function handleSort(key: SortKey) {
    setSort((prev) => prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
    setPage(1)
  }

  function handleSearch(value: string) { setSearch(value); setPage(1) }

  function applyMonthFilter() {
    const m = parseInt(filterMonth, 10)
    const y = parseInt(filterYear, 10)
    if (!isNaN(m) && !isNaN(y)) { setMonthFilter({ month: m, year: y }); setPage(1) }
  }

  function clearMonthFilter() { setMonthFilter(null); setPage(1) }

  const filteredExpenses = useMemo(() => {
    if (!expenses) return []
    let result = expenses
    if (search.trim()) {
      result = result.filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
    }
    if (monthFilter) {
      const { month, year } = monthFilter
      const start = new Date(year, month - 1, 1)
      const end = new Date(year, month, 1)
      result = result.filter((e) => {
        if (!e.isRecurring) {
          if (!e.dueDate) return false
          const d = new Date(e.dueDate.includes('T') ? e.dueDate : e.dueDate + 'T12:00:00')
          return d >= start && d < end
        }
        if (!e.isActive) return false
        if (e.endsAt) {
          const ends = new Date(e.endsAt.includes('T') ? e.endsAt : e.endsAt + 'T12:00:00')
          if (ends < start) return false
        }
        return true
      })
    }
    return [...result].sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'dueDay') {
        const aVal = a.isRecurring ? (a.dueDay ?? 999) : (a.dueDate ? new Date(a.dueDate).getDate() : 999)
        const bVal = b.isRecurring ? (b.dueDay ?? 999) : (b.dueDate ? new Date(b.dueDate).getDate() : 999)
        return (aVal - bVal) * mul
      }
      return a.name.localeCompare(b.name, 'pt-BR') * mul
    })
  }, [expenses, sort, search, monthFilter])

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE))
  const displayExpenses = filteredExpenses.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Desativar despesa', message: `Desativar "${name}"?`, confirmLabel: 'Desativar', danger: true })
    if (!ok) return
    setDeletingId(id)
    try {
      await deleteMutation.mutateAsync(id)
      toast.success('Despesa desativada.')
    } catch {
      toast.error('Erro ao desativar despesa.')
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar despesas.</p>

  const yearOptions = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i)

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Despesas</h1>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Link to={'/expenses/new' as any}>
          <button style={btnPrimary}>+ Nova Despesa</button>
        </Link>
      </div>
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        {expenses?.length === 0 ? (
          <EmptyState iconPath={ICON_EXPENSES} title="Nenhuma despesa cadastrada" description="Registre despesas recorrentes ou avulsas para incluir no balanço."
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            action={<Link to={'/expenses/new' as any}><button style={btnPrimary}>+ Nova Despesa</button></Link>} />
        ) : (
          <>
            <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-neutral-200)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text" placeholder="Buscar por nome..." value={search}
                onChange={(e) => handleSearch(e.target.value)}
                style={{ width: 220, padding: '6px 10px', border: '1px solid var(--color-neutral-300)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginLeft: 8 }}>
                <select value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} style={selectStyle}>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <select value={filterYear} onChange={(e) => setFilterYear(e.target.value)} style={selectStyle}>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <button onClick={applyMonthFilter} style={{ ...btnPrimary, padding: '5px 10px', fontSize: '0.8rem' }}>Filtrar</button>
                {monthFilter && (
                  <button onClick={clearMonthFilter} style={{ padding: '5px 10px', fontSize: '0.8rem', background: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)', border: 'none', borderRadius: 4, cursor: 'pointer' }}>
                    Limpar
                  </button>
                )}
              </div>
              {monthFilter && (
                <span style={{ fontSize: '0.8rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                  {MONTHS[monthFilter.month - 1]}/{monthFilter.year}
                </span>
              )}
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                  <SortableHeader label="Nome" sortKey="name" currentSort={sort} onSort={handleSort} />
                  <th style={thStyle}>Valor</th>
                  <th style={thStyle}>Categoria</th>
                  <SortableHeader label="Vencimento" sortKey="dueDay" currentSort={sort} onSort={handleSort} />
                  <th style={thStyle}>Válida até</th>
                  <th style={thStyle}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {displayExpenses.map((e, i) => (
                  <tr key={e.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td style={{ padding: '8px 12px' }}>
                      {e.name}
                      <TypeBadge isRecurring={e.isRecurring} />
                    </td>
                    <td style={{ padding: '8px 12px' }}>{formatCurrency(e.amount)}</td>
                    <td style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{e.category ?? '—'}</td>
                    <td style={{ padding: '8px 12px' }}>
                      {e.isRecurring ? `Dia ${e.dueDay ?? '—'}` : e.dueDate ? formatDueDate(e.dueDate) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      {e.isRecurring ? <EndsAtBadge endsAt={e.endsAt} /> : <span style={{ color: 'var(--color-neutral-400)' }}>—</span>}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        <Link to={'/expenses/$id/edit' as any} params={{ id: e.id } as any}>
                          <button style={btnEdit}>Editar</button>
                        </Link>
                        <button
                          style={{ ...btnDelete, opacity: deletingId === e.id ? 0.6 : 1 }}
                          disabled={deletingId === e.id}
                          onClick={() => void handleDelete(e.id, e.name)}
                        >
                          Desativar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {displayExpenses.length === 0 && (search || monthFilter) && (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--color-neutral-500)' }}>
                      Nenhuma despesa encontrada{search ? ` para "${search}"` : ''}{monthFilter ? ` em ${MONTHS[monthFilter.month - 1]}/${monthFilter.year}` : ''}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderTop: '1px solid var(--color-neutral-200)', fontSize: '0.85rem', color: 'var(--color-neutral-600)' }}>
                <span>{filteredExpenses.length} resultado{filteredExpenses.length !== 1 ? 's' : ''}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} style={btnPage}>‹</button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button key={p} onClick={() => setPage(p)} style={{ ...btnPage, fontWeight: p === page ? 700 : 400, background: p === page ? 'var(--color-primary-bg)' : 'transparent', color: p === page ? 'var(--color-primary)' : 'var(--color-neutral-600)' }}>
                      {p}
                    </button>
                  ))}
                  <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={btnPage}>›</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger)', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnPage: React.CSSProperties = { background: 'transparent', border: '1px solid var(--color-neutral-300)', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--color-neutral-600)', minWidth: 28 }
const thStyle: React.CSSProperties = { padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }
const selectStyle: React.CSSProperties = { padding: '5px 8px', border: '1px solid var(--color-neutral-300)', borderRadius: 4, fontSize: '0.85rem', background: 'var(--color-surface)' }
```

- [ ] **Step 2: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Delete old frontend fixed-expenses folder**

```bash
git rm -r client/src/features/fixed-expenses/
```

- [ ] **Step 4: Commit**

```bash
git add client/src/features/expenses/ExpensesListPage.tsx
git commit -m "feat(expenses): add ExpensesListPage with type badges, month filter, updated vencimento column"
```

---

## Task 9: Frontend — finance types + FinanceDashboardPage

**Files:**
- Modify: `client/src/features/finance/types.ts`
- Modify: `client/src/features/finance/FinanceDashboardPage.tsx`

- [ ] **Step 1: Update finance/types.ts — ExpenseLogSummaryItem**

Replace the `ExpenseLogSummaryItem` interface:

```typescript
export interface ExpenseLogSummaryItem {
  id: string;
  expenseName: string;
  category: string | null;
  dueDay: number | null;
  dueDate: string | null;
  isRecurring: boolean;
  amount: number;
  status: 'PENDING' | 'PAID';
}
```

- [ ] **Step 2: Update FinanceDashboardPage.tsx — expense name column**

Find the line (around line 382):
```tsx
<td style={{ padding: '8px 12px' }}>{log.fixedExpenseName}</td>
```
Replace with:
```tsx
<td style={{ padding: '8px 12px' }}>{log.expenseName}</td>
```

- [ ] **Step 3: Update FinanceDashboardPage.tsx — due column**

Find the line:
```tsx
<td style={{ padding: '8px 12px' }}>Dia {log.dueDay}</td>
```
Replace with:
```tsx
<td style={{ padding: '8px 12px' }}>
  {log.isRecurring
    ? `Dia ${log.dueDay ?? '—'}`
    : log.dueDate
      ? new Date(log.dueDate + 'T12:00:00').toLocaleDateString('pt-BR')
      : '—'}
</td>
```

- [ ] **Step 4: Full TypeScript check**

```bash
cd client && npx tsc --noEmit
cd server && npx tsc --noEmit
```

Expected: zero errors in both.

- [ ] **Step 5: Commit**

```bash
git add client/src/features/finance/types.ts client/src/features/finance/FinanceDashboardPage.tsx
git commit -m "feat(finance): update dashboard to use expenseName and display one-time expense dates"
```

---

## Task 10: Apply migration + final validation

**Files:**
- None (operational task)

- [ ] **Step 1: Apply the migration to the database**

When the database is running (Railway or local):
```bash
cd server && npx prisma migrate deploy
```

Expected output:
```
1 migration found in prisma/migrations
Applying migration `20260521000002_expenses_redesign`
The following migration have been applied:
20260521000002_expenses_redesign
```

- [ ] **Step 2: Generate Prisma client against live DB**

```bash
cd server && npx prisma generate
```

- [ ] **Step 3: Run full test suite**

```bash
cd server && npm test
```

Expected: all tests pass (fixed-expenses tests deleted, expenses tests pass).

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: apply expenses redesign migration, verify build"
```
