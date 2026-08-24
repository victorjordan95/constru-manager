# Livro caixa, responsividade e impressão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tenant-safe manual cash ledger, make authenticated screens usable at 390px without horizontal overflow, and provide print output for the current screen.

**Architecture:** Extend the existing `CashTransaction` model with organization ownership and manual-entry metadata, expose CRUD routes under the existing finance authorization boundary, and render `/cash-book` with React Query hooks. Centralize mobile drawer, responsive table, and print rules in the existing app shell/CSS.

**Tech Stack:** React 19, TypeScript, Vite, TanStack Router, TanStack Query, Express 5, Prisma 6, PostgreSQL, Zod, Jest/Supertest, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-24-livro-caixa-responsive-print-design.md`

## Global Constraints

- Keep the mobile breakpoint at `768px`; desktop behavior remains unchanged at `min-width: 768px`.
- Manual cash entries use integer cents in the API and positive amounts only.
- Only `ADMIN` and `FINANCE` may access finance and Livro caixa routes.
- Automatic transactions are read-only in the ledger.
- Every transaction query must be scoped by `organizationId`.
- Do not add a table, print, or UI dependency; reuse the existing stack and `window.print()`.
- Do not stage unrelated worktree files already present in the repository.

---

### Task 1: Add tenant-safe manual cash transaction persistence and API

**Files:**
- Create: `server/src/prisma/migrations/20260824170000_manual_cash_transactions/migration.sql`
- Modify: `server/src/prisma/schema.prisma`
- Modify: `server/src/features/finance/finance.types.ts`
- Modify: `server/src/features/finance/finance.service.ts`
- Modify: `server/src/features/finance/finance.controller.ts`
- Modify: `server/src/features/finance/finance.routes.ts`
- Test: `server/src/features/finance/finance.routes.test.ts`
- Test: `server/src/features/finance/finance.service.test.ts`

**Interfaces:**
- Consumes the existing authenticated user organization and Prisma finance relations.
- Produces `GET/POST/PUT/DELETE /finance/transactions` with typed transaction responses and `editable`.

- [ ] **Step 1: Write failing tests.** Add a pure totals test and route tests for create, invalid amount, origin spoofing, automatic mutation rejection, missing record, and cross-organization isolation.
- [ ] **Step 2: Run focused tests and verify failure.** Run `cd server; npm test -- --runInBand src/features/finance/finance.service.test.ts src/features/finance/finance.routes.test.ts`.
- [ ] **Step 3: Extend Prisma.** Add `CashTransaction.organizationId`, `organization`, optional `category`, `createdAt`, and indexes on `(organizationId, date)` and `(organizationId, type, date)`; add `cashTransactions` to `Organization`.
- [ ] **Step 4: Write the migration.** Add the columns, backfill organization IDs from installment quote or expense organization, fail if any legacy row cannot be mapped, then enforce the foreign key and non-null constraint. Preserve existing relations and unique constraints.
- [ ] **Step 5: Add Zod validation and service functions.** Implement `listCashTransactions`, `createManualCashTransaction`, `updateManualCashTransaction`, and `deleteManualCashTransaction`. POST must force `origin: 'MANUAL'`; update/delete must scope by organization and reject automatic rows.
- [ ] **Step 6: Register controllers/routes.** Return `201` for POST, `200` for GET/PUT, `204` for DELETE, `400` for validation/automatic mutation, and `404` for missing records. Use only the authenticated organization.
- [ ] **Step 7: Stamp automatic transactions.** Set `organizationId` in `payInstallment` and `payExpenseLog`; assert generated rows are non-editable.
- [ ] **Step 8: Verify and commit.** Run `cd server; npx prisma generate; npm test -- --runInBand src/features/finance/finance.service.test.ts src/features/finance/finance.routes.test.ts; npm run build`, then commit `feat: add manual cash transaction api`.

### Task 2: Include manual transactions in all financial aggregates

**Files:**
- Modify: `server/src/features/finance/finance.service.ts`
- Test: `server/src/features/finance/finance.service.test.ts`
- Test: `server/src/features/finance/finance.routes.test.ts`

**Interfaces:**
- Consumes `CashTransaction.organizationId` and existing summary, cashflow, and DRE services.
- Produces aggregates that include manual entries exactly once and exclude other organizations.

- [ ] **Step 1: Add failing integration assertions.** Create one manual income and expense and assert their effect on summary balance, current-month cashflow, and DRE realized values; create another organization’s transaction and assert it is absent.
- [ ] **Step 2: Replace relation-only filters.** In `getFinanceSummary`, `getCashflow`, and `getDRE`, query by organization and date/type. Keep joins only for automatic display data and expense/parcel workflows.
- [ ] **Step 3: Verify and commit.** Run the focused finance tests and commit `feat: include manual entries in finance aggregates`.

### Task 3: Build the Livro caixa frontend flow

**Files:**
- Create: `client/src/features/finance/cashBook.types.ts`
- Create: `client/src/features/finance/cashBook.api.ts`
- Create: `client/src/features/finance/cashBook.hooks.ts`
- Create: `client/src/features/finance/CashBookPage.tsx`
- Create: `client/src/features/finance/CashBookForm.tsx`
- Create: `client/src/features/finance/cashBook.utils.ts`
- Test: `client/src/features/finance/cashBook.utils.test.ts`
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`

