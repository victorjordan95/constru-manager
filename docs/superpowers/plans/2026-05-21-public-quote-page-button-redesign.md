# Public Quote Page + Button Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a public shareable quote page clients can access without login, enable simple online acceptance, and reorganize the quote detail buttons into two clearly separated zones.

**Architecture:** New `publicToken` on Quote enables a token-gated public route (`/p/quotes/:token`). A new `/public` Express router (no auth middleware) serves the GET+accept endpoints. The admin panel gains a `POST /quotes/:id/share` endpoint that lazily generates the token. Frontend button zone redesign is purely a `QuoteDetailPage` layout change.

**Tech Stack:** Prisma/PostgreSQL, Express, TypeScript, React, TanStack Router, TanStack Query, Axios, Zustand (toast)

---

## File Map

| File | Change |
|------|--------|
| `server/src/prisma/schema.prisma` | Add `CLIENT_ACCEPTED` to enum; add `publicToken` to Quote |
| `server/src/features/quotes/quotes.service.ts` | Add `shareQuote`; add `phone` to client select |
| `server/src/features/quotes/quotes.controller.ts` | Add `handleShareQuote` |
| `server/src/features/quotes/quotes.routes.ts` | Add `POST /:id/share` |
| `server/src/features/public/public.service.ts` | New: `getPublicQuote`, `clientAcceptQuote` |
| `server/src/features/public/public.controller.ts` | New: request handlers |
| `server/src/features/public/public.routes.ts` | New: `/public/quotes/:token` routes (no auth) |
| `server/src/app.ts` | Mount `/public` router |
| `client/src/features/quotes/types.ts` | Add `CLIENT_ACCEPTED`; add `phone` to client; add `publicToken` to Quote |
| `client/src/features/quotes/statusLabels.ts` | Add `CLIENT_ACCEPTED` label + color |
| `client/src/features/quotes/api.ts` | Add `shareQuote` |
| `client/src/features/quotes/hooks.ts` | Add `useShareQuote` |
| `client/src/lib/publicApi.ts` | New: unauthenticated axios instance |
| `client/src/pages/public/PublicQuotePage.tsx` | New: public-facing quote page |
| `client/src/router/index.tsx` | Register `/p/quotes/$token` route under rootRoute |
| `client/src/features/quotes/QuoteDetailPage.tsx` | Button Zone 1 + Zone 2 redesign + WhatsApp handler |

---

### Task 1: Prisma schema — publicToken + CLIENT_ACCEPTED

**Files:**
- Modify: `server/src/prisma/schema.prisma`

- [ ] **Step 1: Add CLIENT_ACCEPTED to the QuoteStatus enum**

In `server/src/prisma/schema.prisma`, find the enum block and add the new value:

```prisma
enum QuoteStatus {
  PENDING_REVIEW
  CLIENT_ACCEPTED
  ACCEPTED
  REJECTED
  NO_RESPONSE
  EXPIRED
}
```

- [ ] **Step 2: Add publicToken to the Quote model**

In the same file, find the `model Quote` block and add after `isActive`:

```prisma
  publicToken        String?               @unique
```

The Quote model block should look like:

```prisma
model Quote {
  id                  String         @id @default(cuid())
  quoteNumber         Int
  name                String?
  serviceType         String?
  cashDiscountPercent Int            @default(5)
  maxInstallments     Int            @default(3)
  validUntil          DateTime?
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
  isActive           Boolean                @default(true)
  publicToken        String?               @unique
  customClausesText  String?
  selectedClauses    QuoteSelectedClause[]

  @@index([organizationId, isActive])
}
```

- [ ] **Step 3: Run migration**

```bash
cd server && npx prisma migrate dev --name add_public_token_client_accepted
```

Expected output: `Your database is now in sync with your schema.` and a new migration file in `server/src/prisma/migrations/`.

- [ ] **Step 4: Regenerate Prisma client**

```bash
cd server && npx prisma generate
```

Expected: `✔ Generated Prisma Client`

- [ ] **Step 5: Commit**

```bash
git add server/src/prisma/schema.prisma server/src/prisma/migrations/
git commit -m "feat(db): add publicToken to Quote and CLIENT_ACCEPTED status"
```

---

