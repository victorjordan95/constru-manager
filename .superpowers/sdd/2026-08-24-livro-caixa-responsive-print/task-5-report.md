# Task 5 Report: Convert authenticated tables and quote detail to the responsive contract

Date: 2026-08-24
Base commit: `40db0c1`
Task brief: `C:/freela/constru-manager/.superpowers/sdd/2026-08-24-livro-caixa-responsive-print/task-5-brief.md`

## Scope delivered

- Added a shared `.responsive-table` mobile contract in `client/src/index.css` with `td[data-label]::before` stacked-row behavior.
- Added `.responsive-table--report` for report-style tables that rely on `colSpan` and should remain compact tables on mobile.
- Converted the Task 5 authenticated table pages to the shared contract and marked action headers/cells `no-print`.
- Tightened Quote Detail into a one-column mobile layout with explicit wrapping hooks for the warning banner, action zones, clauses, version summaries, and margin card.
- Converted Quote Detail and Accept Quote modal tables to the responsive contract.
- Added the requested Playwright mobile spec at `e2e/specs/mobile-layout.spec.ts`.
- Added small mobile wrapping fixes to the task-owned non-table pages `KitsListPage` and `ClausesManagementPage`.

## Files changed

- `client/src/features/clauses/ClausesManagementPage.tsx`
- `client/src/features/clients/ClientsListPage.tsx`
- `client/src/features/expenses/ExpensesListPage.tsx`
- `client/src/features/finance/DrePage.tsx`
- `client/src/features/finance/FinanceDashboardPage.tsx`
- `client/src/features/kits/KitsListPage.tsx`
- `client/src/features/organizations/OrganizationsPage.tsx`
- `client/src/features/products/ProductsListPage.tsx`
- `client/src/features/quotes/AcceptQuoteModal.tsx`
- `client/src/features/quotes/QuoteDetailPage.tsx`
- `client/src/features/quotes/QuotesListPage.tsx`
- `client/src/features/users/UsersListPage.tsx`
- `client/src/index.css`
- `e2e/specs/mobile-layout.spec.ts`

## Implementation notes

### Shared responsive-table contract

- Standard authenticated tables now opt into `className="responsive-table"` and provide explicit `data-label` values per data cell.
- Below `768px`, standard tables hide the header and render each body row as a stacked card.
- Action cells now use `responsive-table__actions no-print` so their button groups wrap on mobile and disappear in print.
- Empty-state `td[colSpan]` rows stay block-shaped without pseudo-labels.

### Report-table variant

- Report-style tables use `responsive-table responsive-table--report`.
- On mobile they keep table semantics, reduce padding, and wrap text instead of switching to stacked cards.
- This variant is applied to DRE and Quote Detail section tables with subtotal/footer rows.

### Quote Detail

- Quote Detail now uses a `quote-detail__layout` grid that collapses to one column below `768px`.
- The warning panel, status/document action regions, clauses block, version summaries, and margin card now have explicit layout hooks for responsive and print-safe behavior.
- In-content action regions are marked `no-print` so the printable quote content is not polluted by interactive controls.

## Verification

### Client tests

Command:

```powershell
npm test
```

Result:

- Passed: `4` files, `22` tests

### Client lint

Command:

```powershell
npm run lint
```

Result:

- Still fails on pre-existing repo issues outside this task:
  - `src/components/ConfirmModal.tsx` (`react-refresh/only-export-components`)
  - `src/features/auth/LoginPage.tsx` (`react-hooks/exhaustive-deps` warning)
  - `src/features/clients/ClientFormPage.tsx` (`react-hooks/set-state-in-effect`)
  - `src/features/expenses/ExpenseFormPage.tsx` (`react-hooks/set-state-in-effect`)
  - `src/features/kits/KitFormPage.tsx` (`react-hooks/set-state-in-effect`)
  - `src/features/products/ProductFormPage.tsx` (`react-hooks/set-state-in-effect`)
  - `src/features/quotes/QuotesListPage.tsx` (`react-hooks/static-components`)
  - `src/features/quotes/SectionCard.tsx` (unused eslint-disable warnings)
  - `src/lib/axios.ts` (`@typescript-eslint/no-unused-expressions`)

