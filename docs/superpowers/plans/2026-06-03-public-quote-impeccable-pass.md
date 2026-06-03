# PublicQuotePage Impeccable Pass — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise `PublicQuotePage.tsx` from 20/40 heuristic score by fixing color tokens app-wide, collapsing typography to a 4-level scale, adding an inline accept confirmation flow, structured loading/error states, and a final polish pass.

**Architecture:** Two files only. `tokens.scss` gets color fixes first so the page inherits correct values. `PublicQuotePage.tsx` then receives four focused passes in order: typeset → accept flow → loading/error states → polish details. No new components, no new routes, no backend changes.

**Tech Stack:** React 18, TypeScript, Vite, SCSS (tokens file only), Vitest (existing utility tests used as regression check).

---

### Task 1: Update color tokens

**Files:**
- Modify: `client/src/styles/tokens.scss`

- [ ] **Step 1.1: Replace `--color-primary` and its variants**

In `client/src/styles/tokens.scss`, replace the entire Primary block:

```scss
  // Primary — brand navy (was #2C5282, first-order SaaS blue)
  --color-primary:       #1e3a5f;
  --color-primary-light: #3b6da8;
  --color-primary-bg:    #eaf1fb;
```

- [ ] **Step 1.2: Add document-surface tokens after the Neutral block**

```scss
  // Document surface — proposal/print surfaces (PublicQuotePage)
  --color-doc-heading: #1e3a5f;  /* canonical brand navy */
  --color-doc-row-alt: #f5f8ff;
  --color-doc-border:  #e5e7eb;
  --color-doc-muted:   #6b7280;
  --color-doc-body:    #374151;
  --color-doc-faint:   #9ca3af;
```

- [ ] **Step 1.3: Add warning/amber separation comment**

After the Warning block, add:

```scss
  // Note: LandingPage uses #f59e0b (bright amber) scoped to [data-page="landing"].
  // This is a brand accent intentionally separate from --color-warning.
```

- [ ] **Step 1.4: Build check**

```bash
cd client && npm run build
```

Expected: Build completes, no errors. Existing `var(--color-primary)` references in the app (sidebar, topbar) now render with the deeper navy — no file changes needed for those.

- [ ] **Step 1.5: Commit**

```bash
git add client/src/styles/tokens.scss
git commit -m "design(tokens): deepen brand navy to #1e3a5f, add doc-surface tokens"
```

---

### Task 2: Typeset — collapse to 4-level font scale

**Files:**
- Modify: `client/src/pages/public/PublicQuotePage.tsx`

- [ ] **Step 2.1: Add font-size constants at top of file, after imports**

```tsx
// ── Typography scale (4 levels) ────────────────────────────────────────────
const FS_META    = '0.75rem'   // labels, eyebrows, footer
const FS_BODY    = '0.875rem'  // table cells, clauses, greeting, meta
const FS_SUB     = '1rem'      // section headers, accept button
const FS_DISPLAY = '1.5rem'    // quote number
```

- [ ] **Step 2.2: Replace all hardcoded font sizes in inline styles**

Replace every `fontSize: '...'` in the JSX and style objects with the matching constant:

| Old value | Replace with |
|---|---|
| `'0.72rem'` | `FS_META` |
| `'0.75rem'` | `FS_META` |
| `'0.78rem'` | `FS_META` |
| `'0.8rem'` | `FS_BODY` |
| `'0.82rem'` | `FS_BODY` |
| `'0.85rem'` | `FS_BODY` |
| `'0.875rem'` | `FS_BODY` |
| `'0.95rem'` | `FS_SUB` |
| `'1rem'` | `FS_SUB` |
| `'1.05rem'` | `FS_SUB` |
| `'1.25rem'` | `FS_DISPLAY` |
| `'1.4rem'` | `FS_DISPLAY` |
| `'1.5rem'` | `FS_DISPLAY` |

Also update font sizes inside the `mobileCSS` string literal:

| Old mobile value | New |
|---|---|
| `font-size: 0.82rem !important` (header-info) | `font-size: 0.875rem !important` |
| `font-size: 1rem !important` (header-info-name) | keep as `1rem !important` |
| `font-size: 1.25rem !important` (quote-number) | `font-size: 1.5rem !important` |
| `font-size: 0.82rem !important` (greeting) | `font-size: 0.875rem !important` |
| `font-size: 0.8rem !important` (section-footer) | `font-size: 0.875rem !important` |

- [ ] **Step 2.3: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 2.4: Commit**

```bash
git add client/src/pages/public/PublicQuotePage.tsx
git commit -m "design(public-quote): collapse font sizes to 4-level scale (FS_META/BODY/SUB/DISPLAY)"
```

---

### Task 3: Harden — inline accept confirmation flow

**Files:**
- Modify: `client/src/pages/public/PublicQuotePage.tsx`

- [ ] **Step 3.1: Add `isConfirming` state**

Inside `PublicQuotePage`, add alongside the existing state declarations:

```tsx
const [isConfirming, setIsConfirming] = useState(false)
```

- [ ] **Step 3.2: Replace the accept button block**

Locate the section that currently renders:

```tsx
{acceptError && (
  <p style={{ color: '#dc2626', fontSize: '0.875rem', marginBottom: 12 }}>{acceptError}</p>
)}
<button
  className="pq-accept-btn"
  onClick={() => void handleAccept()}
  ...
>
  {accepting ? 'Confirmando...' : 'Aceitar este orçamento'}
</button>
```

Replace the entire `<>…</>` fragment (the one inside the ternary after `isExpiredOrRejected`) with:

```tsx
<>
  {acceptError && (
    <p style={{ color: 'var(--color-danger)', fontSize: FS_BODY, marginBottom: 12 }}>
      {acceptError}
    </p>
  )}
  {isConfirming ? (
    <div style={{
      border: '1px solid var(--color-doc-border)',
      borderRadius: 8,
      padding: '20px 24px',
      background: 'var(--color-primary-bg)',
      maxWidth: 400,
      margin: '0 auto',
      textAlign: 'left',
    }}>
      <p style={{ fontWeight: 700, fontSize: FS_SUB, color: 'var(--color-doc-heading)', margin: '0 0 4px' }}>
        Confirmar aceite
      </p>
      <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-body)', margin: '0 0 16px', lineHeight: 1.5 }}>
        <strong>{quote.name ?? 'Orçamento'}</strong>
        {quote.activeVersion && (
          <> &mdash; <strong>{formatCurrency(quote.activeVersion.total)}</strong></>
        )}
        <br />
        Ao confirmar, registramos seu aceite e notificamos o contratante.
      </p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        <button
          onClick={() => setIsConfirming(false)}
          style={{
            background: 'none',
            border: '1px solid var(--color-doc-border)',
            borderRadius: 6,
            padding: '9px 20px',
            fontSize: FS_BODY,
            cursor: 'pointer',
            color: 'var(--color-doc-muted)',
          }}
        >
          Cancelar
        </button>
        <button
          className="pq-accept-btn"
          onClick={() => void handleAccept()}
          disabled={accepting}
          style={{
            background: 'var(--color-success)',
            color: '#fff',
            border: 'none',
            borderRadius: 6,
            padding: '9px 20px',
            fontSize: FS_BODY,
            fontWeight: 700,
            cursor: accepting ? 'wait' : 'pointer',
            letterSpacing: '0.02em',
            opacity: accepting ? 0.7 : 1,
          }}
        >
          {accepting ? 'Confirmando...' : 'Confirmar aceite →'}
        </button>
      </div>
    </div>
  ) : (
    <button
      className="pq-accept-btn"
      onClick={() => setIsConfirming(true)}
      style={{
        background: 'var(--color-success)',
        color: '#fff',
        border: 'none',
        borderRadius: 6,
        padding: '12px 36px',
        fontSize: FS_SUB,
        fontWeight: 700,
        cursor: 'pointer',
        letterSpacing: '0.02em',
      }}
    >
      Aceitar este orçamento
    </button>
  )}
</>
```

