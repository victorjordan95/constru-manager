# Multi-Section Quotes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow a quote to contain N named service sections, each with its own items and labor cost, while sharing a single discount and payment block.

**Architecture:** New `QuoteSection` Prisma model linked to `QuoteVersion`; `QuoteItem` gains optional `sectionId`. Legacy quotes (sectionId = null) are untouched. Multi-section detection is isolated to the service layer. The form uses nested RHF `useFieldArray` (sections → items). A shared `SectionCard` component is used by both create and version forms.

**Tech Stack:** Prisma + PostgreSQL, Express + Zod (server), React + React Hook Form + Zod + TanStack Query (client), jsPDF (PDF)

---

### Task 1: Prisma schema — add QuoteSection + update QuoteItem

**Files:**
- Modify: `server/src/prisma/schema.prisma`

- [ ] **Step 1: Add QuoteSection model and update QuoteItem**

In `server/src/prisma/schema.prisma`, after the `QuoteVersion` model (line ~172), add:

```prisma
model QuoteSection {
  id             String       @id @default(cuid())
  quoteVersion   QuoteVersion @relation(fields: [quoteVersionId], references: [id])
  quoteVersionId String
  name           String
  laborCost      Int          @default(0)
  subtotal       Int
  order          Int
  items          QuoteItem[]
}
```

In `model QuoteVersion`, add the relation:
```prisma
sections  QuoteSection[]
```

In `model QuoteItem`, add after `quoteVersionId String`:
```prisma
section        QuoteSection? @relation(fields: [sectionId], references: [id])
sectionId      String?
```

- [ ] **Step 2: Run migration**

```bash
cd server && npx prisma migrate dev --name add_quote_sections
```

Expected: migration created and applied, no errors.

- [ ] **Step 3: Regenerate Prisma client**

```bash
cd server && npx prisma generate
```

---

### Task 2: Server types — section schemas

**Files:**
- Modify: `server/src/features/quotes/quotes.types.ts`

- [ ] **Step 1: Add sectionInputSchema and update createQuoteSchema**

Replace the contents of `server/src/features/quotes/quotes.types.ts` with:

```ts
import { z } from 'zod'

export const quoteItemInputSchema = z
  .object({
    productId: z.string().optional(),
    kitId: z.string().optional(),
    quantity: z.number().int().min(1, 'quantity must be at least 1'),
  })
  .refine((d) => Boolean(d.productId) !== Boolean(d.kitId), {
    message: 'Exactly one of productId or kitId must be provided',
  })

export const sectionInputSchema = z.object({
  name: z.string().min(1, 'Section name is required'),
  laborCost: z.number().int().min(0).default(0),
  items: z.array(quoteItemInputSchema).min(1, 'Section must have at least one item'),
})

export const createQuoteSchema = z.object({
  clientId: z.string().min(1, 'clientId is required'),
  sections: z.array(sectionInputSchema).min(1, 'Quote must have at least one section'),
  discount: z.number().int().min(0).default(0),
  serviceType: z.string().optional(),
  cashDiscountPercent: z.number().int().min(0).max(100).default(5),
  maxInstallments: z.number().int().min(1).max(60).default(3),
  validUntil: z.coerce.date().optional(),
})

export const addVersionSchema = z.object({
  sections: z.array(sectionInputSchema).min(1, 'Version must have at least one section').optional(),
  items: z.array(quoteItemInputSchema).optional(),
  laborCost: z.number().int().min(0).default(0),
  discount: z.number().int().min(0).default(0),
}).refine(
  (d) => (d.sections && d.sections.length > 0) || (d.items && d.items.length > 0),
  { message: 'Either sections or items must be provided' },
)

export const updateStatusSchema = z.object({
  status: z.enum(['PENDING_REVIEW', 'REJECTED', 'NO_RESPONSE']),
})

export const installmentInputSchema = z.object({
  dueDate: z.string().datetime(),
  amount: z.number().int().min(1),
})

export const acceptQuoteSchema = z.object({
  paymentType: z.enum(['LUMP_SUM', 'INSTALLMENTS']),
  downPayment: z.number().int().min(0).default(0),
  installments: z.array(installmentInputSchema).optional(),
})

export type QuoteItemInput = z.infer<typeof quoteItemInputSchema>
export type SectionInput = z.infer<typeof sectionInputSchema>
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>
export type AddVersionInput = z.infer<typeof addVersionSchema>
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>
export type InstallmentInput = z.infer<typeof installmentInputSchema>
export type AcceptQuoteInput = z.infer<typeof acceptQuoteSchema>
```

- [ ] **Step 2: Build server to check for type errors**

```bash
cd server && npx tsc --noEmit
```

Expected: errors only about missing service logic (service still references old CreateQuoteInput shape) — fix in Task 3.

---

