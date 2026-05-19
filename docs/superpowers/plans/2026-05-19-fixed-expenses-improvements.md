# Fixed Expenses Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix deleted-expense ghost bug in monthly finance, add clickable sort + search bar to the list, predefined categories with free-text escape hatch, and optional end-date with auto-deactivation.

**Architecture:** One-line bug fix in `finance.service.ts` (no migration), then a Prisma migration to add `endsAt`, followed by backend type/service updates, and finally frontend changes (new `categories.ts` constant, updated form with select + date field, updated list with sort/search/endsAt column). Changes are layered: backend → frontend, so TypeScript stays valid at each commit.

**Tech Stack:** Node/Express, Prisma (PostgreSQL), Zod, React 18, TanStack Query, TypeScript, Vite

---

## File Map

| File | Action |
|------|--------|
| `server/src/features/finance/finance.service.ts` | Bug fix (add `isActive: true` to expenseLogs query in `getFinanceSummary` and `getDRE`) + add `endsAt` auto-deactivation loop |
| `server/src/prisma/schema.prisma` | Add `endsAt DateTime?` to `FixedExpense` model |
| `server/src/features/fixed-expenses/fixed-expenses.types.ts` | Add `endsAt` to create/update Zod schemas |
| `server/src/features/fixed-expenses/fixed-expenses.service.ts` | Pass `endsAt` in create/update |
| `client/src/features/fixed-expenses/categories.ts` | Create — exported category list + helper |
| `client/src/features/fixed-expenses/types.ts` | Add `endsAt: string \| null` to `FixedExpense`, `CreateFixedExpensePayload` |
| `client/src/features/fixed-expenses/FixedExpenseFormPage.tsx` | Replace category input with select + "Outros" text input; add `endsAt` date field |
| `client/src/features/fixed-expenses/FixedExpensesListPage.tsx` | Add sort state, search bar, "Válida até" column, clickable headers |

---

## Task 1: Bug Fix — Deleted Expenses in Finance

**Files:**
- Modify: `server/src/features/finance/finance.service.ts:69` (getFinanceSummary expenseLogs query)
- Modify: `server/src/features/finance/finance.service.ts:283` (getDRE expenseLogs query)

- [ ] **Step 1: Apply the fix in getFinanceSummary**

Open `server/src/features/finance/finance.service.ts`. Find the `expenseLogs` query in `getFinanceSummary` (around line 68). Change:

```typescript
// Before
const expenseLogs = await prisma.fixedExpenseLog.findMany({
  where: { month, year, fixedExpense: { organizationId } },
  include: { fixedExpense: { select: { name: true, category: true, dueDay: true, amount: true } } },
  orderBy: { fixedExpense: { dueDay: 'asc' } },
});

// After
const expenseLogs = await prisma.fixedExpenseLog.findMany({
  where: { month, year, fixedExpense: { organizationId, isActive: true } },
  include: { fixedExpense: { select: { name: true, category: true, dueDay: true, amount: true } } },
  orderBy: { fixedExpense: { dueDay: 'asc' } },
});
```

- [ ] **Step 2: Apply the same fix in getDRE**

In the same file, find the `expenseLogs` query inside `getDRE` (around line 283). Change:

```typescript
// Before
prisma.fixedExpenseLog.findMany({
  where: { month, year, status: 'PENDING', fixedExpense: { organizationId } },
  include: { fixedExpense: { select: { amount: true, category: true } } },
}),

// After
prisma.fixedExpenseLog.findMany({
  where: { month, year, status: 'PENDING', fixedExpense: { organizationId, isActive: true } },
  include: { fixedExpense: { select: { amount: true, category: true } } },
}),
```

- [ ] **Step 3: Verify TypeScript compiles**

Run from `server/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add server/src/features/finance/finance.service.ts
git commit -m "fix(finance): exclude inactive expenses from monthly expense logs"
```

---

## Task 2: Schema Migration — Add endsAt to FixedExpense

**Files:**
- Modify: `server/src/prisma/schema.prisma`

- [ ] **Step 1: Add endsAt field to the FixedExpense model**

Open `server/src/prisma/schema.prisma`. Find the `FixedExpense` model:

