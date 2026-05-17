# Stock Deduction on Quote Approval — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a quote is accepted, decrement stock for all products (including those inside kits), create StockMovement records, and return stock warnings to the frontend for display.

**Architecture:** All deduction happens inside the existing `$transaction` in `acceptQuote`. The controller passes `{ quote, stockWarnings }` to the client. The frontend shows a dismissible banner listing products that need restocking.

**Tech Stack:** Node.js/Express, Prisma (PostgreSQL), React, TanStack Query, TypeScript

---

## File Map

| File | Change |
|------|--------|
| `server/src/features/quotes/quotes.service.ts` | Modify `acceptQuote` — expand kit items, deduct stock, create movements, return warnings |
| `server/src/features/quotes/quotes.controller.ts` | Modify `handleAcceptQuote` — return `{ quote, stockWarnings }` |
| `server/src/features/quotes/quotes.routes.test.ts` | Add StockMovement cleanup; fix existing accept tests for new response shape; add stock deduction tests |
| `client/src/features/quotes/types.ts` | Add `StockWarning`, `AcceptQuoteResponse` |
| `client/src/features/quotes/api.ts` | Change `acceptQuote` return type to `AcceptQuoteResponse` |
| `client/src/features/quotes/hooks.ts` | Also invalidate `['products']` on accept |
| `client/src/features/quotes/AcceptQuoteModal.tsx` | Add `onAccepted(warnings)` prop; call it on success instead of `onClose` |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Add `stockWarnings` state; pass `onAccepted` to modal; render dismissible banner |

---