### Task 2: Backend — shareQuote service + endpoint

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`
- Modify: `server/src/features/quotes/quotes.controller.ts`
- Modify: `server/src/features/quotes/quotes.routes.ts`

- [ ] **Step 1: Add phone to client select in quoteDetailInclude**

In `server/src/features/quotes/quotes.service.ts`, find `quoteDetailInclude` and update the client select:

```ts
const quoteDetailInclude = {
  client: { select: { id: true, name: true, phone: true } },
  // ... rest unchanged
} as const
```

- [ ] **Step 2: Add shareQuote function to quotes.service.ts**

Add at the end of `server/src/features/quotes/quotes.service.ts`:

```ts
import crypto from 'crypto'

export async function shareQuote(id: string, organizationId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId, isActive: true },
    select: { id: true, publicToken: true },
  })
  if (!quote) return { error: 'NOT_FOUND' as const }

  const token = quote.publicToken ?? crypto.randomUUID()
  if (!quote.publicToken) {
    await prisma.quote.update({ where: { id }, data: { publicToken: token } })
  }

  return { publicToken: token }
}
```

Note: `crypto` is a Node.js built-in — no install needed.

- [ ] **Step 3: Add handleShareQuote to quotes.controller.ts**

In `server/src/features/quotes/quotes.controller.ts`, add the import for `shareQuote` and the handler:

```ts
import {
  createQuote,
  listQuotes,
  getQuote,
  addVersion,
  updateStatus,
  acceptQuote,
  duplicateQuote,
  hardDeleteQuote,
  updateQuoteName,
  updateClauses,
  shareQuote,
} from './quotes.service'
```

Add at the end of the file:

```ts
export async function handleShareQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { organizationId } = (req as AuthenticatedRequest).user
    const result = await shareQuote(req.params.id as string, organizationId!)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result)
  } catch (err) { next(err) }
}
```

- [ ] **Step 4: Register route in quotes.routes.ts**

In `server/src/features/quotes/quotes.routes.ts`, add the import and the route:

```ts
import {
  handleCreateQuote,
  handleListQuotes,
  handleGetQuote,
  handleAddVersion,
  handleUpdateStatus,
  handleAcceptQuote,
  handleDuplicateQuote,
  handleDeleteQuote,
  handleUpdateQuoteName,
  handleUpdateQuoteClauses,
  handleShareQuote,
} from './quotes.controller'
```

Add after the existing routes:

```ts
quotesRouter.post('/:id/share', authorize('ADMIN', 'SALES'), handleShareQuote)
```

- [ ] **Step 5: Commit**

```bash
git add server/src/features/quotes/
git commit -m "feat(quotes): add share endpoint to generate publicToken"
```

---

### Task 3: Backend — public API (no auth)

**Files:**
- Create: `server/src/features/public/public.service.ts`
- Create: `server/src/features/public/public.controller.ts`
- Create: `server/src/features/public/public.routes.ts`
- Modify: `server/src/app.ts`

- [ ] **Step 1: Create public.service.ts**

Create `server/src/features/public/public.service.ts`:

```ts
import { prisma } from '../../lib/prisma'

const publicQuoteSelect = {
  id: true,
  quoteNumber: true,
  name: true,
  status: true,
  createdAt: true,
  customClausesText: true,
  client: { select: { id: true, name: true } },
  activeVersion: {
    select: {
      id: true,
      version: true,
      subtotal: true,
      laborCost: true,
      discount: true,
      total: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          quantity: true,
          unitPrice: true,
          lineTotal: true,
          productId: true,
          kitId: true,
          product: { select: { id: true, name: true, unit: true } },
          kit: { select: { id: true, name: true } },
        },
      },
      sections: {
        select: {
          id: true,
          name: true,
          laborCost: true,
          subtotal: true,
          order: true,
          items: {
            select: {
              id: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
              productId: true,
              kitId: true,
              product: { select: { id: true, name: true, unit: true } },
              kit: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { order: 'asc' as const },
      },
    },
  },
  selectedClauses: {
    select: {
      id: true,
      order: true,
      clause: { select: { id: true, title: true, body: true, order: true } },
    },
    orderBy: { order: 'asc' as const },
  },
} as const

export async function getPublicQuote(token: string) {
  const quote = await prisma.quote.findUnique({
    where: { publicToken: token },
    select: publicQuoteSelect,
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  return { quote }
}

export async function clientAcceptQuote(token: string) {
  const quote = await prisma.quote.findUnique({
    where: { publicToken: token },
    select: { id: true, status: true, activeVersionId: true, isActive: true },
  })
  if (!quote || !quote.isActive) return { error: 'NOT_FOUND' as const }
  if (quote.status === 'ACCEPTED' || quote.status === 'CLIENT_ACCEPTED') {
    return { error: 'ALREADY_ACCEPTED' as const }
  }
  if (!quote.activeVersionId) return { error: 'NO_ACTIVE_VERSION' as const }

  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: 'CLIENT_ACCEPTED' },
  })
  return { ok: true }
}
```

- [ ] **Step 2: Create public.controller.ts**

Create `server/src/features/public/public.controller.ts`:

```ts
import { Request, Response, NextFunction } from 'express'
import { getPublicQuote, clientAcceptQuote } from './public.service'

