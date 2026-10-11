import type { CSSProperties } from 'react'

/* Row actions repeat on every line of a table, so they stay quiet: outlined,
   neutral, small. A page keeps at most one solid primary (its header action).
   Same look as `.p-btn--secondary.p-btn--sm` in components/ui.css, for pages
   that still compose buttons from inline style objects. */
export const btnRow: CSSProperties = {
  minHeight: 32,
  padding: '4px 12px',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 6,
  background: 'var(--color-surface)',
  color: 'var(--color-neutral-800)',
  fontSize: '0.8125rem',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
}

/** Destructive row action: red text, no fill, so it reads as "careful" without shouting on every row. */
export const btnRowDanger: CSSProperties = {
  ...btnRow,
  borderColor: 'transparent',
  background: 'transparent',
  color: 'var(--color-danger-text)',
}

/** Positive row action (accept): outlined in the success color instead of a solid green block. */
export const btnRowSuccess: CSSProperties = {
  ...btnRow,
  borderColor: 'var(--color-success)',
  color: 'var(--color-success)',
}