### Task 3: Server service — includes + createQuote with sections

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`

- [ ] **Step 1: Update quoteVersionInclude to include sections**

Replace the `quoteVersionInclude` constant (currently at the top of the service):

```ts
const quoteVersionInclude = {
  items: { include: quoteItemInclude },
  sections: {
    include: { items: { include: quoteItemInclude } },
    orderBy: { order: 'asc' as const },
  },
} as const
```

- [ ] **Step 2: Add helper to resolve item prices**

Add this helper function after `computeVersionTotals`:

```ts
async function resolveItemPrices(
  items: QuoteItemInput[],
  organizationId: string,
): Promise<{ resolved: { productId: string | null; kitId: string | null; quantity: number; unitPrice: number; lineTotal: number }[]; error?: 'INVALID_ITEM' }> {
  const productIds = items.filter((i) => i.productId).map((i) => i.productId!)
  const kitIds = items.filter((i) => i.kitId).map((i) => i.kitId!)

  const [products, kits] = await Promise.all([
    productIds.length > 0
      ? prisma.product.findMany({
          where: { id: { in: productIds }, isActive: true, organizationId },
          select: { id: true, finalPrice: true },
        })
      : Promise.resolve([]),
    kitIds.length > 0
      ? prisma.kit.findMany({
          where: { id: { in: kitIds }, isActive: true, organizationId },
          select: { id: true, totalPrice: true },
        })
      : Promise.resolve([]),
  ])

  const productPriceMap = new Map(products.map((p) => [p.id, p.finalPrice]))
  const kitPriceMap = new Map(
    (kits as { id: string; totalPrice: number }[]).map((k) => [k.id, k.totalPrice]),
  )

  if (
    productIds.some((id) => !productPriceMap.has(id)) ||
    kitIds.some((id) => !kitPriceMap.has(id))
  ) {
    return { resolved: [], error: 'INVALID_ITEM' }
  }

  const resolved = items.map((item) => {
    const unitPrice = item.productId
      ? productPriceMap.get(item.productId)!
      : kitPriceMap.get(item.kitId!)!
    return {
      productId: item.productId ?? null,
      kitId: item.kitId ?? null,
      quantity: item.quantity,
      unitPrice,
      lineTotal: item.quantity * unitPrice,
    }
  })

  return { resolved }
}
```

- [ ] **Step 3: Rewrite createQuote to use sections**

Replace the `createQuote` function:

```ts
export async function createQuote(data: CreateQuoteInput & { organizationId: string }) {
  const client = await prisma.client.findFirst({
    where: { id: data.clientId, isActive: true, organizationId: data.organizationId },
  })
  if (!client) return { error: 'CLIENT_NOT_FOUND' as const }

  // Resolve prices for all sections
  const resolvedSections: { name: string; laborCost: number; items: { productId: string | null; kitId: string | null; quantity: number; unitPrice: number; lineTotal: number }[] }[] = []
  for (const section of data.sections) {
    const { resolved, error } = await resolveItemPrices(section.items, data.organizationId)
    if (error) return { error: 'INVALID_ITEM' as const }
    resolvedSections.push({ name: section.name, laborCost: section.laborCost, items: resolved })
  }

  const sectionSubtotals = resolvedSections.map((s) =>
    s.items.reduce((sum, i) => sum + i.lineTotal, 0) + s.laborCost,
  )
  const versionSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
  const versionTotal = versionSubtotal - (data.discount ?? 0)

  const quote = await prisma.$transaction(async (tx) => {
    const updatedOrg = await tx.organization.update({
      where: { id: data.organizationId },
      data: { nextQuoteNumber: { increment: 1 } },
      select: { nextQuoteNumber: true },
    })
    const quoteNumber = updatedOrg.nextQuoteNumber - 1

    const newQuote = await tx.quote.create({
      data: {
        clientId: data.clientId,
        organizationId: data.organizationId,
        quoteNumber,
        serviceType: data.serviceType ?? null,
        cashDiscountPercent: data.cashDiscountPercent ?? 5,
        maxInstallments: data.maxInstallments ?? 3,
        validUntil: data.validUntil ?? null,
      },
    })

    const version = await tx.quoteVersion.create({
      data: {
        quoteId: newQuote.id,
        version: 1,
        subtotal: versionSubtotal,
        laborCost: 0,
        discount: data.discount ?? 0,
        total: versionTotal,
        sections: {
          create: resolvedSections.map((s, idx) => ({
            name: s.name,
            laborCost: s.laborCost,
            subtotal: sectionSubtotals[idx],
            order: idx,
            items: {
              create: s.items.map((item) => ({
                ...item,
                quoteVersionId: undefined, // set via relation below
              })),
            },
          })),
        },
      },
    })

    // Items created via sections relation don't automatically get quoteVersionId.
    // We must set it explicitly. Update all items of this version.
    await tx.quoteItem.updateMany({
      where: {
        section: { quoteVersionId: version.id },
        quoteVersionId: { not: version.id },
      },
      data: { quoteVersionId: version.id },
    })

    return tx.quote.update({
      where: { id: newQuote.id },
      data: { activeVersionId: version.id },
      include: quoteDetailInclude,
    })
  })

  return { quote }
}
```

**Important note on quoteVersionId:** When creating `QuoteItem` via the `sections.items.create` nested write, Prisma does NOT automatically set `quoteVersionId` on the items (it only sets `sectionId`). We need `quoteVersionId` to remain set for legacy queries. The `updateMany` after creation fixes this.

- [ ] **Step 4: Verify server compiles**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors (or only errors in addVersion which is next task).

---

### Task 4: Server service — addVersion + duplicateQuote with sections

**Files:**
- Modify: `server/src/features/quotes/quotes.service.ts`

- [ ] **Step 1: Rewrite addVersion to support sections**

Replace the `addVersion` function:

```ts
export async function addVersion(id: string, organizationId: string, data: AddVersionInput) {
  const existing = await prisma.quote.findFirst({
    where: { id, organizationId },
    include: { versions: { select: { version: true }, orderBy: { version: 'desc' } } },
  })
  if (!existing) return { error: 'NOT_FOUND' as const }

  const nextVersionNum = (existing.versions[0]?.version ?? 0) + 1

  // ── Multi-section path ────────────────────────────────────────────────────────
  if (data.sections && data.sections.length > 0) {
    const resolvedSections: { name: string; laborCost: number; items: { productId: string | null; kitId: string | null; quantity: number; unitPrice: number; lineTotal: number }[] }[] = []
    for (const section of data.sections) {
      const { resolved, error } = await resolveItemPrices(section.items, organizationId)
      if (error) return { error: 'INVALID_ITEM' as const }
      resolvedSections.push({ name: section.name, laborCost: section.laborCost, items: resolved })
    }

    const sectionSubtotals = resolvedSections.map((s) =>
      s.items.reduce((sum, i) => sum + i.lineTotal, 0) + s.laborCost,
    )
    const versionSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
    const versionTotal = versionSubtotal - data.discount

    const quote = await prisma.$transaction(async (tx) => {
      const version = await tx.quoteVersion.create({
        data: {
          quoteId: id,
          version: nextVersionNum,
          subtotal: versionSubtotal,
          laborCost: 0,
          discount: data.discount,
          total: versionTotal,
          sections: {
            create: resolvedSections.map((s, idx) => ({
              name: s.name,
              laborCost: s.laborCost,
              subtotal: sectionSubtotals[idx],
              order: idx,
              items: {
                create: s.items,
              },
            })),
          },
        },
      })

      await tx.quoteItem.updateMany({
        where: {
          section: { quoteVersionId: version.id },
          quoteVersionId: { not: version.id },
        },
        data: { quoteVersionId: version.id },
      })

      return tx.quote.update({
        where: { id },
        data: { activeVersionId: version.id },
        include: quoteDetailInclude,
      })
    })

    return { quote }
  }

  // ── Legacy path (flat items) ──────────────────────────────────────────────────
  const items = data.items ?? []
  const { resolved, error } = await resolveItemPrices(items, organizationId)
  if (error) return { error: 'INVALID_ITEM' as const }

  const { subtotal, total } = computeVersionTotals(
    resolved.map((i) => i.lineTotal),
    data.laborCost,
    data.discount,
  )

  const quote = await prisma.$transaction(async (tx) => {
    const version = await tx.quoteVersion.create({
      data: {
        quoteId: id,
        version: nextVersionNum,
        subtotal,
        laborCost: data.laborCost,
        discount: data.discount,
        total,
        items: { create: resolved },
      },
    })
    return tx.quote.update({
      where: { id },
      data: { activeVersionId: version.id },
      include: quoteDetailInclude,
    })
  })

  return { quote }
}
```

- [ ] **Step 2: Update duplicateQuote to copy sections**

Replace the `duplicateQuote` function:

```ts
export async function duplicateQuote(id: string, organizationId: string) {
  const quote = await prisma.quote.findFirst({
    where: { id, organizationId },
    include: {
      activeVersion: {
        include: {
          items: true,
          sections: { include: { items: true }, orderBy: { order: 'asc' } },
        },
      },
    },
  })
  if (!quote) return { error: 'NOT_FOUND' as const }
  if (!quote.activeVersion) return { error: 'NO_ACTIVE_VERSION' as const }

  const sourceVersion = quote.activeVersion
  const isMultiSection = sourceVersion.sections.length > 0

  const newQuote = await prisma.$transaction(async (tx) => {
    const updatedOrg = await tx.organization.update({
      where: { id: organizationId },
      data: { nextQuoteNumber: { increment: 1 } },
      select: { nextQuoteNumber: true },
    })
    const quoteNumber = updatedOrg.nextQuoteNumber - 1

    const created = await tx.quote.create({
      data: {
        clientId: quote.clientId,
        organizationId,
        quoteNumber,
        serviceType: quote.serviceType,
        cashDiscountPercent: quote.cashDiscountPercent,
        maxInstallments: quote.maxInstallments,
        validUntil: quote.validUntil,
      },
    })

    if (isMultiSection) {
      const version = await tx.quoteVersion.create({
        data: {
          quoteId: created.id,
          version: 1,
          subtotal: sourceVersion.subtotal,
          laborCost: 0,
          discount: sourceVersion.discount,
          total: sourceVersion.total,
          sections: {
            create: sourceVersion.sections.map((s) => ({
              name: s.name,
              laborCost: s.laborCost,
              subtotal: s.subtotal,
              order: s.order,
              items: {
                create: s.items.map((item) => ({
                  productId: item.productId,
                  kitId: item.kitId,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  lineTotal: item.lineTotal,
                })),
              },
            })),
          },
        },
      })

      await tx.quoteItem.updateMany({
        where: {
          section: { quoteVersionId: version.id },
          quoteVersionId: { not: version.id },
        },
        data: { quoteVersionId: version.id },
      })

      return tx.quote.update({ where: { id: created.id }, data: { activeVersionId: version.id } })
    }

    // Legacy
    const version = await tx.quoteVersion.create({
      data: {
        quoteId: created.id,
        version: 1,
        subtotal: sourceVersion.subtotal,
        laborCost: sourceVersion.laborCost,
        discount: sourceVersion.discount,
        total: sourceVersion.total,
        items: {
          create: sourceVersion.items.map((item) => ({
            productId: item.productId,
            kitId: item.kitId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          })),
        },
      },
    })
    return tx.quote.update({ where: { id: created.id }, data: { activeVersionId: version.id } })
  })

  return { id: newQuote.id }
}
```

- [ ] **Step 3: Verify full server compiles**

```bash
cd server && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit server changes**

