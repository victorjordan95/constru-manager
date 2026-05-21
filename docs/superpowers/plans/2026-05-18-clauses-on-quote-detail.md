# Clauses on Quote Detail Page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show selected clauses in a collapsible card on QuoteDetailPage and allow ADMIN/SALES to edit them via a modal.

**Architecture:** New `PUT /quotes/:id/clauses` endpoint + `useUpdateQuoteClauses` hook + `EditClausesModal` component + clauses section in `QuoteDetailPage`. No schema migrations needed — `QuoteSelectedClause` table and `selectedClauses` include already exist.

**Tech Stack:** Express + Prisma (server), React + TanStack Query (client), inline styles consistent with existing code, no new dependencies.

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `server/src/features/quotes/quotes.types.ts` | Modify | Add `updateClausesSchema` + `UpdateClausesInput` |
| `server/src/features/quotes/quotes.service.ts` | Modify | Add `updateClauses()` service function |
| `server/src/features/quotes/quotes.controller.ts` | Modify | Add `handleUpdateQuoteClauses()` handler |
| `server/src/features/quotes/quotes.routes.ts` | Modify | Register `PUT /:id/clauses` route |
| `client/src/features/quotes/types.ts` | Modify | Add `UpdateClausesPayload` interface |
| `client/src/features/quotes/api.ts` | Modify | Add `updateQuoteClauses()` function |
| `client/src/features/quotes/hooks.ts` | Modify | Add `useUpdateQuoteClauses()` hook |
| `client/src/features/quotes/EditClausesModal.tsx` | Create | Modal: checkbox list of clauses + customClausesText textarea |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Modify | Add collapsible clauses card below version history |

---

### Task 1: Backend — types

**Files:**
- Modify: `server/src/features/quotes/quotes.types.ts`

- [ ] **Step 1: Add schema and type to quotes.types.ts**

Append at the end of the file (after `AcceptQuoteInput`):

```typescript
export const updateClausesSchema = z.object({
  clauseIds: z.array(z.string()).default([]),
  customClausesText: z.string().optional(),
})

export type UpdateClausesInput = z.infer<typeof updateClausesSchema>
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add server/src/features/quotes/quotes.types.ts
git commit -m "feat(quotes): add updateClausesSchema for clause editing endpoint"
```

---

### Task 2: Backend — service

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`

- [ ] **Step 1: Import the new type at the top of quotes.service.ts**

The file already imports from `'./quotes.types'`. Add `UpdateClausesInput` to that import:

```typescript
import {
  CreateQuoteInput,
  AddVersionInput,
  UpdateStatusInput,
  UpdateQuoteNameInput,
  AcceptQuoteInput,
  UpdateClausesInput,        // ← add this
} from './quotes.types'
```

- [ ] **Step 2: Add updateClauses() function**

Append this function after `updateStatus()` (around line 393):

```typescript
export async function updateClauses(id: string, organizationId: string, data: UpdateClausesInput) {
  const existing = await prisma.quote.findFirst({ where: { id, organizationId, isActive: true } })
  if (!existing) return { error: 'NOT_FOUND' as const }

  const quote = await prisma.$transaction(async (tx) => {
    await tx.quoteSelectedClause.deleteMany({ where: { quoteId: id } })

    if (data.clauseIds.length > 0) {
      const clauses = await tx.clause.findMany({
        where: { id: { in: data.clauseIds }, organizationId, isActive: true },
      })
      await tx.quoteSelectedClause.createMany({
        data: clauses.map((c) => ({ quoteId: id, clauseId: c.id, order: c.order })),
      })
    }

    return tx.quote.update({
      where: { id },
      data: { customClausesText: data.customClausesText ?? null },
      include: quoteDetailInclude,
    })
  })

  return { quote }
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add server/src/features/quotes/quotes.service.ts
git commit -m "feat(quotes): add updateClauses service method"
```

---

### Task 3: Backend — controller and route

**Files:**
- Modify: `server/src/features/quotes/quotes.controller.ts`
- Modify: `server/src/features/quotes/quotes.routes.ts`

- [ ] **Step 1: Add import in quotes.controller.ts**

Add to the existing imports at the top of `quotes.controller.ts`:

```typescript
import {
  // ... existing imports ...
  updateClausesSchema,
} from './quotes.types'

import {
  // ... existing imports ...
  updateClauses,
} from './quotes.service'
```

Look at the top of the file to see how existing imports are structured, then add `updateClausesSchema` to the types import and `updateClauses` to the service import.

- [ ] **Step 2: Add handler in quotes.controller.ts**

Append after `handleUpdateQuoteName` (end of file):

```typescript
export async function handleUpdateQuoteClauses(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const parsed = updateClausesSchema.safeParse(req.body)
    if (!parsed.success) { res.status(400).json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }); return }
    const result = await updateClauses(req.params.id as string, organizationId!, parsed.data)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result.quote)
  } catch (err) { next(err) }
}
```

- [ ] **Step 3: Register route in quotes.routes.ts**

Add the import and route. In `quotes.routes.ts`, add `handleUpdateQuoteClauses` to the import from `./quotes.controller`, then add the route:

```typescript
import {
  // ... existing handlers ...
  handleUpdateQuoteClauses,
} from './quotes.controller'

