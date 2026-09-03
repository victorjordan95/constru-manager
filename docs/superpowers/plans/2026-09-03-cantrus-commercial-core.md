# Cantrus Commercial Core Implementation Plan

> Execute in `codex/cantrus-pr4-commercial`. Follow TDD and stop at each verification gate.

## Goal

Make the existing clients/products/kits/quotes core satisfy Fase 1 CRUD and basic quote acceptance without allowing archived edits, duplicate identifiers to become server errors, whitespace-only names, or negative quote totals.

## Tasks

### 1. Client CRUD invariants

1. Add failing tests for whitespace-only names, duplicate tax ID on update, and update of an archived client.
2. Trim/validate names in the schema, scope update to active records, and translate `P2002` on update to `409 DUPLICATE_TAX_ID`.
3. Run focused client tests and the server build.

### 2. Product and kit CRUD invariants

1. Add failing tests for whitespace-only product/kit names and editing archived products/kits.
2. Normalize names and require active records in update operations; keep soft-delete behavior.
3. Run focused tests and build.

### 3. Basic quote financial/state invariants

1. Add failing service/route tests for discount above the computed base and for adding a version or editing clauses/name after a final decision.
2. Return stable `INVALID_DISCOUNT` for invalid totals; preserve current integer-cent calculations.
3. Reject new versions and mutable metadata changes on `ACCEPTED`/`CLIENT_ACCEPTED` quotes with a stable `QUOTE_IMMUTABLE` contract.
4. Add regression test that duplicate quotes preserve the source name and remain independent.
5. Run focused quote tests.

### 4. Integration gate

1. Run Prisma status, full server tests/build, full client tests/lint/build, and E2E.
2. Update the PR4 spec/baseline/wiki and record exact evidence.
3. Commit the branch and prepare the next design for Fase 2 professional quote approval.

## Acceptance criteria

- Archived client/product/kit cannot be edited or returned by active CRUD routes.
- Duplicate client tax identifiers use a documented 409 response on create and update.
- Whitespace-only names fail validation consistently.
- No quote with a discount above its computed base is persisted.
- Final-decision quotes retain immutable commercial content.
- Quote duplication preserves the name and creates a separate number/entity.
- All automated gates pass with no migration drift.