```prisma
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

Change it to:

```prisma
model FixedExpense {
  id             String            @id @default(cuid())
  name           String
  amount         Int
  dueDay         Int
  category       String?
  isActive       Boolean           @default(true)
  endsAt         DateTime?
  organizationId String
  organization   Organization      @relation(fields: [organizationId], references: [id])
  logs           FixedExpenseLog[]
}
```

- [ ] **Step 2: Run the migration**

Run from `server/`:
```
npx prisma migrate dev --name add-fixed-expense-ends-at
```
Expected output: "Your database is now in sync with your schema." A migration file is created in `server/src/prisma/migrations/`.

- [ ] **Step 3: Verify Prisma client was regenerated**

The migrate command regenerates the client automatically. Verify with:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/prisma/migrations/
git commit -m "feat(fixed-expenses): add endsAt field to FixedExpense model"
```

---

## Task 3: Backend — endsAt in Types, Service, and Finance Auto-Deactivation

**Files:**
- Modify: `server/src/features/fixed-expenses/fixed-expenses.types.ts`
- Modify: `server/src/features/fixed-expenses/fixed-expenses.service.ts`
- Modify: `server/src/features/finance/finance.service.ts`

- [ ] **Step 1: Add endsAt to Zod schemas**

Replace the entire content of `server/src/features/fixed-expenses/fixed-expenses.types.ts`:

```typescript
import { z } from 'zod';

export const createFixedExpenseSchema = z.object({
  name: z.string().min(1, 'name is required'),
  amount: z.number().int().min(1, 'amount must be at least 1'),
  dueDay: z.number().int().min(1).max(28, 'dueDay must be between 1 and 28'),
  category: z.string().optional(),
  endsAt: z.string().datetime().optional().nullable(),
});

export const updateFixedExpenseSchema = z.object({
  name: z.string().min(1).optional(),
  amount: z.number().int().min(1).optional(),
  dueDay: z.number().int().min(1).max(28).optional(),
  category: z.string().optional(),
  endsAt: z.string().datetime().optional().nullable(),
});

export type CreateFixedExpenseInput = z.infer<typeof createFixedExpenseSchema>;
export type UpdateFixedExpenseInput = z.infer<typeof updateFixedExpenseSchema>;
```

- [ ] **Step 2: Pass endsAt in create and update service functions**

In `server/src/features/fixed-expenses/fixed-expenses.service.ts`, update `createFixedExpense`:

```typescript
export function createFixedExpense(data: CreateFixedExpenseInput & { organizationId: string }) {
  return prisma.fixedExpense.create({
    data: {
      name: data.name,
      amount: data.amount,
      dueDay: data.dueDay,
      category: data.category ?? null,
      endsAt: data.endsAt ? new Date(data.endsAt) : null,
      organizationId: data.organizationId,
    },
  });
}
```

Update `updateFixedExpense` (the spread-based update block):

```typescript
export async function updateFixedExpense(id: string, organizationId: string, data: UpdateFixedExpenseInput) {
  try {
    return await prisma.fixedExpense.update({
      where: { id, isActive: true, organizationId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.dueDay !== undefined && { dueDay: data.dueDay }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.endsAt !== undefined && { endsAt: data.endsAt ? new Date(data.endsAt) : null }),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return null;
    throw err;
  }
}
```

- [ ] **Step 3: Add auto-deactivation loop in getFinanceSummary**

In `server/src/features/finance/finance.service.ts`, replace the simple upsert loop in `getFinanceSummary` (around lines 39–46):

```typescript
// Before
const activeExpenses = await prisma.fixedExpense.findMany({ where: { isActive: true, organizationId } });
for (const expense of activeExpenses) {
  await prisma.fixedExpenseLog.upsert({
    where: { fixedExpenseId_month_year: { fixedExpenseId: expense.id, month, year } },
    create: { fixedExpenseId: expense.id, month, year, status: 'PENDING' },
    update: {},
  });
}
```

```typescript
// After
const activeExpenses = await prisma.fixedExpense.findMany({ where: { isActive: true, organizationId } });
for (const expense of activeExpenses) {
  if (expense.endsAt && expense.endsAt < monthStart) {
    await prisma.fixedExpense.update({ where: { id: expense.id }, data: { isActive: false } });
    continue;
  }
  await prisma.fixedExpenseLog.upsert({
    where: { fixedExpenseId_month_year: { fixedExpenseId: expense.id, month, year } },
    create: { fixedExpenseId: expense.id, month, year, status: 'PENDING' },
    update: {},
  });
}
```

