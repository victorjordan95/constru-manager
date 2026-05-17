# UX Improvements & Quote Clauses — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add filter/pagination to all list pages, soft-delete for quotes, make client CPF/CNPJ optional, add a clause system to quotes (predefined checkboxes + free-text + PDF rendering), and add signature lines to the PDF export.

**Architecture:** Client-side filtering and pagination using already-loaded React Query data. Quote clauses stored relationally via a `Clause` library model + `QuoteSelectedClause` join table + a `customClausesText` free-text field on `Quote`. PDF additions are purely client-side in `QuotePDF.ts`.

**Tech Stack:** React 19, TanStack Query, TanStack Router, React Hook Form + Zod, Express 5, Prisma 6 + PostgreSQL, jsPDF 4.2.1

---

## File Map

### New files
- `server/src/prisma/migrations/20260517000002_add_clauses_and_quote_soft_delete/migration.sql`
- `server/src/features/clauses/clauses.types.ts`
- `server/src/features/clauses/clauses.service.ts`
- `server/src/features/clauses/clauses.controller.ts`
- `server/src/features/clauses/clauses.routes.ts`
- `client/src/components/Pagination.tsx`
- `client/src/features/clauses/types.ts`
- `client/src/features/clauses/api.ts`
- `client/src/features/clauses/hooks.ts`
- `client/src/features/clauses/ClausesManagementPage.tsx`

### Modified files
- `server/src/prisma/schema.prisma` — Clause model, QuoteSelectedClause model, Quote.isActive, Quote.customClausesText, Quote.selectedClauses relation, Organization.clauses relation, Client.taxId nullable
- `server/src/features/clients/clients.types.ts` — taxId optional
- `server/src/features/quotes/quotes.types.ts` — selectedClauseIds + customClausesText in createQuoteSchema
- `server/src/features/quotes/quotes.service.ts` — soft delete, clause wiring, quoteDetailInclude, listQuotes filter
- `server/src/features/quotes/quotes.controller.ts` — handleDeleteQuote
- `server/src/features/quotes/quotes.routes.ts` — DELETE /:id route
- `server/src/app.ts` — register /clauses router
- `client/src/features/clients/types.ts` — taxId optional
- `client/src/features/clients/ClientFormPage.tsx` — remove required from taxId
- `client/src/features/clients/ClientsListPage.tsx` — filter + pagination
- `client/src/features/quotes/types.ts` — Quote.selectedClauses, Quote.customClausesText, CreateQuotePayload
- `client/src/features/quotes/api.ts` — deleteQuote
- `client/src/features/quotes/hooks.ts` — useDeleteQuote
- `client/src/features/quotes/QuotesListPage.tsx` — filter + pagination + delete button
- `client/src/features/quotes/QuoteFormPage.tsx` — clause picker section
- `client/src/features/quotes/QuotePDF.ts` — clauses section + signature lines
- `client/src/features/products/ProductsListPage.tsx` — filter + pagination
- `client/src/features/kits/KitsListPage.tsx` — filter + pagination
- `client/src/router/index.tsx` — clauses route
- `client/src/layouts/AppLayout.tsx` — clauses sidebar link

---

### Task 1: DB Schema — clause library, quote soft-delete, client taxId nullable

**Files:**
- Modify: `server/src/prisma/schema.prisma`
- Create: `server/src/prisma/migrations/20260517000002_add_clauses_and_quote_soft_delete/migration.sql`

- [ ] **Step 1: Update schema.prisma**

Make the following changes to `server/src/prisma/schema.prisma`:

**1a. Change `Client.taxId` from required to optional** (line ~92):
```prisma
taxId          String?
```
Keep the `@@unique([taxId, organizationId])` constraint — PostgreSQL allows multiple NULLs in unique indexes.

**1b. Add relations and fields to existing models:**

In `Organization` model, add after `fixedExpenses FixedExpense[]`:
```prisma
  clauses         Clause[]
```

In `Quote` model, add after `updatedAt DateTime @updatedAt`:
```prisma
  isActive           Boolean                @default(true)
  customClausesText  String?
  selectedClauses    QuoteSelectedClause[]
```

**1c. Add new models at the end of the file:**

```prisma
model Clause {
  id             String                @id @default(cuid())
  title          String
  body           String
  order          Int                   @default(0)
  isActive       Boolean               @default(true)
  organizationId String
  organization   Organization          @relation(fields: [organizationId], references: [id])
  quotes         QuoteSelectedClause[]

  @@index([organizationId])
}

model QuoteSelectedClause {
  id       String @id @default(cuid())
  quoteId  String
  clauseId String
  order    Int    @default(0)
  quote    Quote  @relation(fields: [quoteId], references: [id], onDelete: Cascade)
  clause   Clause @relation(fields: [clauseId], references: [id], onDelete: Cascade)

  @@unique([quoteId, clauseId])
}
```

- [ ] **Step 2: Write migration SQL**

Create directory `server/src/prisma/migrations/20260517000002_add_clauses_and_quote_soft_delete/` and write `migration.sql`:

```sql
-- Make Client.taxId nullable
ALTER TABLE "Client" ALTER COLUMN "taxId" DROP NOT NULL;

-- Add soft-delete and clause text fields to Quote
ALTER TABLE "Quote" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Quote" ADD COLUMN "customClausesText" TEXT;

-- Create Clause table
CREATE TABLE "Clause" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    CONSTRAINT "Clause_pkey" PRIMARY KEY ("id")
);

-- Create QuoteSelectedClause join table
CREATE TABLE "QuoteSelectedClause" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "clauseId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "QuoteSelectedClause_pkey" PRIMARY KEY ("id")
);

-- Foreign keys for Clause
ALTER TABLE "Clause" ADD CONSTRAINT "Clause_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Foreign keys for QuoteSelectedClause
ALTER TABLE "QuoteSelectedClause" ADD CONSTRAINT "QuoteSelectedClause_quoteId_fkey"
    FOREIGN KEY ("quoteId") REFERENCES "Quote"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuoteSelectedClause" ADD CONSTRAINT "QuoteSelectedClause_clauseId_fkey"
    FOREIGN KEY ("clauseId") REFERENCES "Clause"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Unique constraint and index
CREATE UNIQUE INDEX "QuoteSelectedClause_quoteId_clauseId_key"
    ON "QuoteSelectedClause"("quoteId", "clauseId");

CREATE INDEX "Clause_organizationId_idx" ON "Clause"("organizationId");
```

- [ ] **Step 3: Apply migration and regenerate Prisma client**

