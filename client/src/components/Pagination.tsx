import './ui.css'

interface Props {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
}

export function Pagination({ total, page, pageSize, onPageChange }: Props) {
  const totalPages = Math.ceil(total / pageSize)
  if (totalPages <= 1) return null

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

  const first = (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)

  return (
    <nav className="pagination" aria-label="Paginação">
      <span className="pagination__count">{first}–{last} de {total}</span>
      <div className="pagination__pages">
        <button type="button" className="pagination__btn" disabled={page === 1} onClick={() => onPageChange(page - 1)} aria-label="Página anterior">‹</button>
        {pages.map((p, i) =>
          p === '...'
            ? <span key={`e${i}`} className="pagination__gap" aria-hidden="true">…</span>
            : (
              <button
                key={p}
                type="button"
                className="pagination__btn"
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Página ${p}`}
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            )
        )}
        <button type="button" className="pagination__btn" disabled={page === totalPages} onClick={() => onPageChange(page + 1)} aria-label="Próxima página">›</button>
      </div>
    </nav>
  )
}
