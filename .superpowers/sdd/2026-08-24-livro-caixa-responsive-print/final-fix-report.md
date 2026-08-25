# Livro caixa responsive/print final-fix report

**Date:** 2026-08-24

**Branch:** `codex/ui-corrections`

**Review range:** `dc07185..f0f20d3`

## Important findings addressed

1. `cashTransactionBodySchema` now requires a trimmed, non-empty `description` and accepts only real calendar dates in strict `YYYY-MM-DD` form. Manual dates are normalized to UTC midnight before persistence.
2. `GET /finance/transactions` now validates and applies the approved optional `from`, `to`, `type`, and `origin` filters. The service keeps `organizationId` in the same Prisma predicate, uses an inclusive `to` day, and preserves date/creation descending order. The cash-book client now emits the same `from`/`to` names.
3. Finance summary, cashflow, and DRE month windows now use UTC boundaries consistently with normalized date-only manual entries. The regression places transactions at UTC midnight on the first day of the month and verifies all three aggregates under `TZ=America/Sao_Paulo`.
4. Both authenticated `/home` tables now use `responsive-table` and explicit `data-label` cells. Mobile Playwright coverage now visits `/home`, checks the accepted quote row contract, and checks viewport overflow at 390px.
5. Cash-book filters, create-entry actions/form, and manual edit/delete controls now use `.no-print`. Print Playwright coverage targets each named filter/action control directly and keeps the main ledger content visible.

## Regression evidence

- Red phase confirmed missing descriptions and malformed dates returned `201`, GET filters returned unfiltered data/`200`, the client emitted `startDate`/`endDate`, and first-day transactions produced zero realized monthly totals in `America/Sao_Paulo`.
- Green focused server run: `46` tests passed across `finance.service.test.ts` and `finance.routes.test.ts` against PostgreSQL `constru_manager_test` on port `5433`.
- Green client run: `4` files / `22` tests passed.
- Server and client production builds completed successfully.
- E2E TypeScript check completed successfully with `npx tsc --noEmit -p e2e/tsconfig.json`.

## Environment note

Runtime Playwright was not used as the completion gate for this fix pass. The branch already documents the accepted environment blocker where global setup reaches `POST /auth/login` and receives `404`; the requested E2E TypeScript gate is green.

## Scope hygiene

Pre-existing worktree changes in `.claude/settings.local.json`, `test-results/.last-run.json`, `.impeccable/`, `PRODUCT.md`, `changelog.html`, and `server/tsconfig.tsbuildinfo` remain outside this fix and must not be staged.