## Task 1: Modify `acceptQuote` to deduct stock inside the transaction

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`

- [ ] **Step 1: Replace the `acceptQuote` function**

Replace the entire `acceptQuote` function (lines 285–324) with:

```ts
export async function acceptQuote(id: string, organizationId: string, data: AcceptQuoteInput) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId },
    include: {
      activeVersion: {
        include: {
          items: {
            include: {
              kit: { include: { items: { include: { product: { select: { id: true, name: true } } } } } },
              product: { select: { id: true, name: true } },
            },
          },
        },
      },
      sale: true,
    },
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  if (quote.status === 'ACCEPTED') return { error: 'ALREADY_ACCEPTED' as const }
  if (!quote.activeVersion) return { error: 'NO_ACTIVE_VERSION' as const }

  const total = quote.activeVersion.total

  // Build map of productId → { totalQty, name } across all items (direct + kit-expanded)
  const productQtyMap = new Map<string, { qty: number; name: string }>()
  for (const item of quote.activeVersion.items) {
    if (item.productId && item.product) {
      const prev = productQtyMap.get(item.productId)
      productQtyMap.set(item.productId, {
        qty: (prev?.qty ?? 0) + item.quantity,
        name: item.product.name,
      })
    } else if (item.kitId && item.kit) {
      for (const kitItem of item.kit.items) {
        const prev = productQtyMap.get(kitItem.productId)
        productQtyMap.set(kitItem.productId, {
          qty: (prev?.qty ?? 0) + kitItem.quantity * item.quantity,
          name: kitItem.product?.name ?? kitItem.productId,
        })
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.sale.create({
      data: {
        quoteId: id,
        paymentType: data.paymentType,
        downPayment: data.downPayment,
        total,
        ...(data.installments && data.installments.length > 0
          ? {
              installments: {
                create: data.installments.map((inst) => ({
                  dueDate: new Date(inst.dueDate),
                  amount: inst.amount,
                })),
              },
            }
          : {}),
      },
    })
    await tx.quote.update({ where: { id }, data: { status: 'ACCEPTED' } })

    for (const [productId, { qty }] of productQtyMap) {
      await tx.product.update({
        where: { id: productId },
        data: { stockQty: { decrement: qty } },
      })
      await tx.stockMovement.create({
        data: {
          productId,
          type: 'OUTFLOW',
          quantity: qty,
          reason: `Aprovação do orçamento ${id}`,
        },
      })
    }
  })

  const updatedQuote = await prisma.quote.findUnique({
    where: { id },
    include: quoteDetailInclude,
  })

  // Build warnings for products whose stock is now negative or below minStock
  const stockWarnings: StockWarning[] = []
  if (productQtyMap.size > 0) {
    const updatedProducts = await prisma.product.findMany({
      where: { id: { in: [...productQtyMap.keys()] } },
      select: { id: true, name: true, stockQty: true, minStock: true },
    })
    for (const p of updatedProducts) {
      if (p.stockQty < 0 || (p.minStock !== null && p.stockQty < p.minStock)) {
        stockWarnings.push({
          productId: p.id,
          productName: p.name,
          stockQty: p.stockQty,
          minStock: p.minStock,
        })
      }
    }
  }

  return { quote: updatedQuote, stockWarnings }
}
```

- [ ] **Step 2: Add the `StockWarning` type and export at the top of `quotes.service.ts` (after the imports)**

```ts
export type StockWarning = {
  productId: string
  productName: string
  stockQty: number
  minStock: number | null
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors

---

## Task 2: Update the controller to return `{ quote, stockWarnings }`

**Files:**
- Modify: `server/src/features/quotes/quotes.controller.ts`

- [ ] **Step 1: Replace the success branch in `handleAcceptQuote`**

Find this line (~line 95):
```ts
    res.json(result.quote)
```

Replace with:
```ts
    res.json({ quote: result.quote, stockWarnings: result.stockWarnings })
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors

---

## Task 3: Update route tests — fix existing accept tests + add stock deduction tests

**Files:**
- Modify: `server/src/features/quotes/quotes.routes.test.ts`

- [ ] **Step 1: Add StockMovement cleanup to `afterAll`**

In the `afterAll` block, before `await prisma.product.delete({ where: { id: productId } })`, add:

```ts
  await prisma.stockMovement.deleteMany({ where: { productId } })
```

- [ ] **Step 2: Fix existing accept tests — they now get `res.body.quote.*` instead of `res.body.*`**

In the `POST /quotes/:id/accept` describe block, replace the two successful accept test bodies:

```ts
  it('accepts with LUMP_SUM — status ACCEPTED, sale created, no installments', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM', downPayment: 5000 })
    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    // subtotal = 12000*2 = 24000; total = 24000 + 1000 = 25000
    expect(res.body.quote.sale.total).toBe(25000)
    expect(res.body.quote.sale.paymentType).toBe('LUMP_SUM')
    expect(res.body.quote.sale.downPayment).toBe(5000)
    expect(res.body.quote.sale.installments).toHaveLength(0)
    expect(Array.isArray(res.body.stockWarnings)).toBe(true)
  })

  it('accepts with INSTALLMENTS — status ACCEPTED, sale + installments created', async () => {
    const res = await request(app)
      .post(`/quotes/${installmentsQuoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        paymentType: 'INSTALLMENTS',
        downPayment: 0,
        installments: [
          { dueDate: '2026-05-01T00:00:00.000Z', amount: 6000 },
          { dueDate: '2026-06-01T00:00:00.000Z', amount: 6000 },
        ],
      })
    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.quote.sale.paymentType).toBe('INSTALLMENTS')
    expect(res.body.quote.sale.installments).toHaveLength(2)
    expect(res.body.quote.sale.installments[0].amount).toBe(6000)
    expect(res.body.quote.sale.installments[0].status).toBe('PENDING')
    expect(Array.isArray(res.body.stockWarnings)).toBe(true)
  })
```

- [ ] **Step 3: Add stock deduction tests at the end of the `POST /quotes/:id/accept` describe block**

```ts
  it('deducts stockQty for direct product items when accepted', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} StockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 10,
        organizationId: testOrgId,
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId, items: [{ productId: localProduct.id, quantity: 3 }] })
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    const after = await prisma.product.findUnique({ where: { id: localProduct.id } })
    expect(after!.stockQty).toBe(7) // 10 - 3

    const movements = await prisma.stockMovement.findMany({ where: { productId: localProduct.id } })
    expect(movements).toHaveLength(1)
    expect(movements[0].type).toBe('OUTFLOW')
    expect(movements[0].quantity).toBe(3)
    expect(movements[0].reason).toContain(qId)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })

  it('deducts stockQty for kit items (kitItem.quantity × quoteItem.quantity) when accepted', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} KitStockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 20,
        organizationId: testOrgId,
      },
    })
    const localKit = await prisma.kit.create({
      data: {
        name: `${UNIQUE} LocalKit`,
        totalPrice: 30000,
        organizationId: testOrgId,
        items: { create: [{ productId: localProduct.id, quantity: 4 }] },
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId, items: [{ kitId: localKit.id, quantity: 2 }] })
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    // 4 (kitItem.quantity) × 2 (quoteItem.quantity) = 8 deducted; 20 - 8 = 12
    const after = await prisma.product.findUnique({ where: { id: localProduct.id } })
    expect(after!.stockQty).toBe(12)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.kitItem.deleteMany({ where: { kitId: localKit.id } })
    await prisma.kit.delete({ where: { id: localKit.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })

  it('returns stockWarnings when accepted and product stock goes negative', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} LowStockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 1,
        minStock: 5,
        organizationId: testOrgId,
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId, items: [{ productId: localProduct.id, quantity: 3 }] })
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    const res = await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.stockWarnings).toHaveLength(1)
    expect(res.body.stockWarnings[0].productId).toBe(localProduct.id)
    expect(res.body.stockWarnings[0].stockQty).toBe(-2) // 1 - 3
    expect(res.body.stockWarnings[0].minStock).toBe(5)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })
```

- [ ] **Step 4: Run the full test suite and confirm all pass**

```bash
cd server && npx jest --testPathPattern=quotes.routes --forceExit
```

Expected: all tests pass

- [ ] **Step 5: Commit**

```bash
git add server/src/features/quotes/quotes.service.ts \
        server/src/features/quotes/quotes.controller.ts \
        server/src/features/quotes/quotes.routes.test.ts
git commit -m "feat(quotes): deduct stock on acceptance, return stockWarnings"
```

---

## Task 4: Add frontend types

**Files:**
- Modify: `client/src/features/quotes/types.ts`

- [ ] **Step 1: Add `StockWarning` and `AcceptQuoteResponse` at the end of the types file**

```ts
export interface StockWarning {
  productId: string
  productName: string
  stockQty: number
  minStock: number | null
}

export interface AcceptQuoteResponse {
  quote: Quote
  stockWarnings: StockWarning[]
}
```

---

## Task 5: Update the API function and hook

**Files:**
- Modify: `client/src/features/quotes/api.ts`
- Modify: `client/src/features/quotes/hooks.ts`

- [ ] **Step 1: Update `api.ts` — change `acceptQuote` return type**

Import `AcceptQuoteResponse` at the top:

```ts
import type {
  QuoteListItem,
  Quote,
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  AcceptQuoteResponse,
} from './types'
```

Replace the `acceptQuote` function:

```ts
export async function acceptQuote(id: string, payload: AcceptQuotePayload): Promise<AcceptQuoteResponse> {
  const { data } = await api.post<AcceptQuoteResponse>(`/quotes/${id}/accept`, payload)
  return data
}
```

- [ ] **Step 2: Update `hooks.ts` — also invalidate `['products']` on accept**

Replace the `useAcceptQuote` hook:

```ts
export function useAcceptQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AcceptQuotePayload }) =>
      acceptQuote(id, payload),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: ['quotes', id] })
      void qc.invalidateQueries({ queryKey: ['quotes'] })
      void qc.invalidateQueries({ queryKey: ['products'] })
    },
  })
}
```

- [ ] **Step 3: Verify TypeScript compiles in client**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors

---

## Task 6: Update `AcceptQuoteModal` to surface warnings

**Files:**
- Modify: `client/src/features/quotes/AcceptQuoteModal.tsx`

- [ ] **Step 1: Add `StockWarning` import and `onAccepted` prop**

Update imports to include `StockWarning`:

```ts
import type { InstallmentPayload, StockWarning } from './types'
```

Update the `Props` interface:

```ts
interface Props {
  quoteId: string
  total: number
  onClose: () => void
  onAccepted: (warnings: StockWarning[]) => void
}
```

Update the destructured props:

```ts
export function AcceptQuoteModal({ quoteId, total, onClose, onAccepted }: Props) {
```

- [ ] **Step 2: Call `onAccepted` instead of `onClose` on success**

Replace:
```ts
      await acceptMutation.mutateAsync({
        id: quoteId,
        payload: {
          paymentType,
          downPayment: downPaymentCents,
          ...(installments && { installments }),
        },
      })
      onClose()
```

With:
```ts
      const result = await acceptMutation.mutateAsync({
        id: quoteId,
        payload: {
          paymentType,
          downPayment: downPaymentCents,
          ...(installments && { installments }),
        },
      })
      onAccepted(result.stockWarnings)
```

---

## Task 7: Add stock warning banner in `QuoteDetailPage`

**Files:**
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 1: Add imports and state**

Add `StockWarning` to the import from `./types`:

```ts
import type { QuoteVersion, StockWarning } from './types'
```

Add state inside `QuoteDetailPage` (after the existing `useState` calls):

```ts
const [stockWarnings, setStockWarnings] = useState<StockWarning[]>([])
```

- [ ] **Step 2: Pass `onAccepted` to `AcceptQuoteModal`**

Find the `<AcceptQuoteModal ...>` usage and add the prop:

```tsx
{showAcceptModal && quote.activeVersion && (
  <AcceptQuoteModal
    quoteId={quote.id}
    total={quote.activeVersion.total}
    onClose={() => setShowAcceptModal(false)}
    onAccepted={(warnings) => {
      setShowAcceptModal(false)
      setStockWarnings(warnings)
    }}
  />
)}
```

- [ ] **Step 3: Render the dismissible warning banner**

Add this block right below the main `<div style={{ maxWidth: 800 }}>` opening tag (before the Header comment):

```tsx
{stockWarnings.length > 0 && (
  <div
    style={{
      background: 'var(--color-warning-bg)',
      border: '1px solid var(--color-warning)',
      borderRadius: 8,
      padding: 'var(--space-2)',
      marginBottom: 'var(--space-3)',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div>
        <p style={{ fontWeight: 600, color: 'var(--color-warning)', marginBottom: 'var(--space-1)' }}>
          Atenção: reposição de estoque necessária
        </p>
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
                <td style={{ padding: '2px 8px', textAlign: 'right', fontWeight: 700, color: w.stockQty < 0 ? 'var(--color-danger)' : 'var(--color-warning)' }}>
                  {w.stockQty}
                </td>
                <td style={{ padding: '2px 8px', textAlign: 'right', color: 'var(--color-neutral-600)' }}>
                  {w.minStock ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={() => setStockWarnings([])}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--color-warning)',
          fontWeight: 700,
          fontSize: '1rem',
          marginLeft: 'var(--space-2)',
          flexShrink: 0,
        }}
        aria-label="Fechar aviso"
      >
        OK, entendi
      </button>
    </div>
  </div>
)}
```

- [ ] **Step 4: Verify TypeScript compiles in client**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors

- [ ] **Step 5: Commit**

```bash
git add client/src/features/quotes/types.ts \
        client/src/features/quotes/api.ts \
        client/src/features/quotes/hooks.ts \
        client/src/features/quotes/AcceptQuoteModal.tsx \
        client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(client): show stock warnings after quote acceptance"
```