**Interfaces:**
- Consumes the four finance transaction endpoints and existing format, toast, loading, and query conventions.
- Produces `/cash-book`, hooks `useCashBookTransactions`, `useCreateCashBookTransaction`, `useUpdateCashBookTransaction`, and `useDeleteCashBookTransaction`.

- [ ] **Step 1: Write failing utility tests.** Cover date-range query construction, income/expense/balance totals, and action visibility from `editable`.
- [ ] **Step 2: Run the focused client test and verify failure.** Run `cd client; npm test -- --run cashBook.utils.test.ts`.
- [ ] **Step 3: Implement types, API, and hooks.** Use integer cents, query keys `['cash-book', filters]`, and invalidate both `['cash-book']` and `['finance']` after mutations.
- [ ] **Step 4: Implement `CashBookForm`.** Fields: type, amount, date, description, category. Validate required description and positive amount; convert reais to cents with existing currency helpers; preserve form values on server validation failure.
- [ ] **Step 5: Implement `CashBookPage`.** Add period/type/origin filters, summary cards, loading/error/empty states, responsive rows, manual edit/delete actions, confirmation before delete, and a “Novo lançamento” action. Automatic rows must remain visible but not editable.
- [ ] **Step 6: Register route/navigation.** Add guarded `/cash-book` to `router/index.tsx` and “Livro caixa” to the Financeiro menu for `ADMIN`/`FINANCE`.
- [ ] **Step 7: Verify and commit.** Run `cd client; npm test -- --run cashBook.utils.test.ts; npm run lint; npm run build`, then commit `feat: add manual cash book screen`.

### Task 4: Centralize print behavior and finish the mobile shell

**Files:**
- Create: `client/src/components/PrintButton.tsx`
- Modify: `client/src/layouts/AppLayout.tsx`
- Modify: `client/src/index.css`

**Interfaces:**
- Consumes the authenticated layout and `window.print()`.
- Produces an accessible “Imprimir” action and `.no-print`/print CSS hooks.

- [ ] **Step 1: Add a test seam.** Export `printPage()` and test that it calls `window.print()`; render it as a native button with an accessible label and `no-print` class.
- [ ] **Step 2: Update the shell.** Keep the current drawer state and close-on-navigation behavior; add `min-width: 0` and `width: 100%` to the main flex child; expose print in desktop sidebar and mobile topbar; mark drawer/backdrop/actions `no-print`.
- [ ] **Step 3: Add responsive CSS.** Below 768px, use full-width main content, 16px padding, wrapping headers/action groups/forms, `min-width: 0`, and `overflow-wrap: anywhere`. At print media, hide shell/controls, remove backgrounds/padding, preserve table headers, and avoid row/card breaks.
- [ ] **Step 4: Verify and commit.** Run client lint/build and commit `feat: add shared print action and mobile shell rules`.

### Task 5: Convert authenticated tables and quote detail to the responsive contract