```powershell
cd server
npx prisma migrate deploy
npx prisma generate
```

Expected output: `All migrations have been successfully applied.` and `✔ Generated Prisma Client`.

- [ ] **Step 4: Commit**

```bash
git add server/src/prisma/schema.prisma "server/src/prisma/migrations/20260517000002_add_clauses_and_quote_soft_delete/"
git commit -m "feat(db): add Clause model, quote soft-delete, nullable client taxId"
```

---

### Task 2: Server — quote soft-delete endpoint

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`
- Modify: `server/src/features/quotes/quotes.controller.ts`
- Modify: `server/src/features/quotes/quotes.routes.ts`

- [ ] **Step 1: Update quotes.service.ts**

**Update `listQuotes`** to filter inactive quotes:
```typescript
export async function listQuotes(organizationId: string) {
  return prisma.quote.findMany({
    where: { organizationId, isActive: true },
    include: quoteListInclude,
    orderBy: { createdAt: 'desc' },
  })
}
```

**Update `getQuote`** to filter inactive quotes:
```typescript
export async function getQuote(id: string, organizationId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId, isActive: true },
    include: quoteDetailInclude,
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  return { quote }
}
```

**Add `softDeleteQuote`** after the `duplicateQuote` function:
```typescript
export async function softDeleteQuote(id: string, organizationId: string): Promise<boolean> {
  const existing = await prisma.quote.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return false
  await prisma.quote.update({ where: { id }, data: { isActive: false } })
  return true
}
```

- [ ] **Step 2: Update quotes.controller.ts**

Add `softDeleteQuote` to the import at the top:
```typescript
import {
  createQuote,
  listQuotes,
  getQuote,
  addVersion,
  updateStatus,
  acceptQuote,
  duplicateQuote,
  softDeleteQuote,
} from './quotes.service'
```

Add handler at the end of the file:
```typescript
export async function handleDeleteQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const ok = await softDeleteQuote(req.params.id as string, organizationId!)
    if (!ok) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.status(204).send()
  } catch (err) { next(err) }
}
```

- [ ] **Step 3: Update quotes.routes.ts**

Add import and route:
```typescript
import {
  handleCreateQuote,
  handleListQuotes,
  handleGetQuote,
  handleAddVersion,
  handleUpdateStatus,
  handleAcceptQuote,
  handleDuplicateQuote,
  handleDeleteQuote,
} from './quotes.controller'

// Add at the end of the file (ADMIN only):
quotesRouter.delete('/:id', authorize('ADMIN'), handleDeleteQuote)
```

- [ ] **Step 4: Commit**

```bash
git add server/src/features/quotes/quotes.service.ts server/src/features/quotes/quotes.controller.ts server/src/features/quotes/quotes.routes.ts
git commit -m "feat(quotes): add soft-delete endpoint (ADMIN only)"
```

---

### Task 3: Server — clause CRUD API

**Files:**
- Create: `server/src/features/clauses/clauses.types.ts`
- Create: `server/src/features/clauses/clauses.service.ts`
- Create: `server/src/features/clauses/clauses.controller.ts`
- Create: `server/src/features/clauses/clauses.routes.ts`
- Modify: `server/src/app.ts`

- [ ] **Step 1: Create clauses.types.ts**

```typescript
// server/src/features/clauses/clauses.types.ts
import { z } from 'zod'

export const createClauseSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Body is required'),
  order: z.number().int().min(0).default(0),
})

export const updateClauseSchema = createClauseSchema.partial()

export type CreateClauseInput = z.infer<typeof createClauseSchema>
export type UpdateClauseInput = z.infer<typeof updateClauseSchema>
```

- [ ] **Step 2: Create clauses.service.ts**

```typescript
// server/src/features/clauses/clauses.service.ts
import { prisma } from '../../lib/prisma'
import { CreateClauseInput, UpdateClauseInput } from './clauses.types'

export function listClauses(organizationId: string) {
  return prisma.clause.findMany({
    where: { organizationId, isActive: true },
    orderBy: { order: 'asc' },
  })
}

export function createClause(data: CreateClauseInput & { organizationId: string }) {
  return prisma.clause.create({ data })
}

export async function updateClause(id: string, organizationId: string, data: UpdateClauseInput) {
  const existing = await prisma.clause.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return null
  return prisma.clause.update({ where: { id }, data })
}

export async function deleteClause(id: string, organizationId: string): Promise<boolean> {
  const existing = await prisma.clause.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return false
  await prisma.clause.update({ where: { id }, data: { isActive: false } })
  return true
}
```

- [ ] **Step 3: Create clauses.controller.ts**

```typescript
// server/src/features/clauses/clauses.controller.ts
import { Request, Response, NextFunction } from 'express'
import { listClauses, createClause, updateClause, deleteClause } from './clauses.service'
import { createClauseSchema, updateClauseSchema } from './clauses.types'
import { AuthenticatedRequest } from '../auth/auth.types'

export async function handleListClauses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    res.json(await listClauses(organizationId!))
  } catch (err) { next(err) }
}

export async function handleCreateClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = createClauseSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    res.status(201).json(await createClause({ ...parsed.data, organizationId: organizationId! }))
  } catch (err) { next(err) }
}

export async function handleUpdateClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateClauseSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const clause = await updateClause(req.params.id as string, organizationId!, parsed.data)
    if (!clause) { res.status(404).json({ error: 'Clause not found', code: 'NOT_FOUND' }); return }
    res.json(clause)
  } catch (err) { next(err) }
}

export async function handleDeleteClause(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const ok = await deleteClause(req.params.id as string, organizationId!)
    if (!ok) { res.status(404).json({ error: 'Clause not found', code: 'NOT_FOUND' }); return }
    res.status(204).send()
  } catch (err) { next(err) }
}
```

- [ ] **Step 4: Create clauses.routes.ts**

```typescript
// server/src/features/clauses/clauses.routes.ts
import { Router } from 'express'
import { authenticate } from '../../middlewares/authenticate'
import { authorize } from '../../middlewares/authorize'
import {
  handleListClauses,
  handleCreateClause,
  handleUpdateClause,
  handleDeleteClause,
} from './clauses.controller'

export const clausesRouter = Router()
clausesRouter.use(authenticate)

