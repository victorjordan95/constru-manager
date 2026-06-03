# Cantrus — Public Quote Page Impeccable Pass

**Date**: 2026-06-03
**Critique baseline**: 20/40 — `.impeccable/critique/2026-06-03T17-17-05Z__client-src-pages-public-publicquotepage-tsx.md`
**Scope**: Visual polish + behavioral UX. No new backend endpoints, no PDF export, no request-changes feature.

---

## Step 1: Token System (app-wide, `tokens.scss`)

**Why first**: PublicQuotePage must inherit correct color values, not bake in new magic numbers.

### Changes to `client/src/styles/tokens.scss`

1. Replace `--color-primary: #2C5282` (first-order SaaS blue) with a deeper, less generic navy in OKLCH.
   - Target: `oklch(34% 0.075 252deg)` — perceptually `#1e3a5f`, the darkest value already in use on the quote page. This anchors the brand color on the darker end, giving it more authority.
   - All components using `var(--color-primary)` (sidebar, buttons, interactive) inherit this without file changes.

2. Add document-surface tokens (for use on the public quote page and future print/export surfaces):
   - `--color-doc-heading`: `#1e3a5f` (the canonical brand navy)
   - `--color-doc-table-head`: same as `--color-doc-heading` (remove the `#32507a` variant)
   - `--color-doc-row-alt`: `#f5f8ff` (keep, it's fine)
   - `--color-doc-border`: `#e5e7eb` (keep)
   - `--color-doc-muted`: `#6b7280` (keep)
   - `--color-doc-body`: `#374151` (keep)

3. Resolve amber/warning conflict:
   - `--color-warning` stays `#B7791F` (muted amber)
   - Landing page CTA (`#f59e0b`) is intentional and scoped to `[data-page="landing"]` — no token needed, but add a comment in `tokens.scss` noting the intentional separation.

### What does NOT change

- `--color-success`, `--color-danger`, spacing, font tokens — untouched.
- LandingPage.css is intentionally separate (dark theme, scoped).
- Every existing `var(--color-primary)` reference across the app auto-updates via the token change.

---

## Step 2: PublicQuotePage Typography (`typeset`)

Collapse 13+ font-size values to a 4-level scale. All sizes defined as constants at the top of the component, not inline per element.

| Role | Value | Used for |
|---|---|---|
| `fs-meta` | `0.75rem` | Labels, quote number eyebrow, footer, kit badge |
| `fs-body` | `0.875rem` | Item table, clause text, section footer, greeting, meta client |
| `fs-sub` | `1rem` | Section labels, accept button, mobile org name |
| `fs-display` | `1.5rem` | Quote number |

Remove: 0.72, 0.78, 0.8, 0.82, 0.85, 0.95, 1.05, 1.25, 1.4 — all collapse into the nearest level.

---

## Step 3: PublicQuotePage Harden (accept flow + states)

### Accept flow (P0)

Replace the single button with a two-phase inline flow:

**Phase 1 (default)**: Accept button as today.
**Phase 2 (after tap)**: Button replaced by an inline confirmation panel — no modal, no page navigation:

```
╔════════════════════════════════════════╗
║  Confirmar aceite                      ║
║  [Project name] — [Total value]        ║
║  Ao confirmar, registramos seu aceite. ║
║  [Cancelar]    [Confirmar aceite →]    ║
╚════════════════════════════════════════╝
```

"Cancelar" returns to phase 1. "Confirmar aceite" fires `handleAccept()`. The accepted success box remains unchanged.

### Loading state (P1)

Replace `<p>Carregando orçamento...</p>` with a skeleton that matches the document structure:
- Header skeleton: two gray bars (logo placeholder + org info placeholder)
- Thin divider placeholder
- Meta skeleton: two short bars
- Content skeleton: 4 table-row bars
- No spinner. Gray animated bars (`@keyframes shimmer`).

### Error/expired states (P1)

Both render within the document frame (same `documentStyle` card), not floating centered text:

**Not found**: Document frame with a neutral icon, "Este orçamento não foi encontrado ou o link expirou." and "Se você recebeu este link por engano, entre em contato com o contratante."

**Expired/rejected**: Within the document, below the quote metadata (org header visible), show: "Este orçamento não está disponível para aceite." + contractor contact info (phone/email from `org`) always visible.

---

## Step 4: PublicQuotePage Polish

1. Remove the gradient separator `linear-gradient(90deg, #1e3a5f 0%, #3b82f6 100%)` — replace with `2px solid var(--color-doc-heading)`.
2. Remove `[kit]` tag from item names in `ItemTable` — clients don't need to know.
3. Fix custom clauses `<ol>`: add `listStyle: 'none'` to match `selectedClauses`.
4. Replace unicode `✓` in success box with an inline SVG checkmark.
5. Footer: drop `fontWeight: 700` on the muted gray Cantrus link — use brand color `var(--color-doc-heading)` at normal weight instead.
6. Mobile CSS: migrate from the injected `<style>` string to Tailwind-style or inline `@media` using a `<style>` in the document `<head>` is acceptable here since the component is standalone — keep the string but add `/* eslint-disable */` and a `/* no-tailwind: standalone public page */` comment.
7. Accept button `cursor: 'not-allowed'` → `cursor: 'wait'` during submitting.

---

## Out of scope

- PDF download
- Request-changes / revision flow
- Version number display (no version shown to client)
- Validity date field
- Contractor contact fallback guarantee (requires org settings, not UI scope)

---

## Files touched

| File | Change |
|---|---|
| `client/src/styles/tokens.scss` | Step 1 |
| `client/src/pages/public/PublicQuotePage.tsx` | Steps 2, 3, 4 |

No other files.