export async function handleGetPublicQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await getPublicQuote(req.params.token)
    if ('error' in result) { res.status(404).json({ error: 'Quote not found', code: 'NOT_FOUND' }); return }
    res.json(result.quote)
  } catch (err) { next(err) }
}

export async function handleClientAcceptQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await clientAcceptQuote(req.params.token)
    if ('error' in result) {
      const status = result.error === 'NOT_FOUND' ? 404 : 409
      res.status(status).json({ error: result.error, code: result.error }); return
    }
    res.json({ ok: true })
  } catch (err) { next(err) }
}
```

- [ ] **Step 3: Create public.routes.ts**

Create `server/src/features/public/public.routes.ts`:

```ts
import { Router } from 'express'
import { handleGetPublicQuote, handleClientAcceptQuote } from './public.controller'

export const publicRouter = Router()

publicRouter.get('/quotes/:token', handleGetPublicQuote)
publicRouter.post('/quotes/:token/accept', handleClientAcceptQuote)
```

- [ ] **Step 4: Mount public router in app.ts**

In `server/src/app.ts`, add the import and mount before the authenticated routes:

```ts
import { publicRouter } from './features/public/public.routes'
```

Add after the health route line:

```ts
app.use('/public', publicRouter)
```

The final routes section should look like:

```ts
app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/public', publicRouter);
app.use('/clients', authenticate, activeSubCheck, clientsRouter);
// ... rest unchanged
```

- [ ] **Step 5: Commit**

```bash
git add server/src/features/public/ server/src/app.ts
git commit -m "feat(public): add unauthenticated quote view and client accept endpoints"
```

---

### Task 4: Backend — integration tests for share + public routes

**Files:**
- Modify: `server/src/features/quotes/quotes.routes.test.ts`

- [ ] **Step 1: Read the existing test file to find a good insertion point**

Open `server/src/features/quotes/quotes.routes.test.ts`. Find where the `createdQuoteIds` array is populated and where quote creation tests live.

- [ ] **Step 2: Add tests for share endpoint and public routes**

At the end of the test file (before `afterAll`), add:

```ts
describe('POST /:id/share', () => {
  let sharedQuoteId: string

  beforeAll(async () => {
    // Create a quote to share
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Sec', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 5,
        maxInstallments: 3,
        selectedClauseIds: [],
      })
    sharedQuoteId = res.body.id
    createdQuoteIds.push(sharedQuoteId)
  })

  it('returns 401 without token', async () => {
    const res = await request(app).post(`/quotes/${sharedQuoteId}/share`)
    expect(res.status).toBe(401)
  })

  it('generates publicToken on first call', async () => {
    const res = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    expect(typeof res.body.publicToken).toBe('string')
    expect(res.body.publicToken.length).toBeGreaterThan(0)
  })

  it('returns the same publicToken on subsequent calls', async () => {
    const res1 = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const res2 = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res1.body.publicToken).toBe(res2.body.publicToken)
  })
})