clausesRouter.get('/', authorize('ADMIN', 'SALES'), handleListClauses)
clausesRouter.post('/', authorize('ADMIN'), handleCreateClause)
clausesRouter.put('/:id', authorize('ADMIN'), handleUpdateClause)
clausesRouter.delete('/:id', authorize('ADMIN'), handleDeleteClause)
```

- [ ] **Step 5: Register in server/src/app.ts**

Add import after the `organizationsRouter` import line:
```typescript
import { clausesRouter } from './features/clauses/clauses.routes'
```

Add route after `app.use('/organizations', organizationsRouter)`:
```typescript
app.use('/clauses', clausesRouter)
```

- [ ] **Step 6: Commit**

```bash
git add server/src/features/clauses/ server/src/app.ts
git commit -m "feat(clauses): add clause library CRUD API"
```

---

### Task 4: Server — wire clause selection into quote creation

**Files:**
- Modify: `server/src/features/quotes/quotes.types.ts`
- Modify: `server/src/features/quotes/quotes.service.ts`

- [ ] **Step 1: Update quotes.types.ts**

Add `selectedClauseIds` and `customClausesText` to `createQuoteSchema`:

```typescript
export const createQuoteSchema = z.object({
  clientId: z.string().min(1, 'clientId is required'),
  sections: z.array(sectionInputSchema).min(1, 'Quote must have at least one section'),
  discount: z.number().int().min(0).default(0),
  serviceType: z.string().optional(),
  cashDiscountPercent: z.number().int().min(0).max(100).default(5),
  maxInstallments: z.number().int().min(1).max(60).default(3),
  validUntil: z.coerce.date().optional(),
  selectedClauseIds: z.array(z.string()).default([]),
  customClausesText: z.string().optional(),
})
```

Update the type export at the bottom (it's auto-derived from the schema, so no change needed to the type alias).

- [ ] **Step 2: Add selectedClauses to quoteDetailInclude in quotes.service.ts**

Replace `quoteDetailInclude` with:
```typescript
const quoteDetailInclude = {
  client: { select: { id: true, name: true } },
  activeVersion: { include: quoteVersionInclude },
  versions: {
    include: quoteVersionInclude,
    orderBy: { version: 'asc' as const },
  },
  sale: {
    include: {
      installments: { orderBy: { dueDate: 'asc' as const } },
    },
  },
  selectedClauses: {
    include: { clause: { select: { id: true, title: true, body: true, order: true } } },
    orderBy: { order: 'asc' as const },
  },
} as const
```

- [ ] **Step 3: Update createQuote to persist clauses**

In the `$transaction` inside `createQuote`, change the final `tx.quote.update` call and add clause creation:

```typescript
// Replace the final tx.quote.update(...) call with:
const updatedQuote = await tx.quote.update({
  where: { id: newQuote.id },
  data: {
    activeVersionId: version.id,
    customClausesText: data.customClausesText ?? null,
  },
})

if (data.selectedClauseIds.length > 0) {
  const clauses = await tx.clause.findMany({
    where: {
      id: { in: data.selectedClauseIds },
      organizationId: data.organizationId,
      isActive: true,
    },
    select: { id: true, order: true },
  })
  await tx.quoteSelectedClause.createMany({
    data: clauses.map((c) => ({
      quoteId: updatedQuote.id,
      clauseId: c.id,
      order: c.order,
    })),
  })
}

return tx.quote.findUnique({
  where: { id: updatedQuote.id },
  include: quoteDetailInclude,
})
```

The function return becomes `return { quote }` (unchanged).

- [ ] **Step 4: Update duplicateQuote to copy clauses**

In `duplicateQuote`, update the initial `prisma.quote.findFirst` to include `selectedClauses`:
```typescript
const quote = await prisma.quote.findFirst({
  where: { id, organizationId },
  include: {
    activeVersion: {
      include: {
        items: true,
        sections: { include: { items: true }, orderBy: { order: 'asc' } },
      },
    },
    selectedClauses: true,
  },
})
```

After both `tx.quote.update({ where: { id: created.id }, data: { activeVersionId: version.id } })` calls (one for multi-section, one for legacy), add clause copying before `return`:

```typescript
// Copy clauses from source quote
if (quote.selectedClauses.length > 0) {
  await tx.quoteSelectedClause.createMany({
    data: quote.selectedClauses.map((sc) => ({
      quoteId: created.id,
      clauseId: sc.clauseId,
      order: sc.order,
    })),
  })
}
await tx.quote.update({
  where: { id: created.id },
  data: { customClausesText: quote.customClausesText ?? null },
})
```

Since the `$transaction` callback returns after the two branches (multi-section and legacy), add the clause copying before each `return` statement inside the transaction. Both branches should include it. Alternatively, move the quote creation and clause copy outside the conditional branches to avoid duplication — but since the existing branches both end with `return tx.quote.update(...)`, simply add it after both final `tx.quote.update` statements.

For the multi-section branch, replace:
```typescript
return tx.quote.update({ where: { id: created.id }, data: { activeVersionId: version.id } })
```
with:
```typescript
const updatedCreated = await tx.quote.update({ where: { id: created.id }, data: { activeVersionId: version.id } })
if (quote.selectedClauses.length > 0) {
  await tx.quoteSelectedClause.createMany({
    data: quote.selectedClauses.map((sc) => ({ quoteId: created.id, clauseId: sc.clauseId, order: sc.order })),
  })
}
await tx.quote.update({ where: { id: created.id }, data: { customClausesText: quote.customClausesText ?? null } })
return updatedCreated
```

Do the same for the legacy path.

- [ ] **Step 5: Commit**

```bash
git add server/src/features/quotes/quotes.types.ts server/src/features/quotes/quotes.service.ts
git commit -m "feat(quotes): wire clause IDs into quote creation and duplication"
```

---

### Task 5: Client — make taxId optional

**Files:**
- Modify: `server/src/features/clients/clients.types.ts`
- Modify: `client/src/features/clients/types.ts`
- Modify: `client/src/features/clients/ClientFormPage.tsx`
- Modify: `client/src/features/clients/ClientsListPage.tsx`

- [ ] **Step 1: Update server clients.types.ts**

```typescript
import { z } from 'zod';

export const createClientSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  taxId: z.string().optional(),
  nationalId: z.string().optional(),
  address: z.string().optional(),
  zipCode: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
});

export const updateClientSchema = createClientSchema.partial();

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
```

- [ ] **Step 2: Update client/src/features/clients/types.ts**

```typescript
export interface Client {
  id: string
  name: string
  taxId: string | null
  nationalId: string | null
  address: string | null
  zipCode: string | null
  email: string | null
  phone: string | null
  isActive: boolean
  createdAt: string
}

