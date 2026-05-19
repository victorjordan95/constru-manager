# Product Growth Features — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement three high-impact, low-effort growth features: margin display per quote (A2), WhatsApp share button (B2), and an enhanced "Saúde do Negócio" dashboard (A1).

**Architecture:** A2 and B2 are small changes — A2 adds `basePrice` to the existing quote detail query and renders a margin card inline, B2 is a pure frontend button with no backend changes. A1 extends the finance service with an upcoming-installments endpoint and enriches the existing DashboardPage with finance KPI cards for ADMIN/FINANCE roles.

**Tech Stack:** Node.js/Express + Prisma (backend), React + TanStack Query (frontend), TypeScript, Vitest/supertest (tests), SCSS modules (styles)

**Spec:** `docs/superpowers/specs/2026-05-19-product-growth-features-design.md`

---

## File Map

| File | Action | Purpose |
|------|--------|---------|
| `server/src/features/quotes/quotes.service.ts` | Modify | Add `basePrice` to product select in `quoteItemInclude` |
| `client/src/features/quotes/types.ts` | Modify | Add `basePrice` to `QuoteItem.product` |
| `client/src/pages/DashboardPage.tsx` | Modify | Add margin card to QuoteDetailPage + WhatsApp button |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Modify | Add `MarginCard` + WhatsApp share button |
| `server/src/features/finance/finance.service.ts` | Modify | Add `getUpcomingInstallments` function |
| `server/src/features/finance/finance.controller.ts` | Modify | Add `handleGetUpcoming` handler |
| `server/src/features/finance/finance.routes.ts` | Modify | Register `GET /upcoming` route |
| `client/src/features/finance/types.ts` | Modify | Add `UpcomingInstallment` interface |
| `client/src/features/finance/api.ts` | Modify | Add `getUpcomingInstallments` function |
| `client/src/features/finance/hooks.ts` | Modify | Add `useUpcomingInstallments` hook |
| `client/src/pages/DashboardPage.tsx` | Modify | Add finance KPI cards (overdue + upcoming) for ADMIN/FINANCE |
| `server/src/features/finance/finance.routes.test.ts` | Modify | Add test for `GET /finance/upcoming` |
| `server/src/features/quotes/quotes.routes.test.ts` | Modify | Assert `basePrice` present in quote detail response |

---

## Task 1: Expose `basePrice` in quote item response (backend)

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`
- Modify: `server/src/features/quotes/quotes.routes.test.ts`

- [ ] **Step 1.1: Write failing test**

Open `server/src/features/quotes/quotes.routes.test.ts`. Find the existing test that does `GET /quotes/:id` and add an assertion for `basePrice`. Scroll to the test block for `GET /quotes/:id` and add inside it:

```typescript
it('includes basePrice on product items in active version', async () => {
  const res = await request(app)
    .get(`/quotes/${createdQuoteIds[0]}`)
    .set('Authorization', `Bearer ${adminToken}`)
  expect(res.status).toBe(200)
  const items = res.body.activeVersion?.items ?? []
  const productItem = items.find((i: { product: unknown }) => i.product !== null)
  if (productItem) {
    expect(typeof productItem.product.basePrice).toBe('number')
  }
})
```

- [ ] **Step 1.2: Run test to verify it fails**

```bash
cd server && npx vitest run src/features/quotes/quotes.routes.test.ts --reporter=verbose 2>&1 | tail -20
```

Expected: test fails with `expect(received).toBe(expected)` — `basePrice` is undefined.

- [ ] **Step 1.3: Add `basePrice` to the product select**

In `server/src/features/quotes/quotes.service.ts`, find `quoteItemInclude` (around line 32):

```typescript
const quoteItemInclude = {
  product: { select: { id: true, name: true, unit: true } },
  kit: { select: { id: true, name: true } },
} as const
```

Change to:

```typescript
const quoteItemInclude = {
  product: { select: { id: true, name: true, unit: true, basePrice: true } },
  kit: { select: { id: true, name: true } },
} as const
```

- [ ] **Step 1.4: Run test to verify it passes**

```bash
cd server && npx vitest run src/features/quotes/quotes.routes.test.ts --reporter=verbose 2>&1 | tail -20
```

Expected: all tests pass.

- [ ] **Step 1.5: Commit**

```bash
git add server/src/features/quotes/quotes.service.ts server/src/features/quotes/quotes.routes.test.ts
git commit -m "feat(quotes): expose basePrice on product items in quote detail response"
```

---

## Task 2: Add `basePrice` to frontend types + render `MarginCard`

**Files:**
- Modify: `client/src/features/quotes/types.ts`
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 2.1: Update `QuoteItem.product` type**

In `client/src/features/quotes/types.ts`, find:

```typescript
export interface QuoteItem {
  id: string
  quantity: number
  unitPrice: number
  lineTotal: number
  productId: string | null
  kitId: string | null
  product: { id: string; name: string; unit: string | null } | null
  kit: { id: string; name: string } | null
}
```

Change the `product` field:

```typescript
  product: { id: string; name: string; unit: string | null; basePrice: number } | null