**Files:**
- Modify: `client/src/features/clients/ClientsListPage.tsx`
- Modify: `client/src/features/products/ProductsListPage.tsx`
- Modify: `client/src/features/kits/KitsListPage.tsx`
- Modify: `client/src/features/quotes/QuotesListPage.tsx`
- Modify: `client/src/features/quotes/QuoteDetailPage.tsx`
- Modify: `client/src/features/quotes/AcceptQuoteModal.tsx`
- Modify: `client/src/features/expenses/ExpensesListPage.tsx`
- Modify: `client/src/features/finance/FinanceDashboardPage.tsx`
- Modify: `client/src/features/finance/DrePage.tsx`
- Modify: `client/src/features/users/UsersListPage.tsx`
- Modify: `client/src/features/organizations/OrganizationsPage.tsx`
- Modify: `client/src/features/clauses/ClausesManagementPage.tsx`
- Modify: `client/src/index.css`
- Test: `e2e/specs/mobile-layout.spec.ts`

**Interfaces:**
- Consumes the shared `.responsive-table` CSS contract.
- Produces stacked mobile row cards with `data-label`, no horizontal viewport overflow, and a one-column quote detail.

- [ ] **Step 1: Write failing mobile assertions.** At viewport 390px, visit clients, quotes, finance, and cash-book; assert `document.documentElement.scrollWidth <= 390`, drawer behavior, and a table cell with `data-label`.
- [ ] **Step 2: Add table CSS.** Desktop stays normal. Mobile hides the header, makes rows/cards block-level, renders `td[data-label]::before`, and keeps report/colspan tables in a compact wrapped variant.
- [ ] **Step 3: Apply classes and labels.** Add `responsive-table` and explicit labels to every listed authenticated table; mark action cells `no-print`.
- [ ] **Step 4: Fix quote detail.** Use `minmax(0, 1fr)` desktop columns, one column below 768px, `min-width: 0`, `flex-wrap: wrap`, and safe text wrapping for the version panel, margin card, actions, and clauses.
- [ ] **Step 5: Verify and commit.** Run client lint/build and commit `fix: make authenticated tables mobile safe`.

### Task 6: Add end-to-end acceptance coverage

**Files:**
- Create: `e2e/specs/cash-book-mobile.spec.ts`
- Modify: `e2e/fixtures/index.ts` only if shared finance data is needed

- [ ] **Step 1: Test CRUD.** As FINANCE, create income/expense, assert rows/totals, edit the income description, delete it, and assert removal using unique descriptions.
- [ ] **Step 2: Test mobile.** At 390px, assert the sidebar is off-canvas, open the hamburger, navigate to Livro caixa, assert the drawer closes, and assert no horizontal overflow.
- [ ] **Step 3: Test print.** Emulate print media and assert `.no-print` controls are hidden while main content remains visible.
- [ ] **Step 4: Run focused E2E.** From the root run `npm run e2e -- --grep "cash book|mobile|print"`; commit `test: cover cash book mobile and print flows`.

### Task 7: Full verification and knowledge handoff

**Files:**
- Modify or create: `C:\freela\contenta-ui\contenta\wiki\Constru Manager Livro Caixa e Responsividade.md`
- Modify: `C:\freela\contenta-ui\contenta\wiki\index.md` when a new page is created
- Modify: `C:\freela\contenta-ui\contenta\log.md`

- [ ] **Step 1: Run server verification.** From `server`, run `npm test -- --runInBand` and `npm run build`; record zero failures/errors.
- [ ] **Step 2: Run client verification.** From `client`, run `npm test -- --run`, `npm run lint`, and `npm run build`; record zero failures/errors.
- [ ] **Step 3: Run full E2E.** From the root run `npm run e2e`; record any exact environment blocker instead of implying success.
- [ ] **Step 4: Inspect final diff.** Run `git diff --check`, `git status --short`, and `git diff --stat`; ensure unrelated files remain unstaged.
- [ ] **Step 5: Update wiki and session log.** Record the route, ownership rule, responsive table contract, print behavior, tests, and any limitation; cross-link the index and append the required session line.
- [ ] **Step 6: Report handoff.** Include changed features, verification evidence, commit IDs, links to spec/plan, and any remaining gap.