export interface CreateClientPayload {
  name: string
  taxId?: string
  nationalId?: string
  address?: string
  zipCode?: string
  email?: string
  phone?: string
}

export type UpdateClientPayload = Partial<CreateClientPayload>
```

- [ ] **Step 3: Update ClientFormPage.tsx**

Change the taxId label span from:
```tsx
<span style={labelTextStyle}>
  {detectTaxIdType(form.taxId.replace(/\D/g, ''))} *
</span>
```
to:
```tsx
<span style={labelTextStyle}>
  {form.taxId ? detectTaxIdType(form.taxId.replace(/\D/g, '')) : 'CPF / CNPJ'}
</span>
```

Remove the `required` attribute from the taxId `<input>`.

Update `handleSubmit` — change `taxId: form.taxId` to optional:
```typescript
const payload: CreateClientPayload = {
  name: form.name,
  ...(form.taxId && { taxId: form.taxId }),
  ...(form.nationalId && { nationalId: form.nationalId }),
  ...(form.address && { address: form.address }),
  ...(form.zipCode && { zipCode: form.zipCode }),
  ...(form.email && { email: form.email }),
  ...(form.phone && { phone: form.phone }),
}
```

- [ ] **Step 4: Update ClientsListPage.tsx to handle null taxId**

On the taxId table cell (currently line 74), change:
```tsx
<td style={{ padding: 'var(--space-1) var(--space-2)', fontFamily: 'monospace' }}>{client.taxId}</td>
```
to:
```tsx
<td style={{ padding: 'var(--space-1) var(--space-2)', fontFamily: 'monospace', color: client.taxId ? 'inherit' : 'var(--color-neutral-600)' }}>
  {client.taxId ?? '—'}
</td>
```

- [ ] **Step 5: Commit**

```bash
git add server/src/features/clients/clients.types.ts client/src/features/clients/
git commit -m "feat(clients): make CPF/CNPJ optional"
```

---

### Task 6: Client — reusable Pagination component

**Files:**
- Create: `client/src/components/Pagination.tsx`

- [ ] **Step 1: Create Pagination.tsx**

```tsx
// client/src/components/Pagination.tsx

interface Props {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
}

export function Pagination({ total, page, pageSize, onPageChange }: Props) {
  const totalPages = Math.ceil(total / pageSize)
  if (totalPages <= 1) return null

  const btn = (active: boolean, disabled: boolean): React.CSSProperties => ({
    background: active ? 'var(--color-primary)' : 'var(--color-surface)',
    color: active ? 'var(--color-surface)' : disabled ? 'var(--color-neutral-400)' : 'var(--color-neutral-700)',
    border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-neutral-300)'}`,
    borderRadius: 4,
    padding: '4px 10px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontWeight: active ? 700 : 400,
    fontSize: '0.875rem',
    minWidth: 34,
  })

  const pages: (number | '...')[] = []
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i)
  } else {
    pages.push(1)
    if (page > 3) pages.push('...')
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
    if (page < totalPages - 2) pages.push('...')
    pages.push(totalPages)
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: 'var(--space-2)', flexWrap: 'wrap' }}>
      <button disabled={page === 1} onClick={() => onPageChange(page - 1)} style={btn(false, page === 1)}>‹</button>
      {pages.map((p, i) =>
        p === '...'
          ? <span key={`e${i}`} style={{ padding: '4px 6px', color: 'var(--color-neutral-400)', alignSelf: 'center' }}>…</span>
          : <button key={p} onClick={() => onPageChange(p as number)} style={btn(p === page, false)}>{p}</button>
      )}
      <button disabled={page === totalPages} onClick={() => onPageChange(page + 1)} style={btn(false, page === totalPages)}>›</button>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add client/src/components/Pagination.tsx
git commit -m "feat(ui): add reusable Pagination component"
```

---

### Task 7: Client — filter + pagination + quote delete on all list pages

**Files:**
- Modify: `client/src/features/quotes/api.ts`
- Modify: `client/src/features/quotes/hooks.ts`
- Modify: `client/src/features/clients/ClientsListPage.tsx`
- Modify: `client/src/features/quotes/QuotesListPage.tsx`
- Modify: `client/src/features/products/ProductsListPage.tsx`
- Modify: `client/src/features/kits/KitsListPage.tsx`

- [ ] **Step 1: Add deleteQuote to quotes/api.ts**

Add at the end of `client/src/features/quotes/api.ts`:
```typescript
export async function deleteQuote(id: string): Promise<void> {
  await api.delete(`/quotes/${id}`)
}
```

- [ ] **Step 2: Add useDeleteQuote to quotes/hooks.ts**

Add the import to the `api` import line (add `deleteQuote`):
```typescript
import {
  listQuotes,
  getQuote,
  createQuote,
  addVersion,
  updateStatus,
  acceptQuote,
  duplicateQuote,
  deleteQuote,
} from './api'
```

Add hook at the end of the file:
```typescript
export function useDeleteQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteQuote(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['quotes'] }) },
  })
}
```

- [ ] **Step 3: Rewrite ClientsListPage.tsx**

Replace the entire file content with:

```tsx
import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useClients, useDeleteClient } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { Pagination } from '@/components/Pagination'

const PAGE_SIZE = 20