```

- [ ] **Step 2.2: Add `MarginCard` to `QuoteDetailPage`**

In `client/src/features/quotes/QuoteDetailPage.tsx`, add the following pure function before the closing of the file (after the existing helper functions, or at the bottom of the file):

```tsx
function computeMargin(version: QuoteVersion) {
  const allItems =
    version.sections.length > 0
      ? version.sections.flatMap((s) => s.items)
      : version.items
  const totalLaborCost =
    version.sections.length > 0
      ? version.sections.reduce((s, sec) => s + sec.laborCost, 0)
      : version.laborCost
  const hasKitItems = allItems.some((item) => item.kitId !== null)
  const productItems = allItems.filter((item) => item.product !== null)
  const materialCost = productItems.reduce(
    (s, item) => s + item.product!.basePrice * item.quantity,
    0,
  )
  const grossMargin = version.total - materialCost - totalLaborCost
  const marginPercent = version.total > 0 ? (grossMargin / version.total) * 100 : 0
  return { materialCost, totalLaborCost, grossMargin, marginPercent, hasKitItems }
}

function MarginCard({ version }: { version: QuoteVersion }) {
  const { materialCost, totalLaborCost, grossMargin, marginPercent, hasKitItems } =
    computeMargin(version)
  const color =
    marginPercent >= 20
      ? 'var(--color-success)'
      : marginPercent >= 10
        ? 'var(--color-warning)'
        : 'var(--color-danger)'
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-neutral-300)',
        borderRadius: 10,
        padding: '20px 24px',
        marginTop: 'var(--space-3)',
      }}
    >
      <h2
        style={{
          fontSize: '0.875rem',
          fontWeight: 700,
          color: 'var(--color-neutral-500)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: 16,
        }}
      >
        Margem do Orçamento
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.9rem' }}>
        <MarginRow label="Valor total" value={version.total} />
        <MarginRow label="(-) Custo dos materiais" value={-materialCost} />
        <MarginRow label="(-) Mão de obra" value={-totalLaborCost} />
        <div
          style={{
            borderTop: '1px solid var(--color-neutral-300)',
            paddingTop: 8,
            marginTop: 4,
            display: 'flex',
            justifyContent: 'space-between',
            fontWeight: 700,
          }}
        >
          <span>(=) Margem bruta</span>
          <span style={{ color }}>
            {formatCurrency(grossMargin)} ({marginPercent.toFixed(1)}%)
          </span>
        </div>
      </div>
      {hasKitItems && (
        <p
          style={{
            fontSize: '0.75rem',
            color: 'var(--color-neutral-500)',
            marginTop: 8,
          }}
        >
          * Kits não incluídos no custo de materiais.
        </p>
      )}
    </div>
  )
}

