## Implementation Summary

- Added tenant ownership to `CashTransaction` in Prisma with `organizationId`, `category`, `createdAt`, and the requested `(organizationId, date)` plus `(organizationId, type, date)` indexes.
- Added migration `20260824170000_manual_cash_transactions` to backfill legacy transaction organization ownership from installment quote organization or fixed expense organization, then fail hard if any row remains unmapped before enforcing the foreign key and non-null constraint.
- Added manual transaction validation/types plus `GET/POST/PUT/DELETE /finance/transactions` controller, route, and service support. Manual creates force `origin: 'MANUAL'`; update/delete are organization-scoped and reject automatic rows with `AUTOMATIC_TRANSACTION`.
- Updated existing finance reads (`summary`, `cashflow`, `DRE`) to use `CashTransaction.organizationId`, which includes manual transactions in totals while preserving the existing automatic installment/expense flows.
- Updated `payInstallment` and `payExpenseLog` to stamp `organizationId`, and expense log payments now also stamp `category`.
- Added test coverage for manual transaction response serialization, manual CRUD route cases, spoofed origin rejection-by-overwrite, automatic mutation rejection, missing record handling, and cross-organization isolation.

## Tests and Verification

- `cd server && npx prisma generate`
  - Status: PASS
  - Output: Prisma Client v6.19.3 generated successfully from `src/prisma/schema.prisma`.

- `cd server && npm test -- --runInBand src/features/finance/finance.service.test.ts src/features/finance/finance.routes.test.ts`
  - RED status: FAIL as expected before implementation.
  - RED evidence:
    - `TS2305`: `finance.service.test.ts` could not import missing `toCashTransactionResponse`.
    - `TS2339`: `finance.routes.test.ts` expected `organizationId` on `CashTransaction`, which did not exist yet.

- `cd server && npm test -- --runInBand src/features/finance/finance.service.test.ts`
  - GREEN status: PASS
  - Exact result: `Test Suites: 1 passed, 1 total` / `Tests: 6 passed, 6 total`
  - Note: Jest still logs dotenv injection from `.env`, but the test file passes.

- `cd server && npm test -- --runInBand src/features/finance/finance.service.test.ts src/features/finance/finance.routes.test.ts`
  - Post-implementation status: PARTIAL / BLOCKED
  - Exact blocker: `PrismaClientInitializationError` during `beforeAll` in `server/src/features/finance/finance.routes.test.ts:27`
  - Exact message: `Can't reach database server at 'localhost:5432'`
  - Impact: All route integration tests, including the new manual transaction CRUD coverage, are blocked until PostgreSQL is available.
  - Non-database compile portion is now green; the remaining failures are environment-only.

- `cd server && npm run build`
  - Status: PASS
  - Output: `tsc` completed successfully with no TypeScript errors.

## TDD RED/GREEN Evidence

- RED:
  - Wrote the new finance tests first in `finance.service.test.ts` and `finance.routes.test.ts`.
  - Ran the focused suite before implementation and captured the expected failures for the missing transaction serializer and missing tenant-owned transaction fields.

- GREEN:
  - Implemented the minimum service/controller/schema changes required to satisfy the new manual transaction contract.
  - Regenerated Prisma Client.
  - Re-ran the focused suite and confirmed the pure/service tests pass.
  - Re-ran the combined focused suite and confirmed the only remaining failures are PostgreSQL connectivity, not TypeScript or contract mismatches.

## Files Changed

- `server/src/prisma/schema.prisma`
- `server/src/prisma/migrations/20260824170000_manual_cash_transactions/migration.sql`
- `server/src/features/finance/finance.types.ts`
- `server/src/features/finance/finance.service.ts`
- `server/src/features/finance/finance.controller.ts`
- `server/src/features/finance/finance.routes.ts`
- `server/src/features/finance/finance.service.test.ts`
- `server/src/features/finance/finance.routes.test.ts`

## Self-Review

- The manual transaction API is tenant-safe at the service boundary because every list/update/delete lookup is filtered by authenticated `organizationId`.
- Existing automatic transaction creation flows were preserved and now stamp tenant ownership explicitly.
- Finance totals now use `CashTransaction.organizationId`, which simplifies queries and ensures manual transactions participate in balance/cashflow/DRE calculations.
- The migration is intentionally strict: if any legacy cash transaction cannot be traced to an organization, migration execution stops instead of silently leaving orphaned financial rows.

## Concerns

- PostgreSQL is unavailable at `localhost:5432`, so route-level integration coverage and migration execution against a live database remain unverified in this environment.
- The combined Jest run prints dotenv’s startup log line; it does not fail the suite, but the output is not fully pristine.
- The report references the final commit message; the exact hash is supplied in the task handoff after commit creation.

## Commit

- `feat: add manual cash transaction api`

---

## Review Fix Round 1

### Finding

- `updateManualCashTransaction` and `deleteManualCashTransaction` performed the final Prisma mutation with `where: { id }` after a tenant-scoped lookup. That preserved behavior for the common path, but the final write itself was not tenant-scoped, which violated the brief's tenant-safety rule.

### Root Cause

- The first implementation scoped the authorization/existence check to `organizationId` but then used Prisma's unique-id mutation APIs for the write step.
- Because `id` is globally unique, the code still targeted the same row, but the database write no longer encoded tenant ownership as part of the mutation predicate.

### Fix

- Changed `updateManualCashTransaction` to run inside a transaction and use:
  - scoped lookup: `findFirst({ where: { id, organizationId } })`
  - scoped write: `updateMany({ where: { id, organizationId, origin: 'MANUAL' } })`
  - scoped refetch: `findFirst({ where: { id, organizationId } })`
- Changed `deleteManualCashTransaction` to run inside a transaction and use:
  - scoped lookup: `findFirst({ where: { id, organizationId } })`
  - scoped delete: `deleteMany({ where: { id, organizationId, origin: 'MANUAL' } })`
- This keeps the final mutation tenant-safe while staying compatible with Prisma's unique-constraint API surface.

### Regression Test

- Updated `server/src/features/finance/finance.routes.test.ts` with explicit cross-organization regression coverage:
  - cross-tenant `PUT /finance/transactions/:id` returns `404` and leaves the other organization's manual row unchanged
  - cross-tenant `DELETE /finance/transactions/:id` returns `404` and leaves the other organization's manual row intact

### Verification

- `cd server && $env:DATABASE_URL='postgresql://postgres:postgres@localhost:5433/constru_manager_test'; npm test -- --runInBand src/features/finance/finance.routes.test.ts`
  - Status: PASS
  - Exact result: `Test Suites: 1 passed, 1 total` / `Tests: 28 passed, 28 total`

- `cd server && $env:DATABASE_URL='postgresql://postgres:postgres@localhost:5433/constru_manager_test'; npm test -- --runInBand src/features/finance/finance.service.test.ts`
  - Status: PASS
  - Exact result: `Test Suites: 1 passed, 1 total` / `Tests: 6 passed, 6 total`

- `cd server && $env:DATABASE_URL='postgresql://postgres:postgres@localhost:5433/constru_manager_test'; npm test -- --runInBand src/features/finance/finance.service.test.ts src/features/finance/finance.routes.test.ts`
  - Status: PASS
  - Exact result: `Test Suites: 2 passed, 2 total` / `Tests: 34 passed, 34 total`

- `cd server && npm run build`
  - Status: PASS

### Files Changed In Fix Round

- `server/src/features/finance/finance.service.ts`
- `server/src/features/finance/finance.routes.test.ts`