```bash
git add server/src/prisma/schema.prisma server/src/features/quotes/quotes.types.ts server/src/features/quotes/quotes.service.ts server/src/prisma/migrations
git commit -m "feat(quotes): multi-section data model, schema and server logic"
```

---

### Task 5: Client types

**Files:**
- Modify: `client/src/features/quotes/types.ts`

- [ ] **Step 1: Add QuoteSection interface and update dependent types**

Replace `client/src/features/quotes/types.ts`:

```ts
export type QuoteStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'NO_RESPONSE'

// ─── List shape ───────────────────────────────────────────────────────────────

export interface QuoteListItem {
  id: string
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

// ─── Detail shape ─────────────────────────────────────────────────────────────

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

export interface QuoteSection {
  id: string
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: QuoteItem[]
}

export interface QuoteVersion {
  id: string
  version: number
  subtotal: number
  laborCost: number
  discount: number
  total: number
  createdAt: string
  items: QuoteItem[]
  sections: QuoteSection[]
}

export interface Installment {
  id: string
  dueDate: string
  amount: number
  status: 'PENDING' | 'PAID' | 'OVERDUE'
  paidAt: string | null
}

export interface Sale {
  id: string
  paymentType: 'LUMP_SUM' | 'INSTALLMENTS'
  downPayment: number
  total: number
  installments: Installment[]
}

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
}

// ─── Request payloads ─────────────────────────────────────────────────────────

export interface QuoteItemPayload {
  productId?: string
  kitId?: string
  quantity: number
}

export interface SectionPayload {
  name: string
  laborCost: number
  items: QuoteItemPayload[]
}

export interface CreateQuotePayload {
  clientId: string
  sections: SectionPayload[]
  discount: number
  serviceType?: string
  cashDiscountPercent: number
  maxInstallments: number
  validUntil?: string
}

export interface AddVersionPayload {
  sections?: SectionPayload[]
  items?: QuoteItemPayload[]
  laborCost?: number
  discount: number
}

export interface UpdateStatusPayload {
  status: Exclude<QuoteStatus, 'DRAFT' | 'ACCEPTED'>
}

export interface InstallmentPayload {
  dueDate: string
  amount: number
}

export interface AcceptQuotePayload {
  paymentType: 'LUMP_SUM' | 'INSTALLMENTS'
  downPayment: number
  installments?: InstallmentPayload[]
}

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

- [ ] **Step 2: Type-check client**

```bash
cd client && npx tsc --noEmit 2>&1 | head -40
```

Expected: errors in QuoteFormPage, QuoteVersionFormPage, QuoteDetailPage, QuotePDF — fixed in subsequent tasks.

---

### Task 6: SectionCard component

**Files:**
- Create: `client/src/features/quotes/SectionCard.tsx`

- [ ] **Step 1: Create the SectionCard component**

Create `client/src/features/quotes/SectionCard.tsx`:

```tsx
import { useFieldArray, Control, UseFormRegister, UseFormSetValue, UseFormWatch } from 'react-hook-form'
import { formatCurrency } from '@/lib/format'
import { maskCurrency } from '@/lib/currencyInput'

// These types must match the form schema in QuoteFormPage and QuoteVersionFormPage
export interface SectionFormItem {
  type: 'product' | 'kit'
  productId: string
  kitId: string
  quantity: string
}

export interface SectionFormValue {
  name: string
  laborCostStr: string
  collapsed: boolean
  items: SectionFormItem[]
}

export interface ProductOption {
  id: string
  name: string
  finalPrice: number
  unit: string | null
}

export interface KitOption {
  id: string
  name: string
  totalPrice: number
}

interface SectionCardProps {
  index: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: UseFormRegister<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setValue: UseFormSetValue<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  watch: UseFormWatch<any>
  onRemove: () => void
  canRemove: boolean
  products: ProductOption[]
  kits: KitOption[]
  productPriceMap: Map<string, number>
  kitPriceMap: Map<string, number>
}

const inputStyle: React.CSSProperties = {
  padding: 'var(--space-1)',
  borderRadius: 4,
  border: '1px solid var(--color-neutral-300)',
  fontSize: '1rem',
  width: '100%',
}