- [ ] **Step 3.3: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3.4: Commit**

```bash
git add client/src/pages/public/PublicQuotePage.tsx
git commit -m "design(public-quote): inline accept confirmation panel (two-phase flow)"
```

---

### Task 4: Harden — loading skeleton + structured error/expired states

**Files:**
- Modify: `client/src/pages/public/PublicQuotePage.tsx`

- [ ] **Step 4.1: Append shimmer keyframes to the `mobileCSS` string**

Inside the `mobileCSS` template literal, before the closing backtick, append:

```css

  @keyframes shimmer {
    0%   { background-position: -400px 0; }
    100% { background-position:  400px 0; }
  }
  .pq-skeleton {
    background: linear-gradient(90deg, #e5e7eb 25%, #f3f4f6 50%, #e5e7eb 75%);
    background-size: 800px 100%;
    animation: shimmer 1.4s infinite linear;
    border-radius: 4px;
  }
```

- [ ] **Step 4.2: Replace plain-text loading state**

Replace:

```tsx
if (loading) {
  return (
    <div className="pq-outer" style={outerStyle}>
      <p style={{ color: '#6b7280', textAlign: 'center' }}>Carregando orçamento...</p>
    </div>
  )
}
```

With:

```tsx
if (loading) {
  return (
    <div className="pq-outer" style={outerStyle}>
      <div className="pq-doc" style={documentStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
          <div className="pq-skeleton" style={{ width: 140, height: 36 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
            <div className="pq-skeleton" style={{ width: 80, height: 12 }} />
            <div className="pq-skeleton" style={{ width: 120, height: 12 }} />
          </div>
        </div>
        <div style={{ height: 2, background: '#e5e7eb', marginBottom: 20 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="pq-skeleton" style={{ width: 80, height: 11 }} />
            <div className="pq-skeleton" style={{ width: 160, height: 13 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
            <div className="pq-skeleton" style={{ width: 60, height: 11 }} />
            <div className="pq-skeleton" style={{ width: 80, height: 24 }} />
          </div>
        </div>
        {[100, 80, 90, 70].map((w, i) => (
          <div key={i} className="pq-skeleton" style={{ width: `${w}%`, height: 14, marginBottom: 12 }} />
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4.3: Replace plain-text not-found state**

Replace:

```tsx
if (notFound || !quote) {
  return (
    <div className="pq-outer" style={outerStyle}>
      <p style={{ color: '#dc2626', textAlign: 'center' }}>Orçamento não encontrado ou link inválido.</p>
    </div>
  )
}
```

With:

```tsx
if (notFound || !quote) {
  return (
    <div className="pq-outer" style={outerStyle}>
      <div className="pq-doc" style={documentStyle}>
        <div style={{ textAlign: 'center', padding: '32px 0 16px' }}>
          <svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="var(--color-doc-border)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 12 }} aria-hidden>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="9" y1="13" x2="15" y2="13" />
          </svg>
          <p style={{ fontSize: FS_SUB, fontWeight: 700, color: 'var(--color-doc-heading)', margin: '0 0 8px' }}>
            Orçamento não encontrado
          </p>
          <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', lineHeight: 1.6, margin: 0 }}>
            Este link não é válido ou o orçamento foi removido.
            <br />
            Se você recebeu este link por engano, entre em contato com o contratante.
          </p>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4.4: Upgrade expired/rejected inline state**

Locate:

```tsx
) : isExpiredOrRejected ? (
  <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>
    Este orçamento não está mais disponível para aceite.
  </p>
```

Replace with:

```tsx
) : isExpiredOrRejected ? (
  <div style={{ textAlign: 'center' }}>
    <p style={{ color: 'var(--color-doc-muted)', fontSize: FS_BODY, margin: '0 0 8px' }}>
      Este orçamento não está disponível para aceite.
    </p>
    {(org?.phone || org?.email) && (
      <p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', margin: 0 }}>
        Dúvidas?{' '}
        {org?.phone && <strong style={{ color: 'var(--color-doc-body)' }}>{org.phone}</strong>}
        {org?.phone && org?.email && ' · '}
        {org?.email && <strong style={{ color: 'var(--color-doc-body)' }}>{org.email}</strong>}
      </p>
    )}
  </div>
```

- [ ] **Step 4.5: TypeScript check**

```bash
cd client && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 4.6: Commit**

```bash
git add client/src/pages/public/PublicQuotePage.tsx
git commit -m "design(public-quote): loading skeleton, structured not-found/expired states"
```

---

### Task 5: Polish pass

**Files:**
- Modify: `client/src/pages/public/PublicQuotePage.tsx`

- [ ] **Step 5.1: Replace gradient separator with solid rule**

Replace:

```tsx
<div style={{ height: 3, background: 'linear-gradient(90deg, #1e3a5f 0%, #3b82f6 100%)', margin: '0 0 20px' }} />
```

With:

```tsx
<div style={{ height: 2, background: 'var(--color-doc-heading)', margin: '0 0 20px' }} />
```

- [ ] **Step 5.2: Remove `[kit]` tag from ItemTable**

In the `ItemTable` component body, delete:

```tsx
{item.kit && <span style={{ fontSize: '0.7rem', color: '#9ca3af', marginLeft: 4 }}>[kit]</span>}
```

- [ ] **Step 5.3: Fix custom clauses `<ol>`**

Locate the `<ol>` used for `customClausesText` split lines. Replace:

```tsx
<ol style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
```

With:

```tsx
<ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
```

- [ ] **Step 5.4: Replace unicode checkmark with SVG in success box**

Replace:

```tsx
<p style={{ fontSize: '1.05rem', fontWeight: 700, color: '#16a34a', margin: 0 }}>
  ✓ Orçamento aceito!
</p>
```

With:

```tsx
<p style={{ fontSize: FS_SUB, fontWeight: 700, color: 'var(--color-success)', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <polyline points="20 6 9 17 4 12" />
  </svg>
  Orçamento aceito!
</p>
```

Also update the accepted sub-text to use tokens:

```tsx
<p style={{ fontSize: FS_BODY, color: 'var(--color-doc-muted)', marginTop: 6, margin: '6px 0 0' }}>
  Sua confirmação foi registrada. Em breve entraremos em contato.
</p>
```

- [ ] **Step 5.5: Fix footer branding**

Replace:

```tsx
<span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>
  Gerado pelo{' '}
  <a
    href="https://constru-manager-theta.vercel.app"
    target="_blank"
    rel="noopener noreferrer"
    style={{ color: '#6b7280', fontWeight: 700, textDecoration: 'none' }}
  >
    Cantrus
  </a>
</span>
```

With:

```tsx
<span style={{ fontSize: FS_META, color: 'var(--color-doc-faint)' }}>
  Gerado pelo{' '}
  <a
    href="https://constru-manager-theta.vercel.app"
    target="_blank"
    rel="noopener noreferrer"
    style={{ color: 'var(--color-doc-heading)', textDecoration: 'none' }}
  >
    Cantrus
  </a>
</span>
```

- [ ] **Step 5.6: Sweep remaining hardcoded hex values with tokens**

Search the file for these hex strings and replace:

| Find | Replace with |
|---|---|
| `'#1e3a5f'` | `'var(--color-doc-heading)'` |
| `'#32507a'` | `'var(--color-doc-heading)'` |
| `'#374151'` | `'var(--color-doc-body)'` |
| `'#6b7280'` | `'var(--color-doc-muted)'` |
| `'#9ca3af'` | `'var(--color-doc-faint)'` |
| `'#e5e7eb'` | `'var(--color-doc-border)'` |
| `'#f5f8ff'` | `'var(--color-doc-row-alt)'` |
| `'#f0f5ff'` | `'var(--color-primary-bg)'` |
| `'#c7d9f8'` | `'var(--color-primary-light)'` |
| `'#dc2626'` | `'var(--color-danger)'` |
| `'#16a34a'` | `'var(--color-success)'` |
| `'#86efac'` | `'var(--color-success-bg)'` |
| `'#f0fdf4'` | `'var(--color-success-bg)'` |
| `'#ffffff'` | `'var(--color-surface)'` |
| `'#f8faff'` | `'var(--color-primary-bg)'` |

Note: hex values inside the `mobileCSS` string literal can use CSS custom properties too — they resolve against `:root` at runtime. Apply the same replacements there, except for the shimmer animation gradient (keep those literal grays).

Also update all `thStyle(...)` call-sites to pass `'var(--color-doc-heading)'` instead of `'#32507a'`:

```tsx
<th style={thStyle('var(--color-doc-heading)', 'left', 30)}>#</th>
<th style={thStyle('var(--color-doc-heading)', 'left')}>Descrição</th>
<th style={thStyle('var(--color-doc-heading)', 'right', 52)}>Qtd</th>
<th style={thStyle('var(--color-doc-heading)', 'right', 80)}>Unit.</th>
<th style={thStyle('var(--color-doc-heading)', 'right', 90)}>Total</th>
```

And the thead `<tr>` background:

```tsx
<tr style={{ background: 'var(--color-doc-heading)' }}>
```

- [ ] **Step 5.7: TypeScript check + existing tests**

```bash
cd client && npx tsc --noEmit && npm test
```

Expected: 0 TypeScript errors. Vitest: all existing utility tests pass (these test pure functions, not the component).

- [ ] **Step 5.8: Commit**

```bash
git add client/src/pages/public/PublicQuotePage.tsx
git commit -m "design(public-quote): polish — solid separator, remove [kit] tag, fix clause ol, SVG checkmark, full token sweep"
```

---

### Task 6: Visual verification + production build

- [ ] **Step 6.1: Start dev server**

```bash
cd client && npm run dev
```

Verify in the browser:

- [ ] App sidebar renders in deeper navy (darker than before — correct)
- [ ] Navigate to `/public/quotes/invalid-token` — see document-framed "Orçamento não encontrado" with SVG icon
- [ ] Test loading skeleton: temporarily add `await new Promise(r => setTimeout(r, 3000))` in the useEffect before `setLoading(false)`, reload, verify animated bars appear in document frame, then revert
- [ ] With a valid quote token: confirm document renders with consistent single-navy headers (no three-blues)
- [ ] Confirm no gradient bar (solid 2px rule instead)
- [ ] Tap "Aceitar este orçamento" — confirmation panel appears with project name and total
- [ ] Tap "Cancelar" — returns to single button
- [ ] Check typography feels balanced — no micro-text outliers

- [ ] **Step 6.2: Production build**

```bash
cd client && npm run build
```

Expected: Build completes, no errors, no unresolved CSS variable warnings.

- [ ] **Step 6.3: Commit any final fixes found during visual check**

```bash
git add -p
git commit -m "design(public-quote): visual check fixes"
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Task |
|---|---|
| Replace `--color-primary` #2C5282 | Task 1, Step 1.1 |
| Add `--color-doc-*` tokens | Task 1, Step 1.2 |
| Amber/warning separation comment | Task 1, Step 1.3 |
| Collapse 13+ font sizes to 4 levels | Task 2 |
| Two-phase inline accept flow (P0) | Task 3 |
| Loading skeleton (P1) | Task 4, Steps 4.1-4.2 |
| Structured not-found state (P1) | Task 4, Step 4.3 |
| Expired state with contact info (P1) | Task 4, Step 4.4 |
| Remove gradient bar | Task 5, Step 5.1 |
| Remove `[kit]` tag | Task 5, Step 5.2 |
| Fix custom clauses `<ol>` | Task 5, Step 5.3 |
| SVG checkmark in success box | Task 5, Step 5.4 |
| Footer branding fix | Task 5, Step 5.5 |
| Full hex-to-token sweep | Task 5, Step 5.6 |
| Out of scope: PDF, request-changes | — |

All spec requirements covered. No gaps.