// After the existing ADMIN+SALES routes, add:
quotesRouter.put('/:id/clauses', authorize('ADMIN', 'SALES'), handleUpdateQuoteClauses)
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add server/src/features/quotes/quotes.controller.ts server/src/features/quotes/quotes.routes.ts
git commit -m "feat(quotes): add PUT /:id/clauses endpoint"
```

---

### Task 4: Client — types, API, hook

**Files:**
- Modify: `client/src/features/quotes/types.ts`
- Modify: `client/src/features/quotes/api.ts`
- Modify: `client/src/features/quotes/hooks.ts`

- [ ] **Step 1: Add UpdateClausesPayload to types.ts**

Append after `AcceptQuoteResponse` at the end of `client/src/features/quotes/types.ts`:

```typescript
export interface UpdateClausesPayload {
  clauseIds: string[]
  customClausesText?: string
}
```

- [ ] **Step 2: Add updateQuoteClauses() to api.ts**

Add import of `UpdateClausesPayload` to the existing import at the top of `api.ts`:

```typescript
import type {
  QuoteListItem,
  Quote,
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  AcceptQuoteResponse,
  UpdateClausesPayload,   // ← add this
} from './types'
```

Then append the function at the end of `api.ts`:

```typescript
export async function updateQuoteClauses(id: string, payload: UpdateClausesPayload): Promise<Quote> {
  const { data } = await api.put<Quote>(`/quotes/${id}/clauses`, payload)
  return data
}
```

- [ ] **Step 3: Add useUpdateQuoteClauses() to hooks.ts**

Add import of `updateQuoteClauses` to the existing import at the top of `hooks.ts`:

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
  updateQuoteName,
  updateQuoteClauses,    // ← add this
} from './api'
```

Add import of `UpdateClausesPayload`:

```typescript
import type {
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  UpdateClausesPayload,   // ← add this
} from './types'
```

Append hook at the end of `hooks.ts`:

```typescript
export function useUpdateQuoteClauses() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateClausesPayload }) =>
      updateQuoteClauses(id, payload),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
    },
  })
}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p client/tsconfig.json
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/features/quotes/types.ts client/src/features/quotes/api.ts client/src/features/quotes/hooks.ts
git commit -m "feat(quotes): add updateQuoteClauses API and hook"
```

---

### Task 5: EditClausesModal component

**Files:**
- Create: `client/src/features/quotes/EditClausesModal.tsx`

- [ ] **Step 1: Create the component**

Create `client/src/features/quotes/EditClausesModal.tsx` with the following content:

```typescript
import { useState } from 'react'
import { useClauses } from '@/features/clauses/hooks'
import { useUpdateQuoteClauses } from './hooks'
import { useToast } from '@/stores/toastStore'
import type { Quote } from './types'

interface Props {
  quote: Quote
  onClose: () => void
}

export function EditClausesModal({ quote, onClose }: Props) {
  const { data: clauses } = useClauses()
  const updateMutation = useUpdateQuoteClauses()
  const toast = useToast()

  const [selectedIds, setSelectedIds] = useState<string[]>(
    quote.selectedClauses.map((sc) => sc.clause.id),
  )
  const [customText, setCustomText] = useState(quote.customClausesText ?? '')

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  async function handleSave() {
    await updateMutation.mutateAsync(
      { id: quote.id, payload: { clauseIds: selectedIds, customClausesText: customText.trim() || undefined } },
      {
        onSuccess: () => { toast.success('Cláusulas atualizadas.'); onClose() },
        onError: () => toast.error('Erro ao atualizar cláusulas.'),
      },
    )
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
      onClick={(e) => { if (e.target === e.currentTarget && !updateMutation.isPending) onClose() }}
    >
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: 'var(--space-3)', width: '100%', maxWidth: 560, maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Editar cláusulas</h2>

        <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!clauses || clauses.length === 0 ? (
            <p style={{ color: 'var(--color-neutral-500)', fontSize: '0.875rem' }}>Nenhuma cláusula cadastrada.</p>
          ) : (
            clauses.map((clause) => (
              <label
                key={clause.id}
                style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', padding: '8px 10px', borderRadius: 6, border: `1px solid ${selectedIds.includes(clause.id) ? 'var(--color-primary)' : 'var(--color-neutral-300)'}`, background: selectedIds.includes(clause.id) ? 'var(--color-primary-bg)' : 'transparent' }}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(clause.id)}
                  onChange={() => toggle(clause.id)}
                  style={{ marginTop: 3, flexShrink: 0 }}
                />
                <div>
                  <strong style={{ fontSize: '0.875rem' }}>{clause.order}. {clause.title}</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--color-neutral-600)', lineHeight: 1.4 }}>
                    {clause.body.length > 120 ? `${clause.body.slice(0, 120)}…` : clause.body}
                  </p>
                </div>
              </label>
            ))
          )}

          <div style={{ marginTop: 4 }}>
            <label style={{ fontSize: '0.875rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Disposições adicionais
            </label>
            <textarea
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              rows={4}
              placeholder="Texto livre de condições adicionais..."
              style={{ width: '100%', resize: 'vertical', padding: 8, borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.875rem', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4, borderTop: '1px solid var(--color-neutral-200)' }}>
          <button
            onClick={onClose}
            disabled={updateMutation.isPending}
            style={{ padding: '6px 16px', borderRadius: 4, border: '1px solid var(--color-neutral-300)', background: 'none', cursor: 'pointer', fontSize: '0.875rem' }}
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={updateMutation.isPending}
            style={{ padding: '6px 16px', borderRadius: 4, border: 'none', background: 'var(--color-primary)', color: 'var(--color-surface)', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, opacity: updateMutation.isPending ? 0.6 : 1 }}
          >
            {updateMutation.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p client/tsconfig.json
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add client/src/features/quotes/EditClausesModal.tsx
git commit -m "feat(quotes): add EditClausesModal for clause selection editing"
```