describe('Public quote routes', () => {
  let publicToken: string
  let publicQuoteId: string

  beforeAll(async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'S', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 5,
        maxInstallments: 3,
        selectedClauseIds: [],
      })
    publicQuoteId = createRes.body.id
    createdQuoteIds.push(publicQuoteId)

    const shareRes = await request(app)
      .post(`/quotes/${publicQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    publicToken = shareRes.body.publicToken
  })

  it('GET /public/quotes/:token returns quote without auth', async () => {
    const res = await request(app).get(`/public/quotes/${publicToken}`)
    expect(res.status).toBe(200)
    expect(res.body.id).toBe(publicQuoteId)
    expect(res.body).not.toHaveProperty('publicToken')
    expect(res.body).not.toHaveProperty('organizationId')
  })

  it('GET /public/quotes/:token returns 404 for unknown token', async () => {
    const res = await request(app).get('/public/quotes/does-not-exist')
    expect(res.status).toBe(404)
  })

  it('POST /public/quotes/:token/accept sets status to CLIENT_ACCEPTED', async () => {
    const res = await request(app).post(`/public/quotes/${publicToken}/accept`)
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const quote = await prisma.quote.findUnique({ where: { id: publicQuoteId } })
    expect(quote?.status).toBe('CLIENT_ACCEPTED')
  })

  it('POST /public/quotes/:token/accept returns 409 when already accepted', async () => {
    const res = await request(app).post(`/public/quotes/${publicToken}/accept`)
    expect(res.status).toBe(409)
  })
})
```

- [ ] **Step 3: Run tests**

```bash
cd server && npx jest --testPathPattern=quotes.routes.test --no-coverage
```

Expected: all new tests pass. If a test fails, check the error — most likely a missing import or wrong HTTP status code.

- [ ] **Step 4: Commit**

```bash
git add server/src/features/quotes/quotes.routes.test.ts
git commit -m "test(quotes): add share and public route integration tests"
```

---

### Task 5: Frontend — types + statusLabels

**Files:**
- Modify: `client/src/features/quotes/types.ts`
- Modify: `client/src/features/quotes/statusLabels.ts`

- [ ] **Step 1: Add CLIENT_ACCEPTED to QuoteStatus union in types.ts**

In `client/src/features/quotes/types.ts`, update the type:

```ts
export type QuoteStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CLIENT_ACCEPTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'NO_RESPONSE'
  | 'EXPIRED'
```

- [ ] **Step 2: Update UpdateStatusPayload to exclude CLIENT_ACCEPTED**

`CLIENT_ACCEPTED` is a client-only action and must not be settable by the admin status buttons. Update the payload type:

```ts
export interface UpdateStatusPayload {
  status: Exclude<QuoteStatus, 'DRAFT' | 'ACCEPTED' | 'CLIENT_ACCEPTED'>
}
```

- [ ] **Step 3: Add publicToken and phone to interfaces in types.ts**

Update the `Quote` interface `client` field and add `publicToken`:

```ts
export interface Quote {
  id: string
  quoteNumber: number
  name: string | null
  serviceType: string | null
  cashDiscountPercent: number
  maxInstallments: number
  validUntil: string | null
  status: QuoteStatus
  createdAt: string
  updatedAt: string
  publicToken: string | null
  client: { id: string; name: string; phone: string | null }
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

Also update `QuoteListItem`'s client field for consistency:

```ts
export interface QuoteListItem {
  id: string
  quoteNumber: number
  name: string | null
  status: QuoteStatus
  createdAt: string
  updatedAt: string
  client: { id: string; name: string }
  activeVersion: {
    id: string
    version: number
    subtotal: number
    laborCost: number
    discount: number
    total: number
    createdAt: string
  } | null
}
```

Add the ShareQuote response type at the end:

```ts
export interface ShareQuoteResponse {
  publicToken: string
}
```

- [ ] **Step 3: Update statusLabels.ts**

Replace the entire file content:

```ts
import type { QuoteStatus } from './types'

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  DRAFT: 'Rascunho',
  PENDING_REVIEW: 'Em Análise',
  CLIENT_ACCEPTED: 'Aceito pelo Cliente',
  ACCEPTED: 'Aceito',
  REJECTED: 'Rejeitado',
  NO_RESPONSE: 'Sem Retorno',
  EXPIRED: 'Vencido',
}

export const STATUS_COLOR: Record<QuoteStatus, { bg: string; text: string }> = {
  DRAFT: { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' },
  PENDING_REVIEW: { bg: 'var(--color-warning-bg)', text: 'var(--color-warning)' },
  CLIENT_ACCEPTED: { bg: '#E8F5E9', text: '#2E7D32' },
  ACCEPTED: { bg: 'var(--color-success-bg)', text: 'var(--color-success)' },
  REJECTED: { bg: 'var(--color-danger-bg)', text: 'var(--color-danger)' },
  NO_RESPONSE: { bg: 'var(--color-neutral-300)', text: 'var(--color-neutral-600)' },
  EXPIRED: { bg: '#FFF3E0', text: '#E65100' },
}
```

- [ ] **Step 4: Commit**

```bash
git add client/src/features/quotes/types.ts client/src/features/quotes/statusLabels.ts
git commit -m "feat(quotes): add CLIENT_ACCEPTED status, publicToken, phone to frontend types"
```

---

### Task 6: Frontend — api.ts + hooks.ts for share

**Files:**
- Modify: `client/src/features/quotes/api.ts`
- Modify: `client/src/features/quotes/hooks.ts`

- [ ] **Step 1: Add shareQuote to api.ts**

In `client/src/features/quotes/api.ts`, add the import and function:

```ts
import type {
  QuoteListItem,
  Quote,
  CreateQuotePayload,
  AddVersionPayload,
  UpdateStatusPayload,
  AcceptQuotePayload,
  AcceptQuoteResponse,
  UpdateClausesPayload,
  ShareQuoteResponse,
} from './types'
```

Add at the end of the file:

```ts
export async function shareQuote(id: string): Promise<ShareQuoteResponse> {
  const { data } = await api.post<ShareQuoteResponse>(`/quotes/${id}/share`)
  return data
}
```

- [ ] **Step 2: Add useShareQuote to hooks.ts**

In `client/src/features/quotes/hooks.ts`, add `shareQuote` to the api import:

```ts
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
  updateQuoteClauses,
  shareQuote,
} from './api'
```

Add the hook at the end of the file:

```ts
export function useShareQuote() {
  return useMutation({
    mutationFn: (id: string) => shareQuote(id),
  })
}
```

- [ ] **Step 3: Commit**

```bash
git add client/src/features/quotes/api.ts client/src/features/quotes/hooks.ts
git commit -m "feat(quotes): add shareQuote api function and hook"
```

---

### Task 7: Frontend — publicApi + PublicQuotePage + route

**Files:**
- Create: `client/src/lib/publicApi.ts`
- Create: `client/src/pages/public/PublicQuotePage.tsx`
- Modify: `client/src/router/index.tsx`

- [ ] **Step 1: Create publicApi.ts**

Create `client/src/lib/publicApi.ts`:

```ts
import axios from 'axios'
import { config } from '@/config/env'

export const publicApi = axios.create({
  baseURL: config.apiBaseUrl,
})
```

- [ ] **Step 2: Create PublicQuotePage.tsx**

Create `client/src/pages/public/PublicQuotePage.tsx`:

```tsx
import { useState, useEffect } from 'react'
import { useParams } from '@tanstack/react-router'
import { publicApi } from '@/lib/publicApi'
import { formatCurrency } from '@/lib/format'

interface PublicQuoteItem {
  id: string
  quantity: number
  unitPrice: number
  lineTotal: number
  productId: string | null
  kitId: string | null
  product: { id: string; name: string; unit: string | null } | null
  kit: { id: string; name: string } | null
}

interface PublicQuoteSection {
  id: string
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: PublicQuoteItem[]
}

interface PublicQuoteVersion {
  id: string
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: PublicQuoteItem[]
  sections: PublicQuoteSection[]
}

interface PublicQuote {
  id: string
  quoteNumber: number
  name: string | null
  status: string
  createdAt: string
  customClausesText: string | null
  client: { id: string; name: string }
  activeVersion: PublicQuoteVersion | null
  selectedClauses: Array<{
    id: string
    order: number
    clause: { id: string; title: string; body: string; order: number }
  }>
}

export function PublicQuotePage() {
  const params = useParams({ strict: false }) as { token: string }
  const [quote, setQuote] = useState<PublicQuote | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [acceptError, setAcceptError] = useState<string | null>(null)

  useEffect(() => {
    publicApi
      .get<PublicQuote>(`/public/quotes/${params.token}`)
      .then((res) => {
        setQuote(res.data)
        if (res.data.status === 'CLIENT_ACCEPTED' || res.data.status === 'ACCEPTED') {
          setAccepted(true)
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false))
  }, [params.token])

  async function handleAccept() {
    setAccepting(true)
    setAcceptError(null)
    try {
      await publicApi.post(`/public/quotes/${params.token}/accept`)
      setAccepted(true)
    } catch {
      setAcceptError('Não foi possível confirmar o aceite. Tente novamente.')
    } finally {
      setAccepting(false)
    }
  }

  if (loading) {
    return (
      <div style={pageStyle}>
        <p style={{ color: '#6b7280' }}>Carregando orçamento...</p>
      </div>
    )
  }

  if (notFound || !quote) {
    return (
      <div style={pageStyle}>
        <p style={{ color: '#dc2626' }}>Orçamento não encontrado ou link inválido.</p>
      </div>
    )
  }

  const isMultiSection = (quote.activeVersion?.sections.length ?? 0) > 0
  const isExpiredOrRejected = quote.status === 'REJECTED' || quote.status === 'EXPIRED'

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ marginBottom: 24 }}>
          <p style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: 4 }}>
            Orçamento #{quote.quoteNumber} · {new Date(quote.createdAt).toLocaleDateString('pt-BR')}
          </p>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 4px' }}>
            {quote.name ?? quote.client.name}
          </h1>
          <p style={{ fontSize: '0.95rem', color: '#374151' }}>
            Olá, <strong>{quote.client.name}</strong>. Segue seu orçamento para análise.
          </p>
        </div>

        {/* Version items */}
        {quote.activeVersion && (
          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', marginBottom: 24 }}>
            {isMultiSection
              ? quote.activeVersion.sections.map((section) => (
                  <div key={section.id}>
                    <div style={{ background: '#1e3a5f', color: '#fff', padding: '8px 16px', fontWeight: 600, fontSize: '0.875rem' }}>
                      {section.name}
                    </div>
                    <ItemTable items={section.items} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 16px', background: '#f9fafb', fontSize: '0.875rem', borderTop: '1px solid #e5e7eb' }}>
                      {section.laborCost > 0 && (
                        <span style={{ color: '#6b7280', marginRight: 12 }}>
                          M.O.: {formatCurrency(section.laborCost)} ·{' '}
                        </span>
                      )}
                      <strong>Subtotal: {formatCurrency(section.subtotal)}</strong>
                    </div>
                  </div>
                ))
              : <ItemTable items={quote.activeVersion.items} />
            }
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 16px', background: '#f3f4f6', borderTop: '2px solid #e5e7eb', fontWeight: 700, fontSize: '1rem' }}>
              Total: {formatCurrency(quote.activeVersion.total)}
            </div>
          </div>
        )}

        {/* Clauses */}
        {quote.selectedClauses.length > 0 && (
          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '16px 20px', marginBottom: 24 }}>
            <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
              Cláusulas
            </h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[...quote.selectedClauses]
                .sort((a, b) => a.clause.order - b.clause.order)
                .map((sc) => (
                  <li key={sc.id} style={{ fontSize: '0.875rem', color: '#374151' }}>
                    <span style={{ fontWeight: 700 }}>{sc.clause.title}</span>
                    <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#6b7280', lineHeight: 1.5 }}>
                      {sc.clause.body}
                    </p>
                  </li>
                ))}
            </ol>
          </div>
        )}

        {/* Accept area */}
        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          {accepted ? (
            <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '20px 32px', display: 'inline-block' }}>
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: '#16a34a', margin: 0 }}>
                ✓ Orçamento aceito!
              </p>
              <p style={{ fontSize: '0.875rem', color: '#4b5563', marginTop: 6 }}>
                Sua confirmação foi registrada. Em breve entraremos em contato.
              </p>
            </div>
          ) : isExpiredOrRejected ? (
            <p style={{ color: '#6b7280', fontSize: '0.95rem' }}>
              Este orçamento não está mais disponível para aceite.
            </p>
          ) : (
            <>
              {acceptError && (
                <p style={{ color: '#dc2626', fontSize: '0.875rem', marginBottom: 12 }}>{acceptError}</p>
              )}
              <button
                onClick={() => void handleAccept()}
                disabled={accepting}
                style={{
                  background: accepting ? '#86efac' : '#16a34a',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '12px 32px',
                  fontSize: '1rem',
                  fontWeight: 700,
                  cursor: accepting ? 'not-allowed' : 'pointer',
                  transition: 'background 0.15s',
                }}
              >
                {accepting ? 'Confirmando...' : 'Aceitar este orçamento'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#f9fafb',
  padding: '40px 20px',
  fontFamily: 'system-ui, sans-serif',
}

function ItemTable({ items }: { items: PublicQuoteItem[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
      <thead>
        <tr style={{ background: '#f9fafb' }}>
          <th style={{ textAlign: 'left', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Item</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Qtd</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Unit.</th>
          <th style={{ textAlign: 'right', padding: '6px 16px', color: '#6b7280', fontWeight: 500 }}>Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} style={{ borderTop: '1px solid #e5e7eb' }}>
            <td style={{ padding: '6px 16px' }}>
              {item.product
                ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                : item.kit?.name ?? '—'}
              {item.kit && <span style={{ fontSize: '0.75rem', color: '#6b7280', marginLeft: 4 }}>[kit]</span>}
            </td>
            <td style={{ padding: '6px 16px', textAlign: 'right' }}>{item.quantity}</td>
            <td style={{ padding: '6px 16px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
            <td style={{ padding: '6px 16px', textAlign: 'right', fontWeight: 600 }}>{formatCurrency(item.lineTotal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 3: Register route in router/index.tsx**

In `client/src/router/index.tsx`, add the import at the top:

```ts
import { PublicQuotePage } from '@/pages/public/PublicQuotePage'
```

Add the route definition after the existing `loginRoute`:

```ts
const publicQuoteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/quotes/$token',
  component: PublicQuotePage,
})
```

In `routeTree`, add `publicQuoteRoute` as a direct child of `rootRoute` (alongside `loginRoute`, `landingRoute`, etc.):

```ts
const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  landingRoute,
  signupRoute,
  subscriptionRequiredRoute,
  publicQuoteRoute,
  authenticatedRoute.addChildren([
    // ... unchanged
  ]),
])
```

- [ ] **Step 4: Commit**

```bash
git add client/src/lib/publicApi.ts client/src/pages/public/ client/src/router/index.tsx
git commit -m "feat(public): add public quote page accessible via token URL"
```

---

### Task 8: Frontend — QuoteDetailPage button redesign

**Files:**
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 1: Update imports in QuoteDetailPage.tsx**

Add `useShareQuote` to the hooks import and `useToast` to the toast import:

```ts
import { useQuote, useUpdateStatus, useDuplicateQuote, useShareQuote } from './hooks'
import { useToast } from '@/stores/toastStore'
```

- [ ] **Step 2: Add shareMutation and toast inside the component**

Inside `QuoteDetailPage`, after the existing mutations, add:

```ts
const shareMutation = useShareQuote()
const toast = useToast()
```

- [ ] **Step 3: Replace handleShareWhatsApp with handleShare**

Remove the existing `handleShareWhatsApp` function and replace with:

```ts
async function handleShare() {
  if (!quote) return
  const result = await shareMutation.mutateAsync(quote.id)
  const publicUrl = `${window.location.origin}/p/quotes/${result.publicToken}`

  const phone = quote.client.phone?.replace(/\D/g, '') ?? ''
  if (phone.length >= 10) {
    const message = `Olá ${quote.client.name}, seu orçamento nº ${quote.quoteNumber} está disponível: ${publicUrl}`
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    const tab = window.open(waUrl, '_blank')
    if (!tab) window.location.href = waUrl
  } else {
    await navigator.clipboard.writeText(publicUrl)
    toast.success('Link copiado! Cole onde quiser.')
  }
}
```

- [ ] **Step 4: Replace the entire button block with the two-zone layout**

Find the current button block (lines ~145–333) — the `<div style={{ display: 'flex', gap: 8, ... }}>` that contains all the buttons — and replace it with:

```tsx
{/* Zone 1 — Status transitions */}
{canChangeStatus && (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 'var(--space-2)' }}>
    <span style={{ fontSize: '0.8rem', color: 'var(--color-neutral-500)', fontWeight: 500, flexShrink: 0 }}>
      Marcar como:
    </span>
    {quote.status !== 'PENDING_REVIEW' && (
      <button
        disabled={updateStatusMutation.isPending}
        onClick={() => updateStatusMutation.mutate({ id: quote.id, payload: { status: 'PENDING_REVIEW' } })}
        style={statusBtnStyle('warning')}
      >
        Em Análise
      </button>
    )}
    {quote.status !== 'EXPIRED' && (
      <button
        disabled={updateStatusMutation.isPending}
        onClick={() => updateStatusMutation.mutate({ id: quote.id, payload: { status: 'EXPIRED' } })}
        style={statusBtnStyle('expired')}
      >
        Vencido
      </button>
    )}
    {quote.status !== 'NO_RESPONSE' && (
      <button
        disabled={updateStatusMutation.isPending}
        onClick={() => updateStatusMutation.mutate({ id: quote.id, payload: { status: 'NO_RESPONSE' } })}
        style={statusBtnStyle('neutral')}
      >
        Sem Retorno
      </button>
    )}
    {quote.status !== 'REJECTED' && (
      <button
        disabled={updateStatusMutation.isPending}
        onClick={() => {
          if (confirm('Rejeitar este orçamento?')) {
            updateStatusMutation.mutate({ id: quote.id, payload: { status: 'REJECTED' } })
          }
        }}
        style={statusBtnStyle('danger')}
      >
        Rejeitar
      </button>
    )}
  </div>
)}

{/* Zone 2 — Document actions */}
<div style={{
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  flexWrap: 'wrap',
  marginTop: canChangeStatus ? 'var(--space-2)' : 'var(--space-2)',
  paddingTop: canChangeStatus ? 'var(--space-2)' : 0,
  borderTop: canChangeStatus ? '1px solid var(--color-neutral-200)' : 'none',
}}>
  {canAccept && (
    <button
      onClick={() => setShowAcceptModal(true)}
      disabled={updateStatusMutation.isPending}
      style={{
        background: 'var(--color-success)',
        color: 'var(--color-surface)',
        border: 'none',
        padding: '6px var(--space-2)',
        borderRadius: 4,
        cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
        fontSize: '0.875rem',
        fontWeight: 600,
        opacity: updateStatusMutation.isPending ? 0.7 : 1,
      }}
    >
      Aceitar
    </button>
  )}
  {canAddVersion && (
    <Link
      to="/quotes/$id/versions/new"
      params={{ id: quote.id }}
      style={{
        background: 'transparent',
        color: 'var(--color-primary)',
        textDecoration: 'none',
        padding: '6px var(--space-2)',
        borderRadius: 4,
        fontSize: '0.875rem',
        fontWeight: 600,
        border: '1px solid var(--color-primary)',
      }}
    >
      + Nova Versão
    </Link>
  )}
  {(canAccept || canAddVersion) && quote.activeVersion && (
    <div style={{ width: 1, height: 24, background: 'var(--color-neutral-300)', flexShrink: 0 }} />
  )}
  {quote.activeVersion && (
    <button
      onClick={() => void handleDownloadPDF()}
      style={actionBtnStyle}
    >
      Baixar PDF
    </button>
  )}
  {quote.activeVersion && (
    <button
      onClick={() => void handleShare()}
      disabled={shareMutation.isPending}
      style={{
        ...actionBtnStyle,
        background: '#25D366',
        color: '#fff',
        border: 'none',
        opacity: shareMutation.isPending ? 0.7 : 1,
        cursor: shareMutation.isPending ? 'not-allowed' : 'pointer',
      }}
    >
      {shareMutation.isPending
        ? '...'
        : (quote.client.phone?.replace(/\D/g, '').length ?? 0) >= 10
          ? 'Enviar pelo WhatsApp'
          : 'Copiar link do orçamento'}
    </button>
  )}
  {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
    <button
      onClick={() => void handleDuplicate()}
      disabled={duplicateMutation.isPending}
      style={{ ...actionBtnStyle, opacity: duplicateMutation.isPending ? 0.6 : 1, cursor: duplicateMutation.isPending ? 'not-allowed' : 'pointer' }}
    >
      {duplicateMutation.isPending ? 'Duplicando...' : 'Duplicar'}
    </button>
  )}
</div>
```

- [ ] **Step 5: Add the style helper functions after the component (before VersionCard)**

Add these two helpers after the closing brace of `QuoteDetailPage` and before `renderVersionItems`:

```ts
function statusBtnStyle(variant: 'warning' | 'expired' | 'neutral' | 'danger'): React.CSSProperties {
  const styles: Record<string, React.CSSProperties> = {
    warning: { background: 'var(--color-warning-bg)', color: 'var(--color-warning)', border: '1px solid var(--color-warning)' },
    expired: { background: '#FFF3E0', color: '#E65100', border: '1px solid #FFCC80' },
    neutral: { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-300)' },
    danger: { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: '1px solid var(--color-danger)' },
  }
  return {
    ...styles[variant],
    padding: '4px 10px',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: '0.8rem',
    fontWeight: 600,
  }
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-900)',
  border: '1px solid var(--color-neutral-300)',
  padding: '6px var(--space-2)',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: '0.875rem',
  fontWeight: 600,
}
```

- [ ] **Step 6: Verify TypeScript compiles**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors. Fix any type errors before proceeding.

- [ ] **Step 7: Commit**

```bash
git add client/src/features/quotes/QuoteDetailPage.tsx
git commit -m "feat(quotes): reorganize buttons into status zone and action zone; add public link sharing"
```

---

### Task 9: Backend — include phone in getQuote response (quoteListInclude)

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`

This was partially done in Task 2 Step 1 (quoteDetailInclude). Verify the change is in place, and also update `quoteListInclude` if you want phone available in the list view (optional — skip if not needed).

- [ ] **Step 1: Verify quoteDetailInclude has phone**

Confirm that in `quotes.service.ts`, the `quoteDetailInclude` object has:

```ts
client: { select: { id: true, name: true, phone: true } },
```

If not, add it now.

- [ ] **Step 2: Run backend tests**

```bash
cd server && npx jest --no-coverage
```

Expected: all tests pass.

- [ ] **Step 3: Final commit if any changes made**

```bash
git add server/src/features/quotes/quotes.service.ts
git commit -m "fix(quotes): include client phone in quote detail response"
```
