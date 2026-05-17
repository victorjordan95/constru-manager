import React from 'react'

interface Props {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
}

export function Pagination({ total, page, pageSize, onPageChange }: Props) {
  const totalPages = Math.ceil(total / pageSize)
  if (totalPages <= 1) return null

  const btn = (active: boolean, disabled: boolean): React.CSSProperties => ({
    background: active ? 'var(--color-primary)' : 'var(--color-surface)',
    color: active ? 'var(--color-surface)' : disabled ? 'var(--color-neutral-400)' : 'var(--color-neutral-700)',
    border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-neutral-300)'}`,
    borderRadius: 4,
    padding: '4px 10px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontWeight: active ? 700 : 400,
    fontSize: '0.875rem',
    minWidth: 34,
  })

  const pages: (number | '...')[] = []
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i)
  } else {
    pages.push(1)
    if (page > 3) pages.push('...')
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
    if (page < totalPages - 2) pages.push('...')
    pages.push(totalPages)
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: 'var(--space-2)', flexWrap: 'wrap' }}>
      <button disabled={page === 1} onClick={() => onPageChange(page - 1)} style={btn(false, page === 1)}>‹</button>
      {pages.map((p, i) =>
        p === '...'
          ? <span key={`e${i}`} style={{ padding: '4px 6px', color: 'var(--color-neutral-400)', alignSelf: 'center' }}>…</span>
          : <button key={p} onClick={() => onPageChange(p as number)} style={btn(p === page, false)}>{p}</button>
      )}
      <button disabled={page === totalPages} onClick={() => onPageChange(page + 1)} style={btn(false, page === totalPages)}>›</button>
    </div>
  )
}