### Client build

Command:

```powershell
npm run build
```

Result:

- Passed with Vite production output.
- Non-blocking warning remains for chunks above `500 kB`.

### Mobile Playwright spec

Command:

```powershell
npm run e2e -- e2e/specs/mobile-layout.spec.ts
```

Result:

- Blocked before the new assertions ran.
- During `e2e/global-setup.ts`, after the test server reported ready on `http://localhost:3001`, the seeded admin login request to `POST /auth/login` returned `404`.
- Exact failure:

```text
Error: [e2e] Admin login failed: 404
  at e2e/global-setup.ts:119
```

## Fix round 2

Date: 2026-08-24

### Findings addressed

- Removed the conditional responsive-cell helper so clients, quotes, and finance now require a known seeded table row and a visible `td[data-label]` cell.
- Cash-book is asserted against its actual Task 3 contract: a known accepted-quote transaction card. The page intentionally renders responsive cards, not a table, so it has no `td[data-label]` markup to assert.
- Added explicit drawer-open (`aria-expanded="true"`) and drawer-closed (`aria-expanded="false"`) assertions around each drawer navigation.
- Kept the per-route `scrollWidth <= 390` assertion for clients, quotes, finance, and cash-book.

### Verification

Commands:

```powershell
npx tsc --noEmit -p e2e/tsconfig.json
npm test                         # client
npm run build                    # client
npm run e2e -- e2e/specs/mobile-layout.spec.ts
```

Results:

- E2E TypeScript check passed with exit code 0.
- Client tests passed: `4` files, `22` tests.
- Client build passed; Vite emitted the existing non-blocking large-chunk warning.
- Focused Playwright setup still failed before the spec body ran because `POST http://localhost:3001/auth/login` returned `404` in `e2e/global-setup.ts:119` after the test server became ready. The validation session was stopped and its Postgres/test-server teardown completed.

## Concerns / follow-up

- The Playwright regression is committed but remains blocked by the existing E2E auth/environment issue above.
- Client lint is still red for the long-standing repo-wide issues already present before Task 5.

## Fix round 1

Date: 2026-08-24

### Findings addressed

- High: added explicit mobile-only sort controls for `QuotesListPage` and `ExpensesListPage` so sorting remains available after non-report table headers are hidden on small screens.
- Medium: expanded `e2e/specs/mobile-layout.spec.ts` to visit `/clients`, `/quotes`, `/finance`, and `/cash-book` at `390px`, assert drawer navigation/close behavior, and check overflow plus responsive-cell coverage where applicable.

### Implementation details

- `QuotesListPage` now renders a mobile sort bar with an accessible sort-key `<select>` and direction toggle button, wired to the same `sortKey` / `sortDir` state used by the desktop header sorting.
- `ExpensesListPage` now exposes the same pattern for its `name` / `dueDay` sort keys.
- `client/src/index.css` now keeps `.responsive-table__mobile-sort` hidden on desktop and visible below `768px`.
- The mobile Playwright spec now walks the route sequence through the authenticated drawer instead of jumping directly with `goto()` after the first page.
- The `td[data-label]` assertion now runs only when responsive table rows are present on the current route, which preserves coverage on list pages without inventing a table contract for the cash-book card layout from Task 3.

### Verification for fix round

Commands:

```powershell
npm test
npm run build
npm run e2e -- e2e/specs/mobile-layout.spec.ts
```

Results:

- Client tests passed: `4` files, `22` tests.
- Client build passed with the same non-blocking large-chunk warning.
- Focused Playwright remained blocked before spec execution by the existing auth/environment issue:

```text
Error: [e2e] Admin login failed: 404
  at e2e/global-setup.ts:119
```
