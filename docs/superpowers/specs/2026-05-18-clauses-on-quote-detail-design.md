# Design: Cláusulas na Tela de Detalhe do Orçamento

**Date:** 2026-05-18  
**Status:** Approved

## Context

The clause selection UI already exists in `QuoteFormPage.tsx` (checkboxes). The PDF already renders selected clauses. The DB schema (`QuoteSelectedClause`) and API includes are already in place. The gap is that `QuoteDetailPage` shows no clause information at all.

## Goal

1. Show selected clauses on `QuoteDetailPage` as a collapsible card.
2. Allow ADMIN/SALES to edit the clause selection (and `customClausesText`) via a modal from the detail page.

## Backend Changes

### New endpoint: `PUT /quotes/:id/clauses`
- **Auth:** ADMIN | SALES
- **Body:** `{ clauseIds: string[], customClausesText?: string }`
- **Logic:**
  1. Verify quote belongs to the org.
  2. Delete all existing `QuoteSelectedClause` rows for this quote.
  3. If `clauseIds.length > 0`, fetch clauses and insert new rows.
  4. Update `quote.customClausesText` if provided.
  5. Return updated quote via `quoteDetailInclude`.
- **Files:** `quotes.routes.ts`, `quotes.service.ts`, `quotes.types.ts`

## Frontend Changes

### Client API (`api.ts`)
Add `updateQuoteClauses(id, payload)` function calling the new endpoint.

### Hook (`hooks.ts`)
Add `useUpdateQuoteClauses()` that invalidates `['quotes', id]` on success.

### QuoteDetailPage — Clauses Card

Collapsible card placed after the versions section, before the sale section.

**Collapsed state:**
- Header: `Cláusulas (N)` + chevron icon
- "Editar" button (ADMIN/SALES only)

**Expanded state:**
- Each clause: bold `N. Título` + 2-line body preview
- `customClausesText` block with header "Disposições adicionais" (if present)
- Empty state: "Nenhuma cláusula selecionada." (no Editar button hidden)

### EditClausesModal

Separate component file: `EditClausesModal.tsx`.

- Lists all active org clauses via `useClauses()` hook with checkboxes
- Pre-checks currently selected clauses (from `quote.selectedClauses`)
- Textarea for `customClausesText`
- "Salvar" → `useUpdateQuoteClauses()` → close modal → `toast.success`
- "Cancelar" → close modal

## Out of Scope

- Editing clauses when creating a new version (`QuoteVersionFormPage`) — clauses live at quote level and are shared across versions.
- Auto-expiration of clauses based on `validUntil`.