export function SectionCard({
  index,
  control,
  register,
  setValue,
  watch,
  onRemove,
  canRemove,
  products,
  kits,
  productPriceMap,
  kitPriceMap,
}: SectionCardProps) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `sections.${index}.items`,
  })

  const sectionName: string = watch(`sections.${index}.name`) ?? ''
  const laborCostStr: string = watch(`sections.${index}.laborCostStr`) ?? ''
  const collapsed: boolean = watch(`sections.${index}.collapsed`) ?? false
  const sectionItems: SectionFormItem[] = watch(`sections.${index}.items`) ?? []

  const laborCentValue = parseLaborCents(laborCostStr)

  const sectionSubtotal =
    sectionItems.reduce((sum, row) => {
      const qty = parseInt(row.quantity, 10)
      if (isNaN(qty) || qty < 1) return sum
      if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
      return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
    }, 0) + laborCentValue

  return (
    <div style={{ border: '1.5px solid var(--color-primary)', borderRadius: 8, overflow: 'hidden' }}>
      {/* Header */}
      <div
        style={{
          background: 'var(--color-primary)',
          color: 'var(--color-surface)',
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
        }}
        onClick={() => setValue(`sections.${index}.collapsed`, !collapsed)}
      >
        <span style={{ fontSize: 12, userSelect: 'none', flexShrink: 0 }}>{collapsed ? '▶' : '▼'}</span>
        <span style={{ fontSize: '0.75rem', opacity: 0.7, flexShrink: 0 }}>Seção {index + 1} —</span>
        <input
          {...register(`sections.${index}.name`)}
          placeholder="Nome do serviço"
          onClick={(e) => e.stopPropagation()}
          style={{
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid rgba(255,255,255,0.4)',
            color: 'var(--color-surface)',
            fontWeight: 600,
            fontSize: '0.875rem',
            flex: 1,
            outline: 'none',
          }}
        />
        <span style={{ fontSize: '0.75rem', color: '#90cdf4', flexShrink: 0 }}>
          {formatCurrency(sectionSubtotal)}
        </span>
        {canRemove && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRemove() }}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,0.6)',
              cursor: 'pointer',
              fontSize: '0.75rem',
              flexShrink: 0,
              padding: '0 4px',
            }}
          >
            ✕ remover
          </button>
        )}
      </div>

      {/* Body */}
      {!collapsed && (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {fields.map((field, itemIndex) => {
            const itemType: 'product' | 'kit' = watch(`sections.${index}.items.${itemIndex}.type`) ?? 'product'
            return (
              <div key={field.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  {...register(`sections.${index}.items.${itemIndex}.type`)}
                  onChange={(e) => {
                    setValue(`sections.${index}.items.${itemIndex}.type`, e.target.value as 'product' | 'kit')
                    setValue(`sections.${index}.items.${itemIndex}.productId`, '')
                    setValue(`sections.${index}.items.${itemIndex}.kitId`, '')
                  }}
                  style={{ ...inputStyle, width: 100, flexShrink: 0 }}
                >
                  <option value="product">Produto</option>
                  <option value="kit">Kit</option>
                </select>

                {itemType === 'kit' ? (
                  <select
                    {...register(`sections.${index}.items.${itemIndex}.kitId`)}
                    required
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um kit</option>
                    {kits.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} — {formatCurrency(k.totalPrice)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    {...register(`sections.${index}.items.${itemIndex}.productId`)}
                    required
                    style={{ ...inputStyle, flex: 1 }}
                  >
                    <option value="">Selecione um produto</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrency(p.finalPrice)}{p.unit ? ` / ${p.unit}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="number"
                  min="1"
                  {...register(`sections.${index}.items.${itemIndex}.quantity`)}
                  required
                  style={{ ...inputStyle, width: 70, flexShrink: 0 }}
                />

                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(itemIndex)}
                    style={{
                      background: 'var(--color-danger-bg)',
                      color: 'var(--color-danger)',
                      border: 'none',
                      borderRadius: 4,
                      padding: '4px 8px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}

          <button
            type="button"
            onClick={() => append({ type: 'product', productId: '', kitId: '', quantity: '1' })}
            style={{
              background: 'none',
              border: '1px dashed var(--color-neutral-300)',
              padding: '4px var(--space-2)',
              borderRadius: 4,
              cursor: 'pointer',
              color: 'var(--color-primary)',
              fontSize: '0.875rem',
              alignSelf: 'flex-start',
            }}
          >
            + item
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', fontWeight: 500, whiteSpace: 'nowrap' }}>
                Mão de obra (R$)
              </span>
              <input
                inputMode="numeric"
                value={laborCostStr}
                onChange={(e) => setValue(`sections.${index}.laborCostStr`, maskCurrency(e.target.value))}
                style={{ ...inputStyle, width: 120 }}
                placeholder="0,00"
              />
            </label>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: '0.875rem', color: 'var(--color-success)', fontWeight: 600 }}>
              Subtotal: {formatCurrency(sectionSubtotal)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function parseLaborCents(masked: string): number {
  if (!masked) return 0
  const digits = masked.replace(/\D/g, '')
  return parseInt(digits, 10) || 0
}
```

- [ ] **Step 2: Type-check**

```bash
cd client && npx tsc --noEmit 2>&1 | grep SectionCard
```

Expected: no SectionCard errors.

---

### Task 7: QuoteFormPage — multi-section form

**Files:**
- Modify: `client/src/features/quotes/QuoteFormPage.tsx`

- [ ] **Step 1: Rewrite QuoteFormPage**

Replace the entire contents of `client/src/features/quotes/QuoteFormPage.tsx`:

```tsx
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useCreateQuote } from './hooks'
import { useClients } from '@/features/clients/hooks'
import { useProducts } from '@/features/products/hooks'
import { useKits } from '@/features/kits/hooks'
import { formatCurrency } from '@/lib/format'
import { maskCurrency, parseCurrencyInput } from '@/lib/currencyInput'
import { SectionCard } from './SectionCard'
import type { SectionPayload, QuoteItemPayload } from './types'

const sectionItemSchema = z.object({
  type: z.enum(['product', 'kit']),
  productId: z.string(),
  kitId: z.string(),
  quantity: z.string(),
})

const sectionSchema = z.object({
  name: z.string().min(1, 'Nome da seção é obrigatório'),
  laborCostStr: z.string().default(''),
  collapsed: z.boolean().default(false),
  items: z.array(sectionItemSchema).min(1),
})

const formSchema = z.object({
  clientId: z.string().min(1, 'Selecione um cliente'),
  validUntil: z.string().optional(),
  sections: z.array(sectionSchema).min(1),
  discountStr: z.string().default(''),
  discountType: z.enum(['R$', '%']).default('R$'),
  cashDiscountPercent: z.coerce.number().int().min(0).max(100).default(5),
  maxInstallments: z.coerce.number().int().min(1).max(60).default(3),
})

type FormValues = z.infer<typeof formSchema>

const defaultSection = (): FormValues['sections'][number] => ({
  name: '',
  laborCostStr: '',
  collapsed: false,
  items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }],
})

export function QuoteFormPage() {
  const navigate = useNavigate()
  const { data: clients } = useClients()
  const { data: products } = useProducts()
  const { data: kits } = useKits()
  const createMutation = useCreateQuote()

  const { register, control, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      clientId: '',
      validUntil: '',
      sections: [defaultSection()],
      discountStr: '',
      discountType: 'R$',
      cashDiscountPercent: 5,
      maxInstallments: 3,
    },
  })

  const { fields: sectionFields, append: appendSection, remove: removeSection } = useFieldArray({
    control,
    name: 'sections',
  })

  const watchedSections = useWatch({ control, name: 'sections' })
  const discountStr = useWatch({ control, name: 'discountStr' })
  const discountType = useWatch({ control, name: 'discountType' })
  const cashDiscountPercent = useWatch({ control, name: 'cashDiscountPercent' })

  const productPriceMap = useMemo(
    () => new Map(products?.map((p) => [p.id, p.finalPrice]) ?? []),
    [products],
  )
  const kitPriceMap = useMemo(
    () => new Map(kits?.map((k) => [k.id, k.totalPrice]) ?? []),
    [kits],
  )

  const sectionSubtotals = useMemo(
    () =>
      (watchedSections ?? []).map((section) => {
        const laborCents = parseCurrencyInput(section.laborCostStr ?? '')
        const itemsTotal = (section.items ?? []).reduce((sum, row) => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return sum
          if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
          return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
        }, 0)
        return itemsTotal + laborCents
      }),
    [watchedSections, productPriceMap, kitPriceMap],
  )

  const grandSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)

  const discountCents = useMemo(() => {
    if (discountType === '%') {
      const pct = parseFloat(String(discountStr).replace(',', '.'))
      if (isNaN(pct) || pct <= 0) return 0
      return Math.round(grandSubtotal * Math.min(pct, 100) / 100)
    }
    return parseCurrencyInput(String(discountStr))
  }, [discountStr, discountType, grandSubtotal])

  const total = grandSubtotal - discountCents

  async function onSubmit(data: FormValues) {
    const sections: SectionPayload[] = data.sections.map((s) => {
      const laborCost = parseCurrencyInput(s.laborCostStr)
      const items: QuoteItemPayload[] = s.items
        .map((row) => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return null
          if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
          if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
          return null
        })
        .filter((x): x is QuoteItemPayload => x !== null)
      return { name: s.name, laborCost, items }
    })

    const hasEmptySection = sections.some((s) => s.items.length === 0)
    if (hasEmptySection) {
      setError('root', { message: 'Cada seção precisa de pelo menos um item.' })
      return
    }

    try {
      const quote = await createMutation.mutateAsync({
        clientId: data.clientId,
        sections,
        discount: discountCents,
        cashDiscountPercent: Math.max(0, Math.min(100, data.cashDiscountPercent)),
        maxInstallments: Math.max(1, Math.min(60, data.maxInstallments)),
        validUntil: data.validUntil || undefined,
      })
      void navigate({ to: '/quotes/$id', params: { id: quote.id } })
    } catch (err: unknown) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code
      const message =
        code === 'CLIENT_NOT_FOUND' ? 'Cliente não encontrado ou inativo.' :
        code === 'INVALID_ITEM' ? 'Um ou mais itens não encontrados ou inativos.' :
        'Erro ao criar orçamento. Tente novamente.'
      setError('root', { message })
    }
  }

  const inputStyle: React.CSSProperties = {
    padding: 'var(--space-1)',
    borderRadius: 4,
    border: '1px solid var(--color-neutral-300)',
    fontSize: '1rem',
    width: '100%',
  }

  const labelTextStyle: React.CSSProperties = {
    fontSize: '0.875rem',
    color: 'var(--color-neutral-600)',
    fontWeight: 500,
  }

  const isPending = createMutation.isPending

  return (
    <div style={{ maxWidth: 720 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Novo Orçamento</h1>

      {errors.root && (
        <p style={{ color: 'var(--color-danger)', background: 'var(--color-danger-bg)', padding: 'var(--space-1)', borderRadius: 4, marginBottom: 'var(--space-2)' }}>
          {errors.root.message}
        </p>
      )}

      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        style={{
          background: 'var(--color-surface)',
          padding: 'var(--space-3)',
          borderRadius: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          border: '1px solid var(--color-neutral-300)',
        }}
      >
        {/* Cliente + Válido até */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--space-2)', alignItems: 'end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Cliente *</span>
            <select {...register('clientId')} style={inputStyle}>
              <option value="">Selecione um cliente</option>
              {clients?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {errors.clientId && (
              <span style={{ fontSize: '0.75rem', color: 'var(--color-danger)' }}>{errors.clientId.message}</span>
            )}
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Válido até</span>
            <input
              type="date"
              {...register('validUntil')}
              min={new Date().toISOString().slice(0, 10)}
              style={{ ...inputStyle, width: 160 }}
            />
          </label>
        </div>

        {/* Seções */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {sectionFields.map((field, index) => (
            <SectionCard
              key={field.id}
              index={index}
              control={control}
              register={register}
              setValue={setValue}
              watch={watch}
              onRemove={() => removeSection(index)}
              canRemove={sectionFields.length > 1}
              products={products ?? []}
              kits={kits ?? []}
              productPriceMap={productPriceMap}
              kitPriceMap={kitPriceMap}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => appendSection(defaultSection())}
          style={{
            background: 'none',
            border: '1px dashed var(--color-primary)',
            color: 'var(--color-primary)',
            padding: '8px var(--space-2)',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '0.875rem',
          }}
        >
          + Adicionar seção
        </button>

        {/* Desconto + à vista + parcelas */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <Controller
                control={control}
                name="discountType"
                render={({ field }) => (
                  <select
                    value={field.value}
                    onChange={(e) => { field.onChange(e.target.value); setValue('discountStr', '') }}
                    style={{ ...inputStyle, width: 56, flexShrink: 0 }}
                  >
                    <option value="R$">R$</option>
                    <option value="%">%</option>
                  </select>
                )}
              />
              <Controller
                control={control}
                name="discountStr"
                render={({ field }) => (
                  <input
                    inputMode="numeric"
                    value={field.value}
                    onChange={(e) =>
                      field.onChange(
                        discountType === '%'
                          ? e.target.value.replace(/[^0-9,.]/g, '')
                          : maskCurrency(e.target.value),
                      )
                    }
                    style={inputStyle}
                    placeholder={discountType === '%' ? '0' : '0,00'}
                  />
                )}
              />
            </div>
            {discountType === '%' && discountCents > 0 && (
              <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
                = {formatCurrency(discountCents)}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto à vista (%)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="number" min="0" max="100" {...register('cashDiscountPercent')} style={{ ...inputStyle, width: 70 }} />
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)' }}>%</span>
            </div>
            {total > 0 && Number(cashDiscountPercent) > 0 && (
              <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
                À vista: {formatCurrency(Math.round(total * (1 - Number(cashDiscountPercent) / 100)))}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Máx. parcelas</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="number" min="1" max="60" {...register('maxInstallments')} style={{ ...inputStyle, width: 70 }} />
              <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)' }}>x</span>
            </div>
          </div>
        </div>

        {/* Preview */}
        <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: 'var(--color-neutral-600)' }}>
            {sectionSubtotals.map((s, i) => `Seção ${i + 1}: ${formatCurrency(s)}`).join(' · ')}
            {discountCents > 0 ? ` · Desconto: -${formatCurrency(discountCents)}` : ''}
          </span>
          <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(total)}</strong>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-1)', paddingTop: 'var(--space-1)' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: isPending ? 0.7 : 1 }}
          >
            {isPending ? 'Criando...' : 'Criar Orçamento'}
          </button>
          <button
            type="button"
            onClick={() => void navigate({ to: '/quotes' })}
            style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Type-check**

```bash
cd client && npx tsc --noEmit 2>&1 | grep QuoteFormPage
```

Expected: no QuoteFormPage errors.

---

### Task 8: QuoteVersionFormPage — section support

**Files:**
- Modify: `client/src/features/quotes/QuoteVersionFormPage.tsx`

- [ ] **Step 1: Rewrite QuoteVersionFormPage to support multi-section**

Replace the entire contents of `client/src/features/quotes/QuoteVersionFormPage.tsx`:

```tsx
import { useMemo, useEffect } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useForm, useFieldArray, useWatch, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuote, useAddVersion } from './hooks'
import { useProducts } from '@/features/products/hooks'
import { useKits } from '@/features/kits/hooks'
import { formatCurrency } from '@/lib/format'
import { maskCurrency, parseCurrencyInput, centsToMasked } from '@/lib/currencyInput'
import { SectionCard } from './SectionCard'
import type { SectionPayload, QuoteItemPayload } from './types'

// ── Multi-section schema (same shape as QuoteFormPage) ────────────────────────
const sectionItemSchema = z.object({
  type: z.enum(['product', 'kit']),
  productId: z.string(),
  kitId: z.string(),
  quantity: z.string(),
})

const sectionSchema = z.object({
  name: z.string().min(1),
  laborCostStr: z.string().default(''),
  collapsed: z.boolean().default(false),
  items: z.array(sectionItemSchema).min(1),
})

const multiSectionFormSchema = z.object({
  sections: z.array(sectionSchema).min(1),
  discountStr: z.string().default(''),
})

// ── Legacy schema (flat items) ────────────────────────────────────────────────
const legacyFormSchema = z.object({
  items: z.array(z.object({
    type: z.enum(['product', 'kit']),
    productId: z.string(),
    kitId: z.string(),
    quantity: z.string(),
  })).min(1),
  laborCostStr: z.string().default(''),
  discountStr: z.string().default(''),
})

type MultiSectionForm = z.infer<typeof multiSectionFormSchema>
type LegacyForm = z.infer<typeof legacyFormSchema>

export function QuoteVersionFormPage() {
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { id: string }
  const { data: quote, isLoading: quoteLoading, error: quoteError } = useQuote(params.id)
  const { data: products } = useProducts()
  const { data: kits } = useKits()
  const addVersionMutation = useAddVersion()

  const isMultiSection = (quote?.activeVersion?.sections?.length ?? 0) > 0
  const nextVersionNumber = (quote?.versions.length ?? 0) + 1

  // ── Multi-section form ────────────────────────────────────────────────────────
  const multiForm = useForm<MultiSectionForm>({
    resolver: zodResolver(multiSectionFormSchema),
    defaultValues: { sections: [], discountStr: '' },
  })
  const { fields: sectionFields, append: appendSection, remove: removeSection } = useFieldArray({
    control: multiForm.control,
    name: 'sections',
  })
  const watchedSections = useWatch({ control: multiForm.control, name: 'sections' })
  const multiDiscountStr = useWatch({ control: multiForm.control, name: 'discountStr' })

  // ── Legacy form ───────────────────────────────────────────────────────────────
  const legacyForm = useForm<LegacyForm>({
    resolver: zodResolver(legacyFormSchema),
    defaultValues: { items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }], laborCostStr: '', discountStr: '' },
  })
  const { fields: legacyItemFields, append: appendLegacyItem, remove: removeLegacyItem } = useFieldArray({
    control: legacyForm.control,
    name: 'items',
  })
  const watchedLegacyItems = useWatch({ control: legacyForm.control, name: 'items' })
  const legacyLaborStr = useWatch({ control: legacyForm.control, name: 'laborCostStr' })
  const legacyDiscountStr = useWatch({ control: legacyForm.control, name: 'discountStr' })

  const productPriceMap = useMemo(
    () => new Map(products?.map((p) => [p.id, p.finalPrice]) ?? []),
    [products],
  )
  const kitPriceMap = useMemo(
    () => new Map(kits?.map((k) => [k.id, k.totalPrice]) ?? []),
    [kits],
  )

  // Pre-populate from active version (one-time)
  useEffect(() => {
    if (!quote?.activeVersion) return

    if (isMultiSection) {
      const sections = quote.activeVersion.sections.map((s) => ({
        name: s.name,
        laborCostStr: centsToMasked(s.laborCost),
        collapsed: false,
        items: s.items.map((item) => ({
          type: (item.productId ? 'product' : 'kit') as 'product' | 'kit',
          productId: item.productId ?? '',
          kitId: item.kitId ?? '',
          quantity: String(item.quantity),
        })),
      }))
      multiForm.reset({
        sections,
        discountStr: centsToMasked(quote.activeVersion.discount),
      })
    } else {
      const rows = quote.activeVersion.items.map((item) => ({
        type: (item.productId ? 'product' : 'kit') as 'product' | 'kit',
        productId: item.productId ?? '',
        kitId: item.kitId ?? '',
        quantity: String(item.quantity),
      }))
      legacyForm.reset({
        items: rows,
        laborCostStr: centsToMasked(quote.activeVersion.laborCost),
        discountStr: centsToMasked(quote.activeVersion.discount),
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id, isMultiSection])

  // ── Computed totals (multi-section) ──────────────────────────────────────────
  const sectionSubtotals = useMemo(
    () =>
      (watchedSections ?? []).map((section) => {
        const laborCents = parseCurrencyInput(section.laborCostStr ?? '')
        const itemsTotal = (section.items ?? []).reduce((sum, row) => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return sum
          if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
          return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
        }, 0)
        return itemsTotal + laborCents
      }),
    [watchedSections, productPriceMap, kitPriceMap],
  )
  const multiGrandSubtotal = sectionSubtotals.reduce((s, t) => s + t, 0)
  const multiDiscountCents = parseCurrencyInput(String(multiDiscountStr))
  const multiTotal = multiGrandSubtotal - multiDiscountCents

  // ── Computed totals (legacy) ──────────────────────────────────────────────────
  const legacySubtotal = useMemo(
    () =>
      (watchedLegacyItems ?? []).reduce((sum, row) => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return sum
        if (row.type === 'product') return sum + (productPriceMap.get(row.productId) ?? 0) * qty
        return sum + (kitPriceMap.get(row.kitId) ?? 0) * qty
      }, 0),
    [watchedLegacyItems, productPriceMap, kitPriceMap],
  )
  const legacyLaborCents = parseCurrencyInput(String(legacyLaborStr))
  const legacyDiscountCents = parseCurrencyInput(String(legacyDiscountStr))
  const legacyTotal = legacySubtotal + legacyLaborCents - legacyDiscountCents

  // ── Submit handlers ───────────────────────────────────────────────────────────
  async function onSubmitMulti(data: MultiSectionForm) {
    const sections: SectionPayload[] = data.sections.map((s) => ({
      name: s.name,
      laborCost: parseCurrencyInput(s.laborCostStr),
      items: s.items
        .map((row): QuoteItemPayload | null => {
          const qty = parseInt(row.quantity, 10)
          if (isNaN(qty) || qty < 1) return null
          if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
          if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
          return null
        })
        .filter((x): x is QuoteItemPayload => x !== null),
    }))

    try {
      await addVersionMutation.mutateAsync({
        id: params.id,
        payload: { sections, discount: multiDiscountCents },
      })
      void navigate({ to: '/quotes/$id', params: { id: params.id } })
    } catch {
      multiForm.setError('root' as never, { message: 'Erro ao adicionar versão. Tente novamente.' } as never)
    }
  }

  async function onSubmitLegacy(data: LegacyForm) {
    const validItems: QuoteItemPayload[] = data.items
      .map((row): QuoteItemPayload | null => {
        const qty = parseInt(row.quantity, 10)
        if (isNaN(qty) || qty < 1) return null
        if (row.type === 'product' && row.productId) return { productId: row.productId, quantity: qty }
        if (row.type === 'kit' && row.kitId) return { kitId: row.kitId, quantity: qty }
        return null
      })
      .filter((x): x is QuoteItemPayload => x !== null)

    if (validItems.length === 0) {
      legacyForm.setError('root' as never, { message: 'Adicione pelo menos um item.' } as never)
      return
    }

    try {
      await addVersionMutation.mutateAsync({
        id: params.id,
        payload: { items: validItems, laborCost: legacyLaborCents, discount: legacyDiscountCents },
      })
      void navigate({ to: '/quotes/$id', params: { id: params.id } })
    } catch {
      legacyForm.setError('root' as never, { message: 'Erro ao adicionar versão. Tente novamente.' } as never)
    }
  }

  const inputStyle: React.CSSProperties = {
    padding: 'var(--space-1)',
    borderRadius: 4,
    border: '1px solid var(--color-neutral-300)',
    fontSize: '1rem',
    width: '100%',
  }

  const labelTextStyle: React.CSSProperties = {
    fontSize: '0.875rem',
    color: 'var(--color-neutral-600)',
    fontWeight: 500,
  }

  if (quoteLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (quoteError || !quote) return <p style={{ color: 'var(--color-danger)' }}>Orçamento não encontrado.</p>

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <Link to="/quotes/$id" params={{ id: params.id }} style={{ color: 'var(--color-primary)', fontSize: '0.875rem', textDecoration: 'none' }}>
          ← Voltar ao Orçamento
        </Link>
        <h1 style={{ fontSize: '1.5rem', marginTop: 4 }}>Nova Versão (v{nextVersionNumber})</h1>
      </div>

      {isMultiSection ? (
        /* ── Multi-section form ───────────────────────────────────────────────── */
        <form
          onSubmit={(e) => void multiForm.handleSubmit(onSubmitMulti)(e)}
          style={{ background: 'var(--color-surface)', padding: 'var(--space-3)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', border: '1px solid var(--color-neutral-300)' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {sectionFields.map((field, index) => (
              <SectionCard
                key={field.id}
                index={index}
                control={multiForm.control}
                register={multiForm.register}
                setValue={multiForm.setValue}
                watch={multiForm.watch}
                onRemove={() => removeSection(index)}
                canRemove={sectionFields.length > 1}
                products={products ?? []}
                kits={kits ?? []}
                productPriceMap={productPriceMap}
                kitPriceMap={kitPriceMap}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => appendSection({ name: '', laborCostStr: '', collapsed: false, items: [{ type: 'product', productId: '', kitId: '', quantity: '1' }] })}
            style={{ background: 'none', border: '1px dashed var(--color-primary)', color: 'var(--color-primary)', padding: '8px var(--space-2)', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }}
          >
            + Adicionar seção
          </button>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={labelTextStyle}>Desconto (R$)</span>
            <Controller
              control={multiForm.control}
              name="discountStr"
              render={({ field }) => (
                <input
                  inputMode="numeric"
                  value={field.value}
                  onChange={(e) => field.onChange(maskCurrency(e.target.value))}
                  style={{ ...inputStyle, maxWidth: 160 }}
                  placeholder="0,00"
                />
              )}
            />
          </label>

          <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-neutral-600)' }}>
              {sectionSubtotals.map((s, i) => `Seção ${i + 1}: ${formatCurrency(s)}`).join(' · ')}
            </span>
            <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(multiTotal)}</strong>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            <button type="submit" disabled={addVersionMutation.isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: addVersionMutation.isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: addVersionMutation.isPending ? 0.7 : 1 }}>
              {addVersionMutation.isPending ? 'Salvando...' : 'Salvar Versão'}
            </button>
            <button type="button" onClick={() => void navigate({ to: '/quotes/$id', params: { id: params.id } })} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        /* ── Legacy flat-items form ───────────────────────────────────────────── */
        <form
          onSubmit={(e) => void legacyForm.handleSubmit(onSubmitLegacy)(e)}
          style={{ background: 'var(--color-surface)', padding: 'var(--space-3)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', border: '1px solid var(--color-neutral-300)' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {legacyItemFields.map((field, index) => {
              const itemType = watchedLegacyItems?.[index]?.type ?? 'product'
              return (
                <div key={field.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    {...legacyForm.register(`items.${index}.type`)}
                    onChange={(e) => {
                      legacyForm.setValue(`items.${index}.type`, e.target.value as 'product' | 'kit')
                      legacyForm.setValue(`items.${index}.productId`, '')
                      legacyForm.setValue(`items.${index}.kitId`, '')
                    }}
                    style={{ ...inputStyle, width: 110, flexShrink: 0 }}
                  >
                    <option value="product">Produto</option>
                    <option value="kit">Kit</option>
                  </select>
                  {itemType === 'kit' ? (
                    <select {...legacyForm.register(`items.${index}.kitId`)} required style={{ ...inputStyle, flex: 1 }}>
                      <option value="">Selecione um kit</option>
                      {kits?.map((k) => <option key={k.id} value={k.id}>{k.name} — {formatCurrency(k.totalPrice)}</option>)}
                    </select>
                  ) : (
                    <select {...legacyForm.register(`items.${index}.productId`)} required style={{ ...inputStyle, flex: 1 }}>
                      <option value="">Selecione um produto</option>
                      {products?.map((p) => <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.finalPrice)}{p.unit ? ` / ${p.unit}` : ''}</option>)}
                    </select>
                  )}
                  <input type="number" min="1" {...legacyForm.register(`items.${index}.quantity`)} required style={{ ...inputStyle, width: 80, flexShrink: 0 }} />
                  {legacyItemFields.length > 1 && (
                    <button type="button" onClick={() => removeLegacyItem(index)} style={{ background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', flexShrink: 0 }}>×</button>
                  )}
                </div>
              )
            })}
          </div>
          <button type="button" onClick={() => appendLegacyItem({ type: 'product', productId: '', kitId: '', quantity: '1' })} style={{ background: 'none', border: '1px dashed var(--color-neutral-300)', padding: '6px var(--space-2)', borderRadius: 4, cursor: 'pointer', color: 'var(--color-primary)', fontSize: '0.875rem', width: '100%' }}>
            + Adicionar item
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={labelTextStyle}>Mão de obra (R$)</span>
              <Controller control={legacyForm.control} name="laborCostStr" render={({ field }) => (
                <input inputMode="numeric" value={field.value} onChange={(e) => field.onChange(maskCurrency(e.target.value))} style={inputStyle} placeholder="0,00" />
              )} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={labelTextStyle}>Desconto (R$)</span>
              <Controller control={legacyForm.control} name="discountStr" render={({ field }) => (
                <input inputMode="numeric" value={field.value} onChange={(e) => field.onChange(maskCurrency(e.target.value))} style={inputStyle} placeholder="0,00" />
              )} />
            </label>
          </div>

          <div style={{ background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-neutral-600)' }}>Subtotal: {formatCurrency(legacySubtotal)} · M.O.: +{formatCurrency(legacyLaborCents)} · Desconto: -{formatCurrency(legacyDiscountCents)}</span>
            <strong style={{ color: 'var(--color-success)' }}>Total: {formatCurrency(legacyTotal)}</strong>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            <button type="submit" disabled={addVersionMutation.isPending} style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: addVersionMutation.isPending ? 'not-allowed' : 'pointer', fontWeight: 600, opacity: addVersionMutation.isPending ? 0.7 : 1 }}>
              {addVersionMutation.isPending ? 'Salvando...' : 'Salvar Versão'}
            </button>
            <button type="button" onClick={() => void navigate({ to: '/quotes/$id', params: { id: params.id } })} style={{ background: 'none', border: '1px solid var(--color-neutral-300)', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Type-check**

```bash
cd client && npx tsc --noEmit 2>&1 | grep VersionForm
```

Expected: no errors.

---

### Task 9: QuoteDetailPage — render sections

**Files:**
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`

- [ ] **Step 1: Add renderVersion helper to show sections or legacy items**

Find the `renderVersion` function (or the inline version table) in `QuoteDetailPage.tsx`. Add a helper that detects multi-section:

After the imports, add:

```tsx
import type { QuoteVersion } from './types'
```

(it's likely already imported — check and skip if so)

Find the place in the JSX where the active version's items table is rendered. Wrap it with a section detection check. Replace the entire version items rendering block with:

```tsx
{quote.activeVersion && renderVersionItems(quote.activeVersion)}
```

And add this helper function inside the component (before the return):

```tsx
function renderVersionItems(version: QuoteVersion) {
  const isMultiSection = version.sections.length > 0

  if (isMultiSection) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {version.sections.map((section) => (
          <div key={section.id} style={{ border: '1px solid var(--color-neutral-300)', borderRadius: 6, overflow: 'hidden' }}>
            <div style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', padding: '8px 12px', fontWeight: 600, fontSize: '0.875rem' }}>
              {section.name}
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ background: 'var(--color-neutral-100)' }}>
                  <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>#</th>
                  <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Produto</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Qtd</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Unit.</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {section.items.map((item, i) => (
                  <tr key={item.id} style={{ borderTop: '1px solid var(--color-neutral-300)' }}>
                    <td style={{ padding: '6px 12px', color: 'var(--color-neutral-600)' }}>{i + 1}</td>
                    <td style={{ padding: '6px 12px' }}>
                      {item.product
                        ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                        : item.kit?.name ?? '—'}
                      {item.kit && <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', marginLeft: 4 }}>[kit]</span>}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right' }}>{item.quantity}</td>
                    <td style={{ padding: '6px 12px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 500 }}>{formatCurrency(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: '2px solid var(--color-neutral-300)', background: 'var(--color-neutral-100)' }}>
                  <td colSpan={4} style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
                    {section.laborCost > 0 && `M.O.: ${formatCurrency(section.laborCost)} · `}Subtotal
                  </td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>
                    {formatCurrency(section.subtotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
      </div>
    )
  }

  // Legacy single table
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
      <thead>
        <tr style={{ background: 'var(--color-neutral-100)' }}>
          <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>#</th>
          <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Produto</th>
          <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Qtd</th>
          <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Unit.</th>
          <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Total</th>
        </tr>
      </thead>
      <tbody>
        {version.items.map((item, i) => (
          <tr key={item.id} style={{ borderTop: '1px solid var(--color-neutral-300)' }}>
            <td style={{ padding: '6px 12px', color: 'var(--color-neutral-600)' }}>{i + 1}</td>
            <td style={{ padding: '6px 12px' }}>
              {item.product
                ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                : item.kit?.name ?? '—'}
              {item.kit && <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', marginLeft: 4 }}>[kit]</span>}
            </td>
            <td style={{ padding: '6px 12px', textAlign: 'right' }}>{item.quantity}</td>
            <td style={{ padding: '6px 12px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
            <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 500 }}>{formatCurrency(item.lineTotal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

**Note:** You must read `QuoteDetailPage.tsx` first to find exactly where the items table is rendered and replace that block with `{quote.activeVersion && renderVersionItems(quote.activeVersion)}`. The helper must be placed inside the component function (it uses `formatCurrency` from scope).

- [ ] **Step 2: Type-check**

```bash
cd client && npx tsc --noEmit 2>&1 | grep DetailPage
```

Expected: no errors.

---

### Task 10: QuotePDF — multi-table rendering

**Files:**
- Modify: `client/src/features/quotes/QuotePDF.ts`

- [ ] **Step 1: Update generateQuotePDF to detect multi-section and render multiple tables**

In `QuotePDF.ts`, find the `// ── Tabela de itens ──` block (around line 128). Replace everything from that block through the `// ── Totais ──` block with the following (which handles both cases):

```ts
  // ── Tabela(s) de itens ───────────────────────────────────────────────────────
  const isMultiSection = (version.sections?.length ?? 0) > 0

  if (isMultiSection) {
    for (const section of version.sections) {
      // Section title bar
      doc.setFillColor(30, 58, 95);
      doc.rect(margin, y - 4, contentW, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255);
      doc.text(section.name.toUpperCase(), pageW / 2, y + 0.5, { align: 'center' });
      y += 8;

      // Column headers
      const colWidths = [10, contentW - 10 - 20 - 28 - 28, 20, 28, 28];
      const colX = [
        margin,
        margin + colWidths[0],
        margin + colWidths[0] + colWidths[1],
        margin + colWidths[0] + colWidths[1] + colWidths[2],
        margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
      ];

      doc.setFillColor(50, 80, 120);
      doc.rect(margin, y - 4, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255);
      doc.text('ITEM', colX[0] + 2, y);
      doc.text('DESCRIÇÃO DO PRODUTO', colX[1] + 2, y);
      doc.text('QUANT.', colX[2] + 1, y);
      doc.text('VLR UNIT.', colX[3] + 1, y);
      doc.text('TOTAL', colX[4] + 1, y);
      y += 7;

      // Rows
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      section.items.forEach((item, i) => {
        const itemName = item.product
          ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
          : item.kit?.name ?? '—';
        const label = item.kit ? `${itemName} [kit]` : itemName;

        if (i % 2 === 1) {
          doc.setFillColor(242, 246, 252);
          doc.rect(margin, y - 4, contentW, 7, 'F');
        }
        doc.setTextColor(40);
        doc.text(String(i + 1), colX[0] + 2, y);
        doc.text(doc.splitTextToSize(label, colWidths[1] - 4)[0], colX[1] + 2, y);
        doc.text(String(item.quantity), colX[2] + 1, y);
        doc.text(fmt(item.unitPrice), colX[3] + 1, y);
        doc.text(fmt(item.lineTotal), colX[4] + 1, y);

        doc.setDrawColor(210);
        doc.setLineWidth(0.2);
        doc.line(margin, y + 3, pageW - margin, y + 3);
        y += 7;
      });

      // Section subtotal row
      doc.setFillColor(235, 244, 255);
      doc.rect(margin, y - 4, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 58, 95);
      const subtotalLabel = section.laborCost > 0
        ? `M.O.: ${fmt(section.laborCost)}  ·  Subtotal`
        : 'Subtotal';
      doc.text(subtotalLabel, colX[3] - 2, y, { align: 'right' });
      doc.text(fmt(section.subtotal), colX[4] + 1, y);
      y += 10;
    }
  } else {
    // Legacy single table
    const tableTitle = quote.serviceType?.toUpperCase() ?? 'ITENS DO ORÇAMENTO';
    doc.setFillColor(30, 58, 95);
    doc.rect(margin, y - 4, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255);
    doc.text(tableTitle, pageW / 2, y + 0.5, { align: 'center' });
    y += 8;

    const colWidths = [10, contentW - 10 - 20 - 28 - 28, 20, 28, 28];
    const colX = [
      margin,
      margin + colWidths[0],
      margin + colWidths[0] + colWidths[1],
      margin + colWidths[0] + colWidths[1] + colWidths[2],
      margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
    ];

    doc.setFillColor(50, 80, 120);
    doc.rect(margin, y - 4, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255);
    doc.text('ITEM', colX[0] + 2, y);
    doc.text('DESCRIÇÃO DO PRODUTO', colX[1] + 2, y);
    doc.text('QUANT.', colX[2] + 1, y);
    doc.text('VLR UNIT.', colX[3] + 1, y);
    doc.text('TOTAL', colX[4] + 1, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    version.items.forEach((item, i) => {
      const itemName = item.product
        ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
        : item.kit?.name ?? '—';
      const label = item.kit ? `${itemName} [kit]` : itemName;

      if (i % 2 === 1) {
        doc.setFillColor(242, 246, 252);
        doc.rect(margin, y - 4, contentW, 7, 'F');
      }
      doc.setTextColor(40);
      doc.text(String(i + 1), colX[0] + 2, y);
      doc.text(doc.splitTextToSize(label, colWidths[1] - 4)[0], colX[1] + 2, y);
      doc.text(String(item.quantity), colX[2] + 1, y);
      doc.text(fmt(item.unitPrice), colX[3] + 1, y);
      doc.text(fmt(item.lineTotal), colX[4] + 1, y);

      doc.setDrawColor(210);
      doc.setLineWidth(0.2);
      doc.line(margin, y + 3, pageW - margin, y + 3);
      y += 7;
    });
  }

  y += 4;
```

The totals block, payment block, and footer remain unchanged after this.

- [ ] **Step 2: Type-check entire client**

```bash
cd client && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Final commit**

```bash
git add client/src/features/quotes/
git commit -m "feat(quotes): multi-section form, detail page and PDF"
```

---

### Task 11: Smoke test

- [ ] **Step 1: Start server and client**

```bash
# Terminal 1
cd server && npm run dev

# Terminal 2
cd client && npm run dev
```

- [ ] **Step 2: Create a multi-section quote**

1. Navigate to `/quotes/new`
2. Select a client
3. Section 1: add name "Sistema de Pressurização", add 2 products, set mão de obra
4. Click "+ Adicionar seção"
5. Section 2: add name "Controlador Digital", add 1 product, set mão de obra
6. Verify live preview shows both section subtotals and grand total
7. Submit — confirm redirect to detail page

- [ ] **Step 3: Verify detail page**

1. Confirm two section tables appear with correct titles, items, and subtotals
2. Confirm totals block shows grand total

- [ ] **Step 4: Download PDF**

1. Click download PDF
2. Confirm two separate tables appear, each with title, items, subtotal
3. Confirm single VALOR TOTAL and payment options at bottom

- [ ] **Step 5: Add a new version, remove a section**

1. Click "Nova Versão"
2. Confirm sections are pre-populated from previous version
3. Remove one section (click "✕ remover")
4. Submit
5. Confirm new version has one section in detail page

- [ ] **Step 6: Verify legacy quote still works**

1. Find an existing legacy quote (no sections)
2. Confirm detail page shows the old single table
3. Confirm PDF still generates with single table
4. Click "Nova Versão" — confirm legacy flat-items form appears (not section cards)