- [ ] **Step 4: Add auto-deactivation loop in getDRE**

In the same file, replace the simple upsert loop in `getDRE` (around lines 269–275):

```typescript
// Before
const activeExpenses = await prisma.fixedExpense.findMany({ where: { isActive: true, organizationId } });
for (const expense of activeExpenses) {
  await prisma.fixedExpenseLog.upsert({
    where: { fixedExpenseId_month_year: { fixedExpenseId: expense.id, month, year } },
    create: { fixedExpenseId: expense.id, month, year, status: 'PENDING' },
    update: {},
  });
}
```

```typescript
// After
const activeExpenses = await prisma.fixedExpense.findMany({ where: { isActive: true, organizationId } });
for (const expense of activeExpenses) {
  if (expense.endsAt && expense.endsAt < monthStart) {
    await prisma.fixedExpense.update({ where: { id: expense.id }, data: { isActive: false } });
    continue;
  }
  await prisma.fixedExpenseLog.upsert({
    where: { fixedExpenseId_month_year: { fixedExpenseId: expense.id, month, year } },
    create: { fixedExpenseId: expense.id, month, year, status: 'PENDING' },
    update: {},
  });
}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run from `server/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add server/src/features/fixed-expenses/fixed-expenses.types.ts \
        server/src/features/fixed-expenses/fixed-expenses.service.ts \
        server/src/features/finance/finance.service.ts
git commit -m "feat(fixed-expenses): add endsAt support with auto-deactivation on finance summary"
```

---

## Task 4: Frontend — Categories Constant

**Files:**
- Create: `client/src/features/fixed-expenses/categories.ts`

- [ ] **Step 1: Create the categories module**

Create `client/src/features/fixed-expenses/categories.ts` with this exact content:

```typescript
export const FIXED_EXPENSE_CATEGORIES = [
  'Imposto',
  'Financiamento',
  'Contabilidade',
  'Utilidades',
  'Mensalidade',
  'Aluguel',
  'Pessoal',
  'Seguro',
] as const

export type FixedExpenseCategory = typeof FIXED_EXPENSE_CATEGORIES[number] | 'Outros'

export function isOtherCategory(cat: string | null | undefined): boolean {
  if (!cat) return false
  return !(FIXED_EXPENSE_CATEGORIES as readonly string[]).includes(cat)
}
```

- [ ] **Step 2: Write a unit test for isOtherCategory**

Create `client/src/features/fixed-expenses/categories.test.ts`:

```typescript
import { isOtherCategory, FIXED_EXPENSE_CATEGORIES } from './categories'

describe('isOtherCategory', () => {
  it('returns false for null', () => {
    expect(isOtherCategory(null)).toBe(false)
  })
  it('returns false for empty string', () => {
    expect(isOtherCategory('')).toBe(false)
  })
  it('returns false for a known category', () => {
    expect(isOtherCategory('Imposto')).toBe(false)
    expect(isOtherCategory('Aluguel')).toBe(false)
    FIXED_EXPENSE_CATEGORIES.forEach(cat => {
      expect(isOtherCategory(cat)).toBe(false)
    })
  })
  it('returns true for a free-text category not in the list', () => {
    expect(isOtherCategory('Boleto de Compra')).toBe(true)
    expect(isOtherCategory('Internet')).toBe(true)
  })
})
```

- [ ] **Step 3: Run the test**

Run from `client/`:
```
npx vitest run src/features/fixed-expenses/categories.test.ts
```
Expected: all 4 tests pass.

- [ ] **Step 4: Verify TypeScript**

Run from `client/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/features/fixed-expenses/categories.ts \
        client/src/features/fixed-expenses/categories.test.ts
git commit -m "feat(fixed-expenses): add predefined categories constant and helper"
```

---

## Task 5: Frontend — Update Types and API Payload

**Files:**
- Modify: `client/src/features/fixed-expenses/types.ts`

- [ ] **Step 1: Add endsAt to FixedExpense and payload types**

Replace the entire content of `client/src/features/fixed-expenses/types.ts`:

```typescript
export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  category: string | null;
  isActive: boolean;
  endsAt: string | null;
}