function MarginRow({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span style={{ color: 'var(--color-neutral-600)' }}>{label}</span>
      <span>{formatCurrency(value)}</span>
    </div>
  )
}
```

- [ ] **Step 2.3: Render `MarginCard` in `QuoteDetailPage`**

Inside the `QuoteDetailPage` return, find the section where the active version details are rendered. Add `<MarginCard>` after the clauses card (or at the end of the version detail area), wrapped in a condition:

```tsx
{quote.activeVersion && <MarginCard version={quote.activeVersion} />}
```

Place this just before the closing `</div>` of the main container (after the clauses collapsible card).

- [ ] **Step 2.4: Verify in dev server**

```bash
cd client && npm run dev
```

Open a quote with product items. Verify the "Margem do Orçamento" card renders with correct values and semáforo color. Test with a quote that has high margin (green), medium (yellow), and low (red).

- [ ] **Step 2.5: Commit**

```bash
git add client/src/features/quotes/types.ts client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(quotes): add margin card to quote detail page"
```

---

## Task 3: WhatsApp share button on quote detail

**Files:**
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 3.1: Add `handleShareWhatsApp` function**

Inside `QuoteDetailPage` (before the `return`), add:

```typescript
function handleShareWhatsApp() {
  const title = quote.name ?? quote.client.name
  const message =
    `Olá ${quote.client.name}, segue o orçamento ` +
    `"${title}" (nº ${quote.quoteNumber}). ` +
    `Em breve você receberá o PDF por aqui.`
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank')
}
```

- [ ] **Step 3.2: Add share button next to PDF download button**

Find the existing `handleDownloadPDF` button in the QuoteDetailPage JSX. It looks roughly like:

```tsx
<button onClick={handleDownloadPDF} ...>Baixar PDF</button>
```

Add the WhatsApp button immediately after it (same container):

```tsx
<button
  onClick={handleShareWhatsApp}
  style={{
    padding: '8px 16px',
    background: '#25D366',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    fontWeight: 600,
    cursor: 'pointer',
    fontSize: '0.875rem',
  }}
>
  Enviar pelo WhatsApp