export function ClientsListPage() {
  const { data: clients, isLoading, error } = useClients()
  const deleteMutation = useDeleteClient()
  const { user } = useAuthStore()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (clients ?? []).filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.taxId ?? '').toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q),
    )
  }, [clients, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar clientes.</p>

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Clientes</h1>
        <Link to="/clients/new">
          <button style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
            + Novo Cliente
          </button>
        </Link>
      </div>
      <input
        placeholder="Buscar por nome, CPF/CNPJ ou email..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
      />
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>Nome</th>
              <th style={thStyle}>CPF/CNPJ</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Telefone</th>
              <th style={thStyle}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>
                  {search ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.'}
                </td>
              </tr>
            )}
            {paginated.map((client, i) => (
              <tr key={client.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td style={tdStyle}>{client.name}</td>
                <td style={{ ...tdStyle, fontFamily: 'monospace', color: client.taxId ? 'inherit' : 'var(--color-neutral-600)' }}>{client.taxId ?? '—'}</td>
                <td style={{ ...tdStyle, color: client.email ? 'inherit' : 'var(--color-neutral-600)' }}>{client.email ?? '—'}</td>
                <td style={{ ...tdStyle, color: client.phone ? 'inherit' : 'var(--color-neutral-600)' }}>{client.phone ?? '—'}</td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link to="/clients/$id/edit" params={{ id: client.id }}>
                      <button style={btnEdit}>Editar</button>
                    </Link>
                    {user?.role === 'ADMIN' && (
                      <button
                        disabled={deletingId === client.id}
                        onClick={() => {
                          if (confirm(`Excluir "${client.name}"?`)) {
                            setDeletingId(client.id)
                            deleteMutation.mutate(client.id, { onSettled: () => setDeletingId(null) })
                          }
                        }}
                        style={{ ...btnDelete, opacity: deletingId === client.id ? 0.6 : 1, cursor: deletingId === client.id ? 'not-allowed' : 'pointer' }}
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnEdit: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, fontSize: '0.875rem' }
```

- [ ] **Step 4: Rewrite QuotesListPage.tsx**

Replace the entire file content with:

```tsx
import { useState, useMemo } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuotes, useUpdateStatus, useDuplicateQuote, useDeleteQuote } from './hooks'
import { STATUS_LABEL, STATUS_COLOR } from './statusLabels'
import { formatCurrency } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { AcceptQuoteModal } from './AcceptQuoteModal'
import { Pagination } from '@/components/Pagination'
import type { QuoteStatus, StockWarning } from './types'

const PAGE_SIZE = 15

export function QuotesListPage() {
  const { data: quotes, isLoading, error } = useQuotes()
  const { user } = useAuthStore()
  const updateStatusMutation = useUpdateStatus()
  const deleteMutation = useDeleteQuote()
  const [acceptModal, setAcceptModal] = useState<{ quoteId: string; total: number } | null>(null)
  const [stockWarnings, setStockWarnings] = useState<StockWarning[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | ''>('')
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const isAdmin = user?.role === 'ADMIN'
  const navigate = useNavigate()
  const duplicateMutation = useDuplicateQuote()

  async function handleDuplicate(id: string) {
    const result = await duplicateMutation.mutateAsync(id)
    void navigate({ to: '/quotes/$id', params: { id: result.id } })
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (quotes ?? []).filter((qt) => {
      const matchSearch = qt.client.name.toLowerCase().includes(q)
      const matchStatus = statusFilter === '' || qt.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [quotes, search, statusFilter])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }
  function handleStatusFilter(v: QuoteStatus | '') { setStatusFilter(v); setPage(1) }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar orçamentos.</p>

  function canShowActions(status: QuoteStatus): boolean {
    return isAdmin && status !== 'ACCEPTED' && status !== 'DRAFT'
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Orçamentos</h1>
        {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
          <Link to="/quotes/new">
            <button style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
              + Novo Orçamento
            </button>
          </Link>
        )}
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-1)', marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
        <input
          placeholder="Buscar por cliente..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          style={{ flex: 1, minWidth: 180, padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.9rem' }}
        />
        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilter(e.target.value as QuoteStatus | '')}
          style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.9rem' }}
        >
          <option value="">Todos os status</option>
          <option value="PENDING_REVIEW">Em análise</option>
          <option value="ACCEPTED">Aceito</option>
          <option value="REJECTED">Recusado</option>
          <option value="NO_RESPONSE">Sem retorno</option>
        </select>
      </div>
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>Nº</th>
              <th style={thStyle}>Cliente</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Versão</th>
              <th style={thStyle}>Total</th>
              <th style={thStyle}>Data</th>
              <th style={thStyle}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>
                  {search || statusFilter ? 'Nenhum orçamento encontrado.' : 'Nenhum orçamento cadastrado.'}
                </td>
              </tr>
            )}
            {paginated.map((q, i) => {
              const colors = STATUS_COLOR[q.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
              const showActions = canShowActions(q.status)
              const isMutating = updateStatusMutation.isPending

              return (
                <tr key={q.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.8rem' }}>#{q.quoteNumber}</td>
                  <td style={tdStyle}>{q.client.name}</td>
                  <td style={tdStyle}>
                    <span style={{ background: colors.bg, color: colors.text, padding: '2px 8px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {STATUS_LABEL[q.status] ?? q.status}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)' }}>{q.activeVersion ? `v${q.activeVersion.version}` : '—'}</td>
                  <td style={{ ...tdStyle, fontWeight: 600 }}>{q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>{new Date(q.createdAt).toLocaleDateString('pt-BR')}</td>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Link to="/quotes/$id" params={{ id: q.id }}>
                        <button style={btnSecondary}>Ver</button>
                      </Link>
                      {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
                        <button onClick={() => void handleDuplicate(q.id)} disabled={duplicateMutation.isPending} style={{ ...btnSecondary, opacity: duplicateMutation.isPending ? 0.6 : 1 }}>
                          Duplicar
                        </button>
                      )}
                      {showActions && (
                        <>
                          {q.activeVersion && (
                            <button disabled={isMutating} onClick={() => setAcceptModal({ quoteId: q.id, total: q.activeVersion!.total })} style={{ ...btnSuccess, opacity: isMutating ? 0.6 : 1 }}>Aceitar</button>
                          )}
                          {q.status !== 'REJECTED' && (
                            <button disabled={isMutating} onClick={() => updateStatusMutation.mutate({ id: q.id, payload: { status: 'REJECTED' } })} style={{ ...btnDanger, opacity: isMutating ? 0.6 : 1 }}>Recusar</button>
                          )}
                          {q.status !== 'NO_RESPONSE' && (
                            <button disabled={isMutating} onClick={() => updateStatusMutation.mutate({ id: q.id, payload: { status: 'NO_RESPONSE' } })} style={{ ...btnNeutral, opacity: isMutating ? 0.6 : 1 }}>Sem Retorno</button>
                          )}
                        </>
                      )}
                      {isAdmin && (
                        <button
                          disabled={deletingId === q.id}
                          onClick={() => {
                            if (confirm(`Excluir orçamento #${q.quoteNumber} de "${q.client.name}"?`)) {
                              setDeletingId(q.id)
                              deleteMutation.mutate(q.id, { onSettled: () => setDeletingId(null) })
                            }
                          }}
                          style={{ ...btnDeleteSm, opacity: deletingId === q.id ? 0.6 : 1, cursor: deletingId === q.id ? 'not-allowed' : 'pointer' }}
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {stockWarnings.length > 0 && (
        <div style={{ position: 'fixed', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 200, background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning)', borderRadius: 8, padding: 'var(--space-2)', minWidth: 340, maxWidth: 560, boxShadow: '0 4px 16px rgba(0,0,0,0.15)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 600, color: 'var(--color-warning)', marginBottom: 'var(--space-1)' }}>Atenção: reposição de estoque necessária</p>
              <table style={{ borderCollapse: 'collapse', fontSize: '0.875rem', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Produto</th>
                    <th style={{ textAlign: 'right', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Estoque atual</th>
                    <th style={{ textAlign: 'right', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Mínimo</th>
                  </tr>
                </thead>
                <tbody>
                  {stockWarnings.map((w) => (
                    <tr key={w.productId} style={{ borderTop: '1px solid var(--color-warning)' }}>
                      <td style={{ padding: '2px 8px' }}>{w.productName}</td>
                      <td style={{ padding: '2px 8px', textAlign: 'right', fontWeight: 700, color: w.stockQty < 0 ? 'var(--color-danger)' : 'var(--color-warning)' }}>{w.stockQty}</td>
                      <td style={{ padding: '2px 8px', textAlign: 'right', color: 'var(--color-neutral-600)' }}>{w.minStock ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setStockWarnings([])} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-warning)', fontWeight: 700, fontSize: '1rem', marginLeft: 'var(--space-2)', flexShrink: 0 }}>OK, entendi</button>
          </div>
        </div>
      )}

      {acceptModal && (
        <AcceptQuoteModal
          quoteId={acceptModal.quoteId}
          total={acceptModal.total}
          onClose={() => setAcceptModal(null)}
          onAccepted={(warnings) => { setAcceptModal(null); setStockWarnings(warnings) }}
        />
      )}
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnSecondary: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnSuccess: React.CSSProperties = { background: 'var(--color-success)', color: 'var(--color-surface)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDanger: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnNeutral: React.CSSProperties = { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-300)', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnDeleteSm: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, fontSize: '0.8rem', fontWeight: 500 }
```

Note: `QuoteListItem` type in `client/src/features/quotes/types.ts` needs a `quoteNumber` field for the `#${q.quoteNumber}` reference above. Add it:
```typescript
export interface QuoteListItem {
  id: string
  quoteNumber: number   // ← add this
  status: QuoteStatus
  createdAt: string
  updatedAt: string
  client: { id: string; name: string }
  activeVersion: { ... } | null
}
```

- [ ] **Step 5: Update ProductsListPage.tsx**

Add these imports at the top of the file (after existing imports):
```typescript
import { useState, useMemo } from 'react'
import { Pagination } from '@/components/Pagination'
```

Add state declarations after the existing `useState` calls (after `const [deletingId, setDeletingId] = useState...`):
```typescript
const [search, setSearch] = useState('')
const [page, setPage] = useState(1)
const PAGE_SIZE = 20

const filtered = useMemo(() => {
  const q = search.toLowerCase()
  return (products ?? []).filter((p) => p.name.toLowerCase().includes(q))
}, [products, search])

const paginated = useMemo(() => {
  const start = (page - 1) * PAGE_SIZE
  return filtered.slice(start, start + PAGE_SIZE)
}, [filtered, page])
```

Before the `<div>` that wraps the table (the one with `background: 'var(--color-surface)'`), insert the search input:
```tsx
<input
  placeholder="Buscar por nome..."
  value={search}
  onChange={(e) => { setSearch(e.target.value); setPage(1) }}
  style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
/>
```

Change `products?.map(...)` to `paginated.map(...)`.

Change the empty state check from `products?.length === 0` to `paginated.length === 0` and update the empty message: `{search ? 'Nenhum produto encontrado.' : 'Nenhum produto cadastrado.'}`.

After the closing `</div>` of the table wrapper div, add:
```tsx
<Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
```

- [ ] **Step 6: Update KitsListPage.tsx**

Apply the same pattern as Step 5. Add `useState`, `useMemo`, `Pagination` imports. Add `search`, `page`, `filtered`, `paginated` state. Insert search input before the kits list div. Change `kits?.map(...)` to `paginated.map(...)`. Update empty state message. Add `<Pagination>` after the list div.

Search filter: `(kits ?? []).filter((k) => k.name.toLowerCase().includes(q))`.

- [ ] **Step 7: Commit**

```bash
git add client/src/features/quotes/api.ts client/src/features/quotes/hooks.ts client/src/features/quotes/types.ts client/src/features/clients/ClientsListPage.tsx client/src/features/quotes/QuotesListPage.tsx client/src/features/products/ProductsListPage.tsx client/src/features/kits/KitsListPage.tsx
git commit -m "feat(lists): filter, pagination, and quote delete on all list pages"
```

---

### Task 8: Client — clause management page

**Files:**
- Create: `client/src/features/clauses/types.ts`
- Create: `client/src/features/clauses/api.ts`
- Create: `client/src/features/clauses/hooks.ts`
- Create: `client/src/features/clauses/ClausesManagementPage.tsx`
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`

- [ ] **Step 1: Create client/src/features/clauses/types.ts**

```typescript
export interface Clause {
  id: string
  title: string
  body: string
  order: number
  isActive: boolean
}

export interface CreateClausePayload {
  title: string
  body: string
  order?: number
}

export type UpdateClausePayload = Partial<CreateClausePayload>
```

- [ ] **Step 2: Create client/src/features/clauses/api.ts**

```typescript
import { api } from '@/lib/axios'
import type { Clause, CreateClausePayload, UpdateClausePayload } from './types'

export async function listClauses(): Promise<Clause[]> {
  const { data } = await api.get<Clause[]>('/clauses')
  return data
}

export async function createClause(payload: CreateClausePayload): Promise<Clause> {
  const { data } = await api.post<Clause>('/clauses', payload)
  return data
}

export async function updateClause(id: string, payload: UpdateClausePayload): Promise<Clause> {
  const { data } = await api.put<Clause>(`/clauses/${id}`, payload)
  return data
}

export async function deleteClause(id: string): Promise<void> {
  await api.delete(`/clauses/${id}`)
}
```

- [ ] **Step 3: Create client/src/features/clauses/hooks.ts**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { listClauses, createClause, updateClause, deleteClause } from './api'
import type { CreateClausePayload, UpdateClausePayload } from './types'

export function useClauses() {
  return useQuery({ queryKey: ['clauses'], queryFn: listClauses })
}

export function useCreateClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateClausePayload) => createClause(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}

export function useUpdateClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateClausePayload }) => updateClause(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}

export function useDeleteClause() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteClause(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clauses'] }),
  })
}
```

- [ ] **Step 4: Create ClausesManagementPage.tsx**

```tsx
// client/src/features/clauses/ClausesManagementPage.tsx
import { useState } from 'react'
import { useClauses, useCreateClause, useUpdateClause, useDeleteClause } from './hooks'
import type { Clause } from './types'

type FormState = { title: string; body: string; order: string }
const emptyForm: FormState = { title: '', body: '', order: '0' }

export function ClausesManagementPage() {
  const { data: clauses, isLoading } = useClauses()
  const createMutation = useCreateClause()
  const updateMutation = useUpdateClause()
  const deleteMutation = useDeleteClause()
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editing, setEditing] = useState<Clause | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  function startEdit(clause: Clause) {
    setEditing(clause)
    setForm({ title: clause.title, body: clause.body, order: String(clause.order) })
    setServerError(null)
  }

  function cancelEdit() {
    setEditing(null)
    setForm(emptyForm)
    setServerError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setServerError(null)
    const payload = { title: form.title, body: form.body, order: Number(form.order) || 0 }
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload })
      } else {
        await createMutation.mutateAsync(payload)
      }
      cancelEdit()
    } catch {
      setServerError('Erro ao salvar cláusula. Tente novamente.')
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending
  const inputStyle: React.CSSProperties = {
    display: 'block', width: '100%', padding: 'var(--space-1)', borderRadius: 4,
    border: '1px solid var(--color-neutral-300)', fontSize: '1rem', boxSizing: 'border-box',
  }

  return (
    <div style={{ maxWidth: 800 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Cláusulas</h1>

      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <h2 style={{ fontSize: '1rem', marginBottom: 'var(--space-2)', color: 'var(--color-neutral-700)' }}>
          {editing ? 'Editar Cláusula' : 'Nova Cláusula'}
        </h2>
        {serverError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-1)' }}>{serverError}</p>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Título *</span>
            <input style={inputStyle} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Texto *</span>
            <textarea
              rows={5}
              style={{ ...inputStyle, resize: 'vertical' }}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              required
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 140 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Ordem de exibição</span>
            <input type="number" min={0} style={inputStyle} value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
          </label>
          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            <button type="submit" disabled={isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1 }}>
              {isPending ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Adicionar Cláusula'}
            </button>
            {editing && (
              <button type="button" onClick={cancelEdit} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </div>

      {isLoading ? (
        <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
      ) : clauses?.length === 0 ? (
        <p style={{ color: 'var(--color-neutral-600)' }}>Nenhuma cláusula cadastrada ainda.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {clauses?.map((clause) => (
            <div key={clause.id} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2) var(--space-3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 600, marginBottom: 4 }}>{clause.order}. {clause.title}</p>
                  <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{clause.body}</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button onClick={() => startEdit(clause)} style={{ background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}>
                    Editar
                  </button>
                  <button
                    onClick={() => { if (confirm(`Excluir cláusula "${clause.title}"?`)) deleteMutation.mutate(clause.id) }}
                    style={{ background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Add route to client/src/router/index.tsx**

Add import after the `OrganizationSettingsPage` import:
```typescript
import { ClausesManagementPage } from '@/features/clauses/ClausesManagementPage'
```

Add route constant after `settingsRoute`:
```typescript
const clausesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clauses',
  component: ClausesManagementPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState()
    if (user?.role !== 'ADMIN') throw redirect({ to: '/home' })
  },
})
```

Add `clausesRoute` to the `routeTree` inside `authenticatedRoute.addChildren([...])` (add it at the end of the array, before the closing `]`).

- [ ] **Step 6: Add sidebar link to AppLayout.tsx**

In `AppLayout.tsx`, after the Kits sidebar link (after `{user?.role === 'ADMIN' && (<li><Link to="/kits"...`), add:
```tsx
{user?.role === 'ADMIN' && (
  <li><Link to="/clauses" style={linkStyle} onClick={close}>Cláusulas</Link></li>
)}
```

- [ ] **Step 7: Commit**

```bash
git add client/src/features/clauses/ client/src/router/index.tsx client/src/layouts/AppLayout.tsx
git commit -m "feat(clauses): add clause management page at /clauses (ADMIN only)"
```

---

### Task 9: Client — clause picker in QuoteFormPage

**Files:**
- Modify: `client/src/features/quotes/types.ts`
- Modify: `client/src/features/quotes/QuoteFormPage.tsx`

- [ ] **Step 1: Update Quote types**

In `client/src/features/quotes/types.ts`, update `Quote` interface to include clauses:
```typescript
export interface Quote {
  id: string
  quoteNumber: number
  serviceType: string | null
  cashDiscountPercent: number
  maxInstallments: number
  validUntil: string | null
  status: QuoteStatus
  createdAt: string
  updatedAt: string
  client: { id: string; name: string }
  activeVersion: QuoteVersion | null
  versions: QuoteVersion[]
  sale: Sale | null
  selectedClauses: Array<{
    id: string
    order: number
    clause: { id: string; title: string; body: string; order: number }
  }>
  customClausesText: string | null
}
```

Update `CreateQuotePayload`:
```typescript
export interface CreateQuotePayload {
  clientId: string
  sections: SectionPayload[]
  discount: number
  serviceType?: string
  cashDiscountPercent: number
  maxInstallments: number
  validUntil?: string
  selectedClauseIds: string[]
  customClausesText?: string
}
```

- [ ] **Step 2: Update QuoteFormPage.tsx — imports**

Add `Link` to the `@tanstack/react-router` import:
```typescript
import { useNavigate, Link } from '@tanstack/react-router'
```

Add the clauses hook import:
```typescript
import { useClauses } from '@/features/clauses/hooks'
```

- [ ] **Step 3: Update QuoteFormPage.tsx — form schema**

Add to `formSchema` (inside the `z.object({...})` call):
```typescript
selectedClauseIds: z.array(z.string()).default([]),
customClausesText: z.string().default(''),
```

- [ ] **Step 4: Update QuoteFormPage.tsx — hook and defaultValues**

Add inside the component (after `const createMutation = useCreateQuote()`):
```typescript
const { data: clauses } = useClauses()
```

Add to `defaultValues`:
```typescript
selectedClauseIds: [],
customClausesText: '',
```

- [ ] **Step 5: Update QuoteFormPage.tsx — onSubmit**

In the `handleSubmit` function, update the payload to include:
```typescript
selectedClauseIds: data.selectedClauseIds,
...(data.customClausesText?.trim() && { customClausesText: data.customClausesText }),
```

- [ ] **Step 6: Update QuoteFormPage.tsx — add clause picker UI**

Add the clause picker section just before the submit buttons div. Find the `<div style={{ display: 'flex', gap: ...` containing the submit and cancel buttons, and insert this block above it:

```tsx
{/* Cláusulas */}
<div style={{ border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2)' }}>
  <h3 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 'var(--space-1)', color: 'var(--color-neutral-700)' }}>
    Cláusulas do Orçamento
  </h3>
  {!clauses || clauses.length === 0 ? (
    <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
      Nenhuma cláusula cadastrada.{' '}
      <Link to="/clauses" style={{ color: 'var(--color-primary)' }}>Gerenciar cláusulas →</Link>
    </p>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 'var(--space-2)' }}>
      {clauses.map((clause) => (
        <Controller
          key={clause.id}
          control={control}
          name="selectedClauseIds"
          render={({ field }) => (
            <label style={{ display: 'flex', gap: 8, cursor: 'pointer', alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={field.value.includes(clause.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    field.onChange([...field.value, clause.id])
                  } else {
                    field.onChange(field.value.filter((id: string) => id !== clause.id))
                  }
                }}
                style={{ marginTop: 3, cursor: 'pointer', flexShrink: 0 }}
              />
              <span style={{ fontSize: '0.875rem' }}>
                <strong>{clause.order}. {clause.title}</strong>
                <span style={{ color: 'var(--color-neutral-600)', display: 'block', fontSize: '0.8rem', marginTop: 2 }}>
                  {clause.body.length > 120 ? `${clause.body.slice(0, 120)}…` : clause.body}
                </span>
              </span>
            </label>
          )}
        />
      ))}
    </div>
  )}
  <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500 }}>
      Texto livre (cláusulas adicionais)
    </span>
    <textarea
      {...register('customClausesText')}
      rows={3}
      placeholder="Digite cláusulas ou condições adicionais aqui..."
      style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.875rem', resize: 'vertical', fontFamily: 'inherit' }}
    />
  </label>
</div>
```

- [ ] **Step 7: Commit**

```bash
git add client/src/features/quotes/types.ts client/src/features/quotes/QuoteFormPage.tsx
git commit -m "feat(quotes): add clause picker to quote creation form"
```

---

### Task 10: PDF — clauses section + signature lines

**Files:**
- Modify: `client/src/features/quotes/QuotePDF.ts`

- [ ] **Step 1: Add clauses section**

In `generateQuotePDF`, after the payment section block (after the `y += 3` that closes the payment block, around line ~359), and before the footer section, insert:

```typescript
// ── Cláusulas e Condições ──────────────────────────────────────────────────────
const allClauses = quote.selectedClauses ?? []
const hasCustomText = Boolean(quote.customClausesText?.trim())

if (allClauses.length > 0 || hasCustomText) {
  const clauseEstimate = allClauses.reduce((h, sc) => {
    const lines = doc.splitTextToSize(sc.clause.body, contentW)
    return h + 10 + lines.length * 4.5 + 5
  }, 0) + (hasCustomText ? 30 : 0) + 15

  if (y + clauseEstimate > pageH - 30) {
    doc.addPage()
    y = margin
  }

  doc.setFillColor(30, 58, 95)
  doc.rect(margin, y - 4, contentW, 8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(255)
  doc.text('CLÁUSULAS E CONDIÇÕES', pageW / 2, y + 0.5, { align: 'center' })
  y += 12

  for (const sc of allClauses) {
    if (y > pageH - 30) { doc.addPage(); y = margin }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(30, 58, 95)
    doc.text(`${sc.clause.order}. ${sc.clause.title.toUpperCase()}`, margin, y)
    y += 5.5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(40)
    const bodyLines = doc.splitTextToSize(sc.clause.body, contentW) as string[]
    for (const line of bodyLines) {
      if (y > pageH - 30) { doc.addPage(); y = margin }
      doc.text(line, margin, y)
      y += 4.5
    }
    y += 4
  }

  if (hasCustomText && quote.customClausesText) {
    if (y > pageH - 30) { doc.addPage(); y = margin }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(30, 58, 95)
    doc.text('DISPOSIÇÕES ADICIONAIS', margin, y)
    y += 5.5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(40)
    const customLines = doc.splitTextToSize(quote.customClausesText, contentW) as string[]
    for (const line of customLines) {
      if (y > pageH - 30) { doc.addPage(); y = margin }
      doc.text(line, margin, y)
      y += 4.5
    }
    y += 4
  }
  y += 4
}
```

- [ ] **Step 2: Add signature lines**

After the clauses block (and still before the footer), insert:

```typescript
// ── Assinaturas ────────────────────────────────────────────────────────────────
const sigNeeded = 30
if (y + sigNeeded > pageH - 20) { doc.addPage(); y = margin }
y += 8

const sigLineLen = (contentW - 20) / 2
const sig1X = margin
const sig2X = margin + sigLineLen + 20

doc.setDrawColor(80)
doc.setLineWidth(0.5)
doc.line(sig1X, y, sig1X + sigLineLen, y)
doc.line(sig2X, y, sig2X + sigLineLen, y)
y += 5

doc.setFont('helvetica', 'normal')
doc.setFontSize(8)
doc.setTextColor(60)
doc.text(`Cliente: ${quote.client.name}`, sig1X, y)
doc.text(`Empresa: ${org?.name ?? 'Constru Manager'}`, sig2X, y)
y += 4.5

doc.setFontSize(7.5)
doc.setTextColor(120)
doc.text('Data: ____/____/________', sig1X, y)
doc.text('Data: ____/____/________', sig2X, y)
y += 6
```

- [ ] **Step 3: Commit**

```bash
git add client/src/features/quotes/QuotePDF.ts
git commit -m "feat(pdf): add clauses section and signature lines to quote PDF export"
```

---

## Final Verification Checklist

After all tasks are complete, verify:

- [ ] `GET /clauses` returns org's active clauses
- [ ] `POST /quotes` with `selectedClauseIds` and `customClausesText` stores them correctly
- [ ] `GET /quotes/:id` returns `selectedClauses` array and `customClausesText`
- [ ] `DELETE /quotes/:id` soft-deletes and hides the quote from the list
- [ ] Client form allows saving without taxId
- [ ] All list pages show search input and pagination controls
- [ ] Quotes list shows status filter and delete button (ADMIN)
- [ ] Clauses page at `/clauses` is accessible (ADMIN only)
- [ ] Quote form shows clause checkboxes when clauses exist
- [ ] Generated PDF includes clauses section and signature lines
- [ ] Duplicated quotes copy clauses and customClausesText
