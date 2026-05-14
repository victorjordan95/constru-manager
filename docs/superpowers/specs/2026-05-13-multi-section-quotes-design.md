# Multi-Section Quotes — Design Spec

**Date:** 2026-05-13  
**Status:** Approved

## Problem

A quote today has a single service type, a flat list of items, and one labor cost. Clients often request two or more distinct services in one proposal (e.g., "Sistema de Pressurização" + "Controlador Digital Wifi"). The user (Davi) currently can't represent this in the system — he has to produce the PDF manually.

## Goal

Allow a quote to contain N service sections, each with its own title, items, and labor cost. The discount and payment options remain global (one set per quote). Old single-section quotes are unaffected.

## Scope

- New quotes: created with 1+ sections
- Existing quotes: untouched, rendered as before (no migration)
- New versions of multi-section quotes: pre-populated from previous version, sections can be removed
- No section reordering (order of creation is sufficient)

## Data Model

### New model: `QuoteSection`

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

### Changes to `QuoteItem`

```prisma
sectionId  String?
section    QuoteSection? @relation(fields: [sectionId], references: [id])
```

`quoteVersionId` remains required on `QuoteItem` (all items still belong to a version for integrity). `sectionId` is set for multi-section quotes, null for legacy quotes.

### Changes to `QuoteVersion`

```prisma
sections  QuoteSection[]
```

### Distinction rule

Isolated to the service layer:
- `version.sections.length > 0` → multi-section quote
- otherwise → legacy single-section quote

### Calculations

- `QuoteSection.subtotal` = sum of item `lineTotal` + `laborCost` of that section
- `QuoteVersion.subtotal` = sum of `QuoteSection.subtotal` (multi) OR sum of item lineTotals + laborCost (legacy)
- `QuoteVersion.total` = `subtotal` − global `discount`

## API / Server

### Schema changes (`quotes.types.ts`)

```ts
const sectionInputSchema = z.object({
  name: z.string().min(1),
  laborCost: z.number().int().min(0).default(0),
  items: z.array(quoteItemInputSchema).min(1),
})

// Added to createQuoteSchema and addVersionSchema:
sections: z.array(sectionInputSchema).min(1).optional()
```

When `sections` is present, root-level `items` and `laborCost` are ignored.

### Service changes (`quotes.service.ts`)

- `createQuote`: detects `data.sections` → creates `QuoteSection` records inside the transaction, associates items to each section
- `addVersion`: detects sections in previous version → pre-populates sections for the new version; accepts `sections` in payload; user can omit sections to remove them

### No new routes

All changes go through existing `POST /quotes` and `POST /quotes/:id/versions`.

### Prisma includes

`quoteVersionInclude` gains:
```ts
sections: {
  include: { items: { include: quoteItemInclude } },
  orderBy: { order: 'asc' },
}
```

## Client Types

```ts
export interface QuoteSection {
  id: string
  name: string
  laborCost: number
  subtotal: number
  order: number
  items: QuoteItem[]
}

// QuoteVersion gains:
sections: QuoteSection[]

// CreateQuotePayload gains:
sections?: SectionPayload[]

interface SectionPayload {
  name: string
  laborCost: number
  items: QuoteItemPayload[]
}
```

## Form UI (`QuoteFormPage.tsx`)

Uses React Hook Form + `useFieldArray` (already in place after recent refactor).

### Layout

- Global fields at top: Cliente, Válido até
- N section cards stacked vertically, each collapsible
- Section card header (always visible, even when collapsed):
  - ▼/▶ toggle icon
  - "Seção N —" label + editable name input (inline in header)
  - Subtotal of that section (right side)
  - "✕ remover" button (right side)
- Section card body (shown when expanded):
  - Items list (type select + product/kit select + qty + remove button)
  - "+ item" button
  - Mão de obra (R$) input
- Below all sections: "+ Adicionar seção" dashed button
- Global fields below sections: Desconto global, Desconto à vista (%), Máx. parcelas
- Live preview bar: "Seção 1: R$ X · Seção 2: R$ Y · Desconto: R$ Z → Total: R$ W"
- Submit + Cancel buttons

### RHF schema addition

```ts
const sectionSchema = z.object({
  name: z.string().min(1),
  laborCostStr: z.string().default(''),
  collapsed: z.boolean().default(false),
  items: z.array(itemSchema).min(1),
})

// formSchema gains:
sections: z.array(sectionSchema).min(1).default([{ name: '', laborCostStr: '', collapsed: false, items: [...] }])
```

`collapsed` is UI-only state, not sent to the server.

## New Version Form (`QuoteVersionFormPage.tsx`)

- On load: fetches previous active version's sections
- Pre-populates the same section cards (same structure as QuoteFormPage)
- User can remove sections before submitting (min 1 section must remain for multi-section quotes)
- If original quote was legacy (no sections), form stays in legacy mode (flat items, no sections UI)

## Detail Page (`QuoteDetailPage.tsx`)

- Detects multi-section: if `version.sections.length > 0`, renders one expandable block per section showing section name, items table, and section subtotal
- Legacy quotes render exactly as today

## PDF (`QuotePDF.ts`)

- Detects multi-section: if `version.sections.length > 0`
- Renders one table per section (title bar + column headers + rows + section subtotal row)
- After all section tables: total geral box
- Payment options block remains at the bottom (unchanged)
- Legacy quotes render exactly as today (single table)

## Backward Compatibility

- No data migration required
- Legacy quotes identified by `version.sections.length === 0`
- All legacy code paths preserved; multi-section code paths are additive