export interface CreateFixedExpensePayload {
  name: string;
  amount: number;
  dueDay: number;
  category?: string;
  endsAt?: string | null;
}

export type UpdateFixedExpensePayload = Partial<CreateFixedExpensePayload>;
```

- [ ] **Step 2: Verify TypeScript**

Run from `client/`:
```
npx tsc --noEmit
```
Expected: no errors (the form and list pages will be updated in later tasks, so TypeScript won't complain yet — the new field is additive).

- [ ] **Step 3: Commit**

```bash
git add client/src/features/fixed-expenses/types.ts
git commit -m "feat(fixed-expenses): add endsAt to frontend FixedExpense types"
```

---

## Task 6: Frontend — Update Form (Categories Select + endsAt Field)

**Files:**
- Modify: `client/src/features/fixed-expenses/FixedExpenseFormPage.tsx`

- [ ] **Step 1: Rewrite FixedExpenseFormPage.tsx**

Replace the entire file content:

```typescript
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useFixedExpense, useCreateFixedExpense, useUpdateFixedExpense } from './hooks';
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput';
import { FIXED_EXPENSE_CATEGORIES, isOtherCategory } from './categories';

type FormState = {
  name: string;
  amountBrl: string;
  dueDay: string;
  categorySelect: string;
  categoryOther: string;
  endsAt: string;
};

const empty: FormState = {
  name: '',
  amountBrl: '',
  dueDay: '1',
  categorySelect: '',
  categoryOther: '',
  endsAt: '',
};

