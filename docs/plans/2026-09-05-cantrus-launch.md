# Cantrus launch implementation plan

Reference: [PRD](../PRD_CANTRUS_LANCAMENTO.md). Execute in this task; production changes are authorized after validation.

1. Establish isolated PostgreSQL 16 and run all existing migrations/tests. Repair reproduced failures and audit gaps, including dependency advisories.
2. Add additive schema for cost budgets, commitments and change orders. Validate constraints and tenant boundaries using integration tests.
3. Implement cost APIs, transaction-safe payment/cancellation and margin calculations. Add work detail panels and CSV preview/import/export with unit and integration coverage.
4. Implement immutable shared change orders and public acceptance. Verify concurrency, expiration, payment ledger consistency, permissions and cross-tenant denial.
5. Add mobile-friendly interactions and a reform stage starter. Exercise authenticated and public workflows in local browser E2E, including role restrictions and errors.
6. Run lint, types, builds, unit/integration/E2E suites, dependency audits and a local database backup/restore. Update audit evidence.
7. Review the complete diff, preserve unrelated changes, commit the release, merge into local main and push. Verify Railway migrations/health and Vercel deployments at the released commit.
8. Navigate production using isolated synthetic data, record evidence, update documentation and the knowledge wiki/session log.

Acceptance gates are those in the PRD. Never replace a failing test with a weaker assertion solely to pass the release. External features in P1/P2 remain explicitly planned rather than simulated.