</button>
```

- [ ] **Step 3.3: Verify in dev server**

Click "Enviar pelo WhatsApp" on a quote. Verify that `wa.me` opens in a new tab with the correct pre-filled message containing the client name, quote name, and number.

- [ ] **Step 3.4: Commit**

```bash
git add client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(quotes): add WhatsApp share button to quote detail"
```

---

## Task 4: Backend — `GET /finance/upcoming` endpoint

**Files:**
- Modify: `server/src/features/finance/finance.service.ts`
- Modify: `server/src/features/finance/finance.controller.ts`
- Modify: `server/src/features/finance/finance.routes.ts`
- Modify: `server/src/features/finance/finance.routes.test.ts`

- [ ] **Step 4.1: Write failing test**

Open `server/src/features/finance/finance.routes.test.ts`. At the end of the existing test suite (before the last `}`) add:

```typescript
describe('GET /finance/upcoming', () => {
  it('returns 200 with array for ADMIN', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it('returns 200 with array for FINANCE', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${financeToken}`)
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .get('/finance/upcoming')
      .set('Authorization', `Bearer ${salesToken}`)
    expect(res.status).toBe(403)
  })
})
```

- [ ] **Step 4.2: Run tests to verify they fail**

```bash
cd server && npx vitest run src/features/finance/finance.routes.test.ts --reporter=verbose 2>&1 | tail -20
```

Expected: 3 new tests fail with 404.

- [ ] **Step 4.3: Add `getUpcomingInstallments` to service**

In `server/src/features/finance/finance.service.ts`, add after `getOverdueInstallments`:

```typescript
// ─── Upcoming installments ────────────────────────────────────────────────────

export async function getUpcomingInstallments(organizationId: string) {
  const now = new Date();
  const in15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

  const installments = await prisma.installment.findMany({
    where: {
      status: 'PENDING',
      dueDate: { gte: now, lte: in15Days },
      sale: { quote: { organizationId } },
    },
    include: {
      sale: { include: { quote: { include: { client: { select: { name: true } } } } } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return installments.map((inst) => ({
    id: inst.id,
    clientName: inst.sale.quote.client.name,
    amount: inst.amount,
    dueDate: inst.dueDate.toISOString().slice(0, 10),
    daysUntilDue: Math.ceil((inst.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
  }));
}
```

- [ ] **Step 4.4: Add handler to controller**

In `server/src/features/finance/finance.controller.ts`, add the import and handler:

Add to the import at the top:
```typescript
import {
  getOpeningBalance,
  updateOpeningBalance,
  getFinanceSummary,
  payInstallment,
  payExpenseLog,
  getCashflow,
  getOverdueInstallments,
  getUpcomingInstallments,
  getDRE,
} from './finance.service';
```

Add handler at the bottom of the file:
```typescript
export async function handleGetUpcoming(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user;
    const data = await getUpcomingInstallments(organizationId!);
    res.json(data);
  } catch (err) { next(err); }
}
```

- [ ] **Step 4.5: Register route**

In `server/src/features/finance/finance.routes.ts`:

Add to the import:
```typescript
import {
  handleGetBalance,
  handleUpdateBalance,
  handleGetSummary,
  handlePayInstallment,
  handlePayExpenseLog,
  handleGetCashflow,
  handleGetOverdue,
  handleGetUpcoming,
  handleGetDRE,
} from './finance.controller';
```

Add route after `handleGetOverdue`:
```typescript
financeRouter.get('/upcoming', handleGetUpcoming);
```

- [ ] **Step 4.6: Run tests to verify they pass**

```bash
cd server && npx vitest run src/features/finance/finance.routes.test.ts --reporter=verbose 2>&1 | tail -20
```

Expected: all tests pass including the 3 new ones.

- [ ] **Step 4.7: Commit**

```bash
git add server/src/features/finance/finance.service.ts server/src/features/finance/finance.controller.ts server/src/features/finance/finance.routes.ts server/src/features/finance/finance.routes.test.ts
git commit -m "feat(finance): add GET /finance/upcoming — installments due in next 15 days"
```

---

## Task 5: Frontend — wire `upcoming` hook + enhance DashboardPage

**Files:**
- Modify: `client/src/features/finance/types.ts`
- Modify: `client/src/features/finance/api.ts`
- Modify: `client/src/features/finance/hooks.ts`
- Modify: `client/src/pages/DashboardPage.tsx`

- [ ] **Step 5.1: Add `UpcomingInstallment` type**

In `client/src/features/finance/types.ts`, add after `OverdueInstallment`:

```typescript
export interface UpcomingInstallment {
  id: string;
  clientName: string;
  amount: number;
  dueDate: string;
  daysUntilDue: number;
}
```

- [ ] **Step 5.2: Add `getUpcomingInstallments` to api**

In `client/src/features/finance/api.ts`, add the import and function:

Add `UpcomingInstallment` to the import:
```typescript
import type { FinanceSummary, CashflowMonth, OverdueInstallment, UpcomingInstallment, DREResponse } from './types';
```

Add after `getOverdueInstallments`:
```typescript
export async function getUpcomingInstallments(): Promise<UpcomingInstallment[]> {
  const { data } = await api.get<UpcomingInstallment[]>('/finance/upcoming');
  return data;
}
```

- [ ] **Step 5.3: Add `useUpcomingInstallments` hook**

In `client/src/features/finance/hooks.ts`, add the import and hook:

Add `getUpcomingInstallments` to the import:
```typescript
import {
  getFinanceSummary,
  updateBalance,
  payInstallment,
  payExpenseLog,
  getCashflow,
  getOverdueInstallments,
  getUpcomingInstallments,
  getDRE,
} from './api';
```

Add after `useOverdueInstallments`:
```typescript
export function useUpcomingInstallments() {
  return useQuery({
    queryKey: ['finance', 'upcoming'],
    queryFn: getUpcomingInstallments,
  });
}
```

- [ ] **Step 5.4: Enhance `DashboardPage` with finance KPI cards**

In `client/src/pages/DashboardPage.tsx`, replace the entire file content with the enhanced version below. Key changes: import `useAuthStore`, `useOverdueInstallments`, `useUpcomingInstallments`, and `formatCurrency`; add two conditional KPI cards + an upcoming installments table for ADMIN/FINANCE.

```tsx
import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuotes } from '@/features/quotes/hooks'
import { useOverdueInstallments, useUpcomingInstallments } from '@/features/finance/hooks'
import { STATUS_LABEL, STATUS_COLOR } from '@/features/quotes/statusLabels'
import { formatCurrency } from '@/lib/format'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useAuthStore } from '@/stores/authStore'

export function DashboardPage() {
  usePageTitle('Painel')
  const { user } = useAuthStore()
  const canSeeFinance = user?.role === 'ADMIN' || user?.role === 'FINANCE'

  const { data: quotes, isLoading } = useQuotes()
  const { data: overdue } = useOverdueInstallments()
  const { data: upcoming } = useUpcomingInstallments()

  const stats = useMemo(() => {
    if (!quotes) return null
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const pending = quotes.filter((q) => q.status === 'PENDING_REVIEW')
    const acceptedThisMonth = quotes.filter(
      (q) => q.status === 'ACCEPTED' && new Date(q.updatedAt ?? q.createdAt) >= startOfMonth,
    )
    const revenueThisMonth = acceptedThisMonth.reduce(
      (sum, q) => sum + (q.activeVersion?.total ?? 0), 0,
    )
    const totalRevenue = quotes
      .filter((q) => q.status === 'ACCEPTED')
      .reduce((sum, q) => sum + (q.activeVersion?.total ?? 0), 0)

    const byStatus = {
      PENDING_REVIEW: quotes.filter((q) => q.status === 'PENDING_REVIEW').length,
      ACCEPTED:       quotes.filter((q) => q.status === 'ACCEPTED').length,
      REJECTED:       quotes.filter((q) => q.status === 'REJECTED').length,
      NO_RESPONSE:    quotes.filter((q) => q.status === 'NO_RESPONSE').length,
    }

    const recent = [...quotes]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)

    return { pending, acceptedThisMonth, revenueThisMonth, totalRevenue, byStatus, recent }
  }, [quotes])

  const overdueTotal = useMemo(
    () => (overdue ?? []).reduce((s, i) => s + i.amount, 0),
    [overdue],
  )
  const upcomingTotal = useMemo(
    () => (upcoming ?? []).reduce((s, i) => s + i.amount, 0),
    [upcoming],
  )

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (!stats) return null

  return (
    <div style={{ maxWidth: 960 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Painel</h1>

      {/* KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 16, marginBottom: 'var(--space-4)' }}>
        <KpiCard label="Em aberto" value={String(stats.pending.length)} sub="orçamentos aguardando" color="var(--color-warning)" />
        <KpiCard label="Aprovados este mês" value={String(stats.acceptedThisMonth.length)} sub="orçamentos aceitos" color="var(--color-success)" />
        <KpiCard label="Receita este mês" value={formatCurrency(stats.revenueThisMonth)} sub="de orçamentos aceitos" color="var(--color-primary)" />
        <KpiCard label="Receita total" value={formatCurrency(stats.totalRevenue)} sub="todos os tempos" color="var(--color-neutral-600)" />
        {canSeeFinance && (
          <KpiCard
            label="Inadimplência"
            value={formatCurrency(overdueTotal)}
            sub={`${overdue?.length ?? 0} parcela(s) vencida(s)`}
            color={overdueTotal > 0 ? 'var(--color-danger)' : 'var(--color-success)'}
          />
        )}
        {canSeeFinance && (
          <KpiCard
            label="Próximos 15 dias"
            value={formatCurrency(upcomingTotal)}
            sub={`${upcoming?.length ?? 0} parcela(s) a vencer`}
            color="var(--color-primary)"
          />
        )}
      </div>

      {/* Status breakdown + Recent */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20, alignItems: 'start' }}>
        {/* Status breakdown */}
        <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', padding: '20px 24px' }}>
          <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 16 }}>Por Status</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(Object.entries(stats.byStatus) as [keyof typeof stats.byStatus, number][]).map(([status, count]) => {
              const c = STATUS_COLOR[status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
              return (
                <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ background: c.bg, color: c.text, padding: '2px 10px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600 }}>
                    {STATUS_LABEL[status] ?? status}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-neutral-800)' }}>{count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Recent quotes */}
        <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-neutral-200)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Orçamentos Recentes</h2>
            <Link to="/quotes" style={{ fontSize: '0.8rem', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>Ver todos →</Link>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {stats.recent.map((q) => {
                const c = STATUS_COLOR[q.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
                return (
                  <tr key={q.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-100)' }}>
                    <td style={{ padding: '10px 20px' }}>
                      <Link to="/quotes/$id" params={{ id: q.id }} style={{ color: 'var(--color-neutral-900)', textDecoration: 'none', fontWeight: 500, fontSize: '0.875rem' }}>
                        {q.name ?? q.client.name}
                      </Link>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)', marginTop: 2 }}>#{q.quoteNumber}</div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ background: c.bg, color: c.text, padding: '2px 8px', borderRadius: 10, fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {STATUS_LABEL[q.status] ?? q.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 20px', textAlign: 'right', fontWeight: 600, fontSize: '0.875rem' }}>
                      {q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}
                    </td>
                    <td style={{ padding: '10px 20px', color: 'var(--color-neutral-500)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {new Date(q.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upcoming installments table — ADMIN/FINANCE only */}
      {canSeeFinance && upcoming && upcoming.length > 0 && (
        <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', overflow: 'hidden', marginTop: 20 }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-neutral-200)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Próximos Vencimentos (15 dias)</h2>
            <Link to="/finance" style={{ fontSize: '0.8rem', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>Ver financeiro →</Link>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {upcoming.map((inst) => (
                <tr key={inst.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-100)' }}>
                  <td style={{ padding: '10px 20px', fontWeight: 500, fontSize: '0.875rem' }}>{inst.clientName}</td>
                  <td style={{ padding: '10px 20px', color: 'var(--color-neutral-500)', fontSize: '0.8rem' }}>
                    {new Date(inst.dueDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {inst.daysUntilDue <= 3 && (
                      <span style={{ marginLeft: 6, background: 'var(--color-warning-bg)', color: 'var(--color-warning)', padding: '1px 6px', borderRadius: 8, fontSize: '0.7rem', fontWeight: 600 }}>
                        {inst.daysUntilDue === 0 ? 'hoje' : `${inst.daysUntilDue}d`}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px 20px', textAlign: 'right', fontWeight: 600, fontSize: '0.875rem' }}>
                    {formatCurrency(inst.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function KpiCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', padding: '20px 22px' }}>
      <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>{label}</p>
      <p style={{ fontSize: '1.6rem', fontWeight: 800, color, lineHeight: 1, marginBottom: 4 }}>{value}</p>
      <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>{sub}</p>
    </div>
  )
}
```

- [ ] **Step 5.5: Verify in dev server**

```bash
cd client && npm run dev
```

Log in as ADMIN and verify:
- Dashboard shows 6 KPI cards (including "Inadimplência" and "Próximos 15 dias")
- Upcoming installments table renders below recent quotes when there are upcoming installments
- Log in as SALES and verify only 4 KPI cards show (finance cards are hidden)

- [ ] **Step 5.6: Run full backend test suite**

```bash
cd server && npx vitest run --reporter=verbose 2>&1 | tail -30
```

Expected: all tests pass.

- [ ] **Step 5.7: Commit**

```bash
git add client/src/features/finance/types.ts client/src/features/finance/api.ts client/src/features/finance/hooks.ts client/src/pages/DashboardPage.tsx
git commit -m "feat(dashboard): add finance KPI cards — overdue, upcoming installments"
```

---

## Done

All three growth features are now implemented:
- **A2** — Margem bruta automática por orçamento (verde/amarelo/vermelho)
- **B2** — Botão "Enviar pelo WhatsApp" no detalhe do orçamento
- **A1** — Dashboard com inadimplência e próximos vencimentos (ADMIN/FINANCE)

Remaining features from the growth spec (A3, A4, B1, B3, B4) are documented in `docs/superpowers/specs/2026-05-19-product-growth-features-design.md` for future iterations.