export function FixedExpenseFormPage() {
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { id?: string };
  const id = params.id;
  const isEdit = Boolean(id);

  const { data: existing } = useFixedExpense(id ?? '', { enabled: isEdit });
  const createMutation = useCreateFixedExpense();
  const updateMutation = useUpdateFixedExpense();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const [form, setForm] = useState<FormState>(empty);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) {
      const cat = existing.category ?? '';
      const other = isOtherCategory(cat);
      setForm({
        name: existing.name,
        amountBrl: centsToMasked(existing.amount),
        dueDay: String(existing.dueDay),
        categorySelect: cat === '' ? '' : other ? 'Outros' : cat,
        categoryOther: other ? cat : '',
        endsAt: existing.endsAt ? existing.endsAt.slice(0, 10) : '',
      });
    } else if (!isEdit) {
      setForm(empty);
      setServerError(null);
    }
  }, [existing, isEdit, id]);

  function set(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const amount = parseCurrencyInput(form.amountBrl);
    const dueDay = parseInt(form.dueDay, 10);
    if (isNaN(amount) || amount <= 0) {
      setServerError('Valor inválido.');
      return;
    }
    if (isNaN(dueDay) || dueDay < 1 || dueDay > 28) {
      setServerError('Dia de vencimento deve ser entre 1 e 28.');
      return;
    }
    const categoryValue =
      form.categorySelect === 'Outros'
        ? form.categoryOther.trim() || undefined
        : form.categorySelect || undefined;
    const payload = {
      name: form.name.trim(),
      amount,
      dueDay,
      ...(categoryValue !== undefined && { category: categoryValue }),
      endsAt: form.endsAt ? new Date(form.endsAt + 'T12:00:00').toISOString() : null,
    };
    try {
      if (isEdit && id) {
        await updateMutation.mutateAsync({ id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void navigate({ to: '/fixed-expenses' as any });
    } catch {
      setServerError('Erro ao salvar. Verifique os dados.');
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: 'var(--space-1) var(--space-2)',
    border: '1px solid var(--color-neutral-300)',
    borderRadius: 4,
    fontSize: '1rem',
    boxSizing: 'border-box',
  };
  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: 4,
    fontWeight: 600,
    fontSize: '0.875rem',
  };
  const fieldStyle: React.CSSProperties = { marginBottom: 'var(--space-3)' };

  return (
    <div style={{ maxWidth: 480 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>
        {isEdit ? 'Editar Despesa Fixa' : 'Nova Despesa Fixa'}
      </h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div style={fieldStyle}>
          <label htmlFor="fe-name" style={labelStyle}>Nome *</label>
          <input
            id="fe-name"
            style={inputStyle}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            required
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-amount" style={labelStyle}>Valor (R$) *</label>
          <input
            id="fe-amount"
            inputMode="numeric"
            style={inputStyle}
            value={form.amountBrl}
            onChange={(e) => set('amountBrl', maskCurrency(e.target.value))}
            required
            placeholder="0,00"
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-dueDay" style={labelStyle}>Dia de Vencimento (1–28) *</label>
          <input
            id="fe-dueDay"
            style={inputStyle}
            type="number"
            min="1"
            max="28"
            value={form.dueDay}
            onChange={(e) => set('dueDay', e.target.value)}
            required
          />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="fe-category" style={labelStyle}>Categoria</label>
          <select
            id="fe-category"
            style={inputStyle}
            value={form.categorySelect}
            onChange={(e) => set('categorySelect', e.target.value)}
          >
            <option value="">Sem categoria</option>
            {FIXED_EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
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
        <div style={fieldStyle}>
          <label htmlFor="fe-endsAt" style={labelStyle}>Válida até (opcional)</label>
          <input
            id="fe-endsAt"
            style={inputStyle}
            type="date"
            value={form.endsAt}
            onChange={(e) => set('endsAt', e.target.value)}
          />
          <p style={{ fontSize: '0.78rem', color: 'var(--color-neutral-500)', marginTop: 4 }}>
            Deixe em branco para despesa recorrente sem data limite.
          </p>
        </div>
        {serverError && (
          <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>
            {serverError}
          </p>
        )}
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{
              background: 'var(--color-primary)',
              color: 'var(--color-surface)',
              border: 'none',
              padding: 'var(--space-1) var(--space-3)',
              borderRadius: 4,
              cursor: isPending ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar'}
          </button>
          <button
            type="button"
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onClick={() => void navigate({ to: '/fixed-expenses' as any })}
            style={{
              background: 'var(--color-neutral-200)',
              color: 'var(--color-neutral-900)',
              border: 'none',
              padding: 'var(--space-1) var(--space-3)',
              borderRadius: 4,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

Run from `client/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add client/src/features/fixed-expenses/FixedExpenseFormPage.tsx
git commit -m "feat(fixed-expenses): replace category input with predefined select and add endsAt date field"
```

---

## Task 7: Frontend — Update List (Sort, Search, endsAt Column)

**Files:**
- Modify: `client/src/features/fixed-expenses/FixedExpensesListPage.tsx`

- [ ] **Step 1: Rewrite FixedExpensesListPage.tsx**

Replace the entire file content:

```typescript
import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useFixedExpenses, useDeleteFixedExpense } from './hooks'
import { formatCurrency } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/ConfirmModal'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'

const ICON_EXPENSES = 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'

type SortKey = 'name' | 'dueDay'
type SortDir = 'asc' | 'desc'

function SortableHeader({
  label,
  sortKey,
  currentSort,
  onSort,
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

function EndsAtBadge({ endsAt }: { endsAt: string | null }) {
  if (!endsAt) return <span style={{ color: 'var(--color-neutral-400)' }}>—</span>
  const date = new Date(endsAt + 'T12:00:00')
  const now = new Date()
  const daysLeft = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  const label = date.toLocaleDateString('pt-BR')
  const isUrgent = daysLeft <= 30
  return (
    <span style={{
      background: isUrgent ? 'var(--color-warning-bg)' : 'var(--color-neutral-100)',
      color: isUrgent ? 'var(--color-warning)' : 'var(--color-neutral-500)',
      padding: '2px 8px',
      borderRadius: 10,
      fontSize: '0.78rem',
      fontWeight: 600,
      whiteSpace: 'nowrap',
    }}>
      até {label}
    </span>
  )
}

export function FixedExpensesListPage() {
  usePageTitle('Despesas Fixas')
  const { data: expenses, isLoading, error } = useFixedExpenses()
  const deleteMutation = useDeleteFixedExpense()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'dueDay', dir: 'asc' })
  const [search, setSearch] = useState('')

  function handleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )
  }

  const displayExpenses = useMemo(() => {
    if (!expenses) return []
    const filtered = search.trim()
      ? expenses.filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
      : expenses
    return [...filtered].sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'dueDay') return (a.dueDay - b.dueDay) * mul
      return a.name.localeCompare(b.name, 'pt-BR') * mul
    })
  }, [expenses, sort, search])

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
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar despesas fixas.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Despesas Fixas</h1>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Link to={'/fixed-expenses/new' as any}>
          <button style={btnPrimary}>+ Nova Despesa</button>
        </Link>
      </div>
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        {expenses?.length === 0 ? (
          <EmptyState iconPath={ICON_EXPENSES} title="Nenhuma despesa fixa cadastrada" description="Registre despesas recorrentes para incluir no DRE."
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            action={<Link to={'/fixed-expenses/new' as any}><button style={btnPrimary}>+ Nova Despesa</button></Link>} />
        ) : (
          <>
            <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-neutral-200)' }}>
              <input
                type="text"
                placeholder="Buscar por nome..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: 320,
                  padding: '6px 10px',
                  border: '1px solid var(--color-neutral-300)',
                  borderRadius: 4,
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                  <SortableHeader label="Nome" sortKey="name" currentSort={sort} onSort={handleSort} />
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Valor</th>
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Categoria</th>
                  <SortableHeader label="Dia Venc." sortKey="dueDay" currentSort={sort} onSort={handleSort} />
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Válida até</th>
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {displayExpenses.map((e, i) => (
                  <tr key={e.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td style={{ padding: '8px 12px' }}>{e.name}</td>
                    <td style={{ padding: '8px 12px' }}>{formatCurrency(e.amount)}</td>
                    <td style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{e.category ?? '—'}</td>
                    <td style={{ padding: '8px 12px' }}>Dia {e.dueDay}</td>
                    <td style={{ padding: '8px 12px' }}><EndsAtBadge endsAt={e.endsAt} /></td>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        <Link to={'/fixed-expenses/$id/edit' as any} params={{ id: e.id } as any}>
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
                {displayExpenses.length === 0 && search && (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--color-neutral-500)' }}>
                      Nenhuma despesa encontrada para "{search}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}

const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger)', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
```

- [ ] **Step 2: Verify TypeScript**

Run from `client/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 3: Run full build to catch any tsc -b issues**

Run from project root:
```
cd server && npx tsc -b && cd ../client && npx tsc -b
```
Expected: both complete without errors.

- [ ] **Step 4: Commit**

```bash
git add client/src/features/fixed-expenses/FixedExpensesListPage.tsx
git commit -m "feat(fixed-expenses): add clickable sort, search bar, and endsAt column to list"
```

---

## Task 8: Final Verification

- [ ] **Step 1: Run client type check**

Run from `client/`:
```
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 2: Run client tests**

Run from `client/`:
```
npx vitest run
```
Expected: all tests pass (including the new `categories.test.ts`).

- [ ] **Step 3: Start dev server and manually test the list page**

Start backend and frontend. Navigate to `/fixed-expenses`.

Check:
- Table defaults to sorted by "Dia Venc. ↑"
- Clicking "Nome" header sorts ascending; clicking again sorts descending
- Clicking "Dia Venc." header toggles sort
- Search input filters by name (case-insensitive)
- Empty search message shows when search has no results
- "Válida até" column shows "—" for expenses without endsAt

- [ ] **Step 4: Test the form page**

Navigate to `/fixed-expenses/new`:
- Category field is a `<select>` with 9 predefined options + "Sem categoria" + "Outros (digitar)"
- Selecting "Outros" reveals a free-text input below
- "Válida até" is a date picker; leaving it empty saves `null`
- Save and verify the expense appears in the list with correct category and endsAt

Navigate to edit an existing expense with a custom category (one not in the predefined list):
- Category select should show "Outros" pre-selected
- The free-text input should be pre-filled with the existing category value

- [ ] **Step 5: Verify bug fix — deleted expense no longer appears in finance**

In the finance page, verify that the monthly summary no longer shows logs for expenses that have been soft-deleted (isActive = false).

- [ ] **Step 6: Final commit summary tag (optional)**

```bash
git log --oneline -8
```
You should see 7 commits in this feature:
1. fix(finance): exclude inactive expenses from monthly expense logs
2. feat(fixed-expenses): add endsAt field to FixedExpense model
3. feat(fixed-expenses): add endsAt support with auto-deactivation on finance summary
4. feat(fixed-expenses): add predefined categories constant and helper
5. feat(fixed-expenses): add endsAt to frontend FixedExpense types
6. feat(fixed-expenses): replace category input with predefined select and add endsAt date field
7. feat(fixed-expenses): add clickable sort, search bar, and endsAt column to list