---

### Task 6: QuoteDetailPage — clauses section

**Files:**
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 1: Add state and import**

At the top of `QuoteDetailPage.tsx`, add the import of `EditClausesModal`:

```typescript
import { EditClausesModal } from './EditClausesModal'
```

Inside `QuoteDetailPage()`, after the existing `useState` declarations, add:

```typescript
const [showEditClauses, setShowEditClauses] = useState(false)
const [clausesExpanded, setClausesExpanded] = useState(false)
```

- [ ] **Step 2: Add clauses card JSX**

In the return JSX of `QuoteDetailPage`, insert the clauses section **between** the version history block and the sale info block (between `{/* Sale info */}` and the closing of the version history block). The insertion point is right after line ~300 (the closing `</div>` of version history section), before `{/* Sale info */}`.

Add this block:

```tsx
{/* Clauses */}
<div style={{ marginTop: 'var(--space-3)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
  <div
    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-2) var(--space-2)', background: 'var(--color-primary-bg)', cursor: 'pointer' }}
    onClick={() => setClausesExpanded((v) => !v)}
  >
    <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--color-primary)' }}>
      Cláusulas {quote.selectedClauses.length > 0 ? `(${quote.selectedClauses.length})` : ''}
    </span>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
        <button
          onClick={(e) => { e.stopPropagation(); setShowEditClauses(true) }}
          style={{ fontSize: '0.8rem', padding: '3px 10px', borderRadius: 4, border: '1px solid var(--color-primary)', background: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}
        >
          Editar
        </button>
      )}
      <span style={{ fontSize: '0.8rem', color: 'var(--color-neutral-500)', userSelect: 'none' }}>
        {clausesExpanded ? '▲' : '▼'}
      </span>
    </div>
  </div>

  {clausesExpanded && (
    <div style={{ padding: 'var(--space-2)', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {quote.selectedClauses.length === 0 && !quote.customClausesText && (
        <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)', margin: 0 }}>
          Nenhuma cláusula selecionada.
        </p>
      )}
      {[...quote.selectedClauses]
        .sort((a, b) => a.clause.order - b.clause.order)
        .map((sc) => (
          <div key={sc.id}>
            <p style={{ margin: '0 0 2px', fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
              {sc.clause.order}. {sc.clause.title}
            </p>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-neutral-600)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {sc.clause.body}
            </p>
          </div>
        ))}
      {quote.customClausesText && (
        <div style={{ borderTop: '1px solid var(--color-neutral-200)', paddingTop: 10 }}>
          <p style={{ margin: '0 0 4px', fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
            Disposições adicionais
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-neutral-600)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
            {quote.customClausesText}
          </p>
        </div>
      )}
    </div>
  )}
</div>
```

- [ ] **Step 3: Add EditClausesModal render**

Before the closing `</div>` of the main return (near the end of the component), add:

```tsx
{showEditClauses && (
  <EditClausesModal
    quote={quote}
    onClose={() => setShowEditClauses(false)}
  />
)}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit -p client/tsconfig.json
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(quotes): add collapsible clauses card with edit modal to QuoteDetailPage"
```

---

## Manual Testing Checklist

After all tasks are complete:

- [ ] Create a quote with clauses selected → confirm they appear in the clauses card on the detail page
- [ ] Expand the clauses card → each clause shows title + full body text
- [ ] Click "Editar" → modal opens with correct clauses pre-checked
- [ ] Deselect a clause, add another → click Salvar → card updates without page reload
- [ ] Add text to "Disposições adicionais" → appears in card as a separate section
- [ ] Download PDF → selected clauses and custom text appear in the PDF
- [ ] Test as SALES role: "Editar" button visible, save works
- [ ] Test as non-admin/non-sales user: "Editar" button not shown (card is read-only)
