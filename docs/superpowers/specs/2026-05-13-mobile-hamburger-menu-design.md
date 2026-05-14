# Mobile Hamburger Menu — Design Spec

**Date:** 2026-05-13  
**Status:** Approved

## Problem

The application has a fixed 240px sidebar that is always visible. On mobile screens the sidebar pushes the content area to a very narrow width, making the app unusable on phones.

## Goal

Make the app fully usable on mobile (< 768px) by hiding the sidebar behind a hamburger menu button. Desktop behavior (≥ 768px) remains unchanged.

## Approach

React state + CSS classes in `index.css`. Chosen over pure-CSS hacks (inaccessible) and full-inline-styles (unmaintainable transitions).

## Breakpoint

`768px` — mobile below, desktop at or above.

## Visual Design

### Desktop (≥ 768px)
No change. Sidebar fixed at 240px on the left, main content fills the rest.

### Mobile (< 768px)

**Closed state:**
```
┌──────────────────────────────────┐
│ [☰] Constru Manager              │  ← sticky topbar
├──────────────────────────────────┤
│                                  │
│   page content (full width)      │
│                                  │
└──────────────────────────────────┘
```

**Open state:**
```
┌──────────────────────────────────┐
│ [×] Constru Manager              │
├────────────┬─────────────────────┤
│ Clientes   │░░░░░░░░░░░░░░░░░░░░│
│ Produtos   │░░ dark backdrop  ░░░│
│ Kits       │░░ (click closes) ░░░│
│ ...        │                     │
│ [Sair]     │                     │
└────────────┴─────────────────────┘
```

## Components Changed

### `client/src/layouts/AppLayout.tsx`

- Add `const [isOpen, setIsOpen] = useState(false)`
- Add `useEffect` listening to route location changes → `setIsOpen(false)` on change
- Render a sticky `.app-topbar` div **only on mobile** (CSS hides it on desktop) containing:
  - Hamburger/close button (`.hamburger`) with `aria-label` and `aria-expanded`
  - Brand name / logo
- Add class `sidebar` to the `<nav>` element
- Add class `sidebar--open` to `<nav>` when `isOpen === true`
- Render `.sidebar-backdrop` div when `isOpen === true`; clicking it calls `setIsOpen(false)`
- Each `<Link>` onClick calls `setIsOpen(false)`

### `client/src/index.css`

New classes:

```css
/* Mobile topbar */
.app-topbar {
  display: none; /* hidden on desktop */
}

/* Sidebar base */
.sidebar { /* no change on desktop */ }

/* Backdrop */
.sidebar-backdrop {
  display: none;
}

/* Hamburger button */
.hamburger { ... }

@media (max-width: 767px) {
  .app-topbar {
    display: flex;
    position: sticky;
    top: 0;
    z-index: 100;
    background: var(--color-primary);
    color: var(--color-surface);
    padding: var(--space-1) var(--space-2);
    align-items: center;
    gap: var(--space-2);
  }

  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    height: 100vh;
    z-index: 200;
    transform: translateX(-100%);
    transition: transform 0.25s ease;
  }

  .sidebar--open {
    transform: translateX(0);
  }

  .sidebar-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 199;
  }
}
```

## Accessibility

- Hamburger button: `aria-label="Abrir menu"` / `"Fechar menu"` depending on state
- `aria-expanded={isOpen}` on the button
- Focus trap is not required for MVP (sidebar is a simple nav drawer, not a modal dialog)

## Out of Scope

- Animations beyond slide-in/slide-out
- Swipe gesture to close
- Focus trap inside the drawer
- Any changes to page content layout beyond the topbar padding adjustment
