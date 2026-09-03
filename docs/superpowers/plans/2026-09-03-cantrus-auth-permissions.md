# Cantrus Auth, Sessions and Permissions Implementation Plan

> **Execution note:** This plan is the implementation contract for Fase 1 PR3. Execute in the PR3 worktree, preserve compatibility with existing test fixtures, and stop at each verification gate.

## Goal

Close PRD epics 1.2 and 1.3 by making authentication session-aware and revocable, rotating refresh tokens safely, making password changes invalidate sessions, and enforcing the role matrix consistently in the frontend while retaining API authorization as the source of truth.

## Constraints and decisions

- Use the existing JWT + httpOnly refresh-cookie architecture.
- Persist only a SHA-256 hash of refresh tokens; never log or persist the raw token.
- New login and refresh tokens include a `sessionId` claim and are checked against the database.
- Keep legacy test-created JWTs without `sessionId` temporarily compatible; their access remains protected by the existing PR2 user/org checks.
- Refresh rotation is one-time use: the old session token is revoked before a replacement is created; replay returns a generic token-reuse error.
- Logout revokes the persistent session, which makes the access token unusable on the next authenticated request.
- Forgot-password keeps a generic response; reset-password consumes the token atomically and revokes all user sessions.
- Frontend guards improve UX but do not replace backend authorization.
- PR3 does not change signup, billing, public quote links, or visual layouts.

## Current gaps confirmed by audit

- Refresh-token blacklist is process-local and refresh does not rotate the cookie.
- Refresh does not validate the user/session in the database.
- Logout cannot revoke an already-issued access token.
- Password reset and password change do not revoke sessions transactionally.
- Several authenticated frontend routes have no role guard.
- `SUPER_ADMIN` still sees tenant `/users` and is treated as a tenant quote editor in places, while PR2 restricts `/users` to `ADMIN`.

## Implementation sequence

### 1. Add persistent session primitives (TDD)

1. Add service tests for SHA-256 token hashing, expiration extraction, and optional `sessionId` claims. Run the focused tests and confirm the new expectations fail.
2. Add `AuthSession` to Prisma with `userId`, unique `tokenHash`, `expiresAt`, nullable `revokedAt`, nullable `lastUsedAt`, `createdAt`, cascade delete, and indexes for user/revocation and expiry. Add the inverse relation to `User`.
3. Generate a named Prisma migration and run it against the test database. Do not edit generated SQL by hand unless Prisma requires a safe compatibility adjustment.
4. Extend JWT payload types and auth service helpers with `sessionId?: string`, `hashRefreshToken`, and a token-expiration helper. Keep old payload fixtures compiling.
5. Run auth service tests, server typecheck/build, and migration validation.

### 2. Make login, refresh, and logout session-aware (TDD)

1. Add route/controller tests covering: login creates one session with a hashed token; refresh accepts an active session and rotates it; replay of the old refresh token is denied; expired/revoked sessions are denied; inactive users are denied; logout revokes the session and clears the cookie.
2. Run the focused auth tests and confirm they fail against the current implementation.
3. On login, create a random session id, sign access and refresh JWTs with it, derive `expiresAt` from the refresh claim, and persist the refresh-token hash.
4. On refresh, verify the JWT, require its session id, load the session and user, validate expiry/revocation/role/org state, atomically revoke the old session record, create the replacement, and set a replacement cookie. Preserve the in-memory blacklist for immediate compatibility and return stable non-sensitive errors.
5. In logout, revoke the identified persistent session (and retain the existing blacklist/clear-cookie behavior). Make the operation idempotent.
6. Update `authenticate` to validate a session whenever the access token has a `sessionId`; preserve no-session legacy-token compatibility for existing fixtures.
7. Run the focused tests, the full server suite, build, and the auth E2E flow.

### 3. Close password-reset and password-change gaps (TDD)

1. Add tests for reset-token one-use concurrency, expiry, missing user, and session revocation; add tests that a successful change-password revokes all sessions.
2. Run the focused password tests and confirm they fail before implementation.
3. Implement reset-password in one transaction: atomically claim the matching unused/unexpired token, update the password, and revoke all user sessions. Reject a second/concurrent use with the existing generic invalid-token contract.
4. Implement change-password in one transaction after validating the current password; update the hash and revoke all sessions. The current request may finish, but subsequent requests with old tokens must be denied.
5. Run password tests, full server tests, build, and E2E.

### 4. Enforce the role matrix in frontend routes (TDD)

1. Add a small pure permissions module and tests for every PRD role group: sales/admin clients, admin products/kits, finance/admin expenses and finance, admin/sales quotes, and admin-only users/settings.
2. Add route-level guards to clients, products, kits, quotes, expenses, finance, users, organizations, settings, clauses, and their create/edit/detail child routes. Keep authenticated users without permission on the existing unauthorized path and avoid leaking data during loaders.
3. Remove the `SUPER_ADMIN` tenant `/users` menu item and remove `SUPER_ADMIN` from tenant quote editing/name permissions.
4. Run client tests, lint, and production build.

### 5. Integration and release gate

1. Run the complete server suite against PostgreSQL, Prisma migration deploy, client test/lint/build, and full E2E.
2. Inspect the diff for token leakage, missing tenant filters, incorrect role unions, migration drift, and unguarded routes.
3. Update the PR3 specification with actual verification evidence and create a PR3 baseline/wiki entry. Cross-link it from the wiki index and append the required session log.
4. Keep the branch isolated until PR3 is verified. Only then prepare the next PRD slice (commercial CRUD/quotes) with a new design and implementation plan.

## Verification commands

Run from the PR3 worktree unless a command says otherwise:

```powershell
npm test --prefix server -- --runInBand
npm run build --prefix server
npm test --prefix client -- --run
npm run lint --prefix client
npm run build --prefix client
npm run e2e --prefix .
```

For database-dependent checks, use the existing PostgreSQL test compose setup and ensure migrations are deployed before tests. Record exact pass counts and any warnings in the PR3 spec and wiki.

## Acceptance criteria

- New login/refresh tokens are bound to a persisted session.
- Refresh rotation is atomic and replay of a rotated token is denied.
- Logout, reset-password, and change-password revoke sessions.
- Access-token middleware denies revoked/inactive/moved users while preserving legacy fixture compatibility.
- Frontend role guards cover every PRD Fase 1 route group and do not grant tenant privileges to `SUPER_ADMIN`.
- Server, client, migration, and E2E verification are green with no unreviewed security regression.
