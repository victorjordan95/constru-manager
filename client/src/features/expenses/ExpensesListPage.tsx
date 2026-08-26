import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useExpenses, useDeleteExpense } from './hooks'
import { formatCurrency } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'

const ICON_EXPENSES = 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'

type SortKey = 'name' | 'dueDay'
type SortDir = 'asc' | 'desc'

const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

function SortableHeader({
  label, sortKey, currentSort, onSort,
}: {
  label: string
  sortKey: SortKey
  currentSort: { key: SortKey; dir: SortDir }
  onSort: (key: SortKey) => void
}) {
  const isActive = currentSort.key === sortKey
  return (
    <th
      onClick={() => onSort(sortKey)}
      style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
    >
      {label}{isActive ? (currentSort.dir === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  )
}

function ExpenseMobileSortControls({
  sort,
  onSortKeyChange,
  onSortDirectionToggle,
}: {
  sort: { key: SortKey; dir: SortDir }
  onSortKeyChange: (key: SortKey) => void
  onSortDirectionToggle: () => void
}) {
  return (
    <div className="responsive-table__mobile-sort no-print" style={mobileSortWrapStyle}>
      <label htmlFor="expenses-mobile-sort-key" style={mobileSortLabelStyle}>Ordenar despesas por</label>
      <div style={mobileSortControlsStyle}>
        <select
          id="expenses-mobile-sort-key"
          aria-label="Ordenar despesas por"
          value={sort.key}
          onChange={(event) => onSortKeyChange(event.target.value as SortKey)}
          style={mobileSortSelectStyle}
        >
          <option value="name">Nome</option>
          <option value="dueDay">Vencimento</option>
        </select>
        <button
          type="button"
          aria-label={sort.dir === 'asc' ? 'Alternar para ordem decrescente' : 'Alternar para ordem crescente'}
          onClick={onSortDirectionToggle}
          style={mobileSortButtonStyle}
        >
          {sort.dir === 'asc' ? 'Crescente ↑' : 'Decrescente ↓'}
        </button>
      </div>
    </div>
  )
}

function TypeBadge({ isRecurring }: { isRecurring: boolean }) {
  return (
    <span style={{
      background: isRecurring ? 'var(--color-neutral-200)' : 'var(--color-warning-bg)',
      color: isRecurring ? 'var(--color-neutral-600)' : 'var(--color-warning)',
      padding: '1px 6px', borderRadius: 10, fontSize: '0.72rem', fontWeight: 600,
      marginLeft: 6, whiteSpace: 'nowrap',
    }}>
      {isRecurring ? 'Recorrente' : 'Avulsa'}
    </span>
  )
}

function EndsAtBadge({ endsAt }: { endsAt: string | null }) {
  if (!endsAt) return <span style={{ color: 'var(--color-neutral-400)' }}>—</span>
  const date = new Date(endsAt.includes('T') ? endsAt : endsAt + 'T12:00:00')
  const now = new Date()
  const daysLeft = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  const label = date.toLocaleDateString('pt-BR')
  const isUrgent = daysLeft <= 30
  return (
    <span style={{
      background: isUrgent ? 'var(--color-warning-bg)' : 'var(--color-neutral-100)',
      color: isUrgent ? 'var(--color-warning)' : 'var(--color-neutral-500)',
      padding: '2px 8px', borderRadius: 10, fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      até {label}
    </span>
  )
}

function formatDueDate(dueDate: string): string {
  const d = new Date(dueDate.includes('T') ? dueDate : dueDate + 'T12:00:00')
  return d.toLocaleDateString('pt-BR')
}

export function ExpensesListPage() {
  usePageTitle('Despesas')
  const { data: expenses, isLoading, error } = useExpenses()
  const deleteMutation = useDeleteExpense()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'dueDay', dir: 'asc' })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [monthFilter, setMonthFilter] = useState<{ month: number; year: number } | null>(null)
  const PAGE_SIZE = 20

  const now = new Date()
  const [filterMonth, setFilterMonth] = useState(String(now.getMonth() + 1))
  const [filterYear, setFilterYear] = useState(String(now.getFullYear()))

  function handleSort(key: SortKey) {
    setSort((prev) => prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
    setPage(1)
  }

  function handleMobileSortKeyChange(key: SortKey) {
    setSort((prev) => (prev.key === key ? prev : { key, dir: 'asc' }))
    setPage(1)
  }

  function toggleMobileSortDirection() {
    setSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))
    setPage(1)
  }

  function handleSearch(value: string) { setSearch(value); setPage(1) }

  function applyMonthFilter() {
    const m = parseInt(filterMonth, 10)
    const y = parseInt(filterYear, 10)
    if (!isNaN(m) && !isNaN(y)) { setMonthFilter({ month: m, year: y }); setPage(1) }
  }

  function clearMonthFilter() { setMonthFilter(null); setPage(1) }

  const filteredExpenses = useMemo(() => {
    if (!expenses) return []
    let result = expenses
    if (search.trim()) {
      result = result.filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
    }
    if (monthFilter) {
      const { month, year } = monthFilter
      const start = new Date(year, month - 1, 1)
      const end = new Date(year, month, 1)
      result = result.filter((e) => {
        if (!e.isRecurring) {
          if (!e.dueDate) return false
          const d = new Date(e.dueDate.includes('T') ? e.dueDate : e.dueDate + 'T12:00:00')
          return d >= start && d < end
        }
        if (!e.isActive) return false
        if (e.endsAt) {
          const ends = new Date(e.endsAt.includes('T') ? e.endsAt : e.endsAt + 'T12:00:00')
          if (ends < start) return false
        }
        return true
      })
    }
    return [...result].sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'dueDay') {
        const aVal = a.isRecurring ? (a.dueDay ?? 999) : (a.dueDate ? new Date(a.dueDate).getDate() : 999)
        const bVal = b.isRecurring ? (b.dueDay ?? 999) : (b.dueDate ? new Date(b.dueDate).getDate() : 999)
        return (aVal - bVal) * mul
      }
      return a.name.localeCompare(b.name, 'pt-BR') * mul
    })
  }, [expenses, sort, search, monthFilter])

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE))
  const displayExpenses = filteredExpenses.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Desativar despesa', message: `Desativar "${name}"?`, confirmLabel: 'Desativar', danger: true })
    if (!ok) return
    setDeletingId(id)
    try {
      await deleteMutation.mutateAsync(id)
      toast.success('Despesa desativada.')
    } catch {
      toast.error('Erro ao desativar despesa.')
    } finally {
      setDeletingId(null)
    }
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar despesas.</p>

  const yearOptions = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i)

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Despesas</h1>
        <div className="page-actions">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          <Link to={'/expenses/new' as any}>
            <button style={btnPrimary}>+ Nova Despesa</button>
          </Link>
        </div>
      </div>
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        {expenses?.length === 0 ? (
          <EmptyState iconPath={ICON_EXPENSES} title="Nenhuma despesa cadastrada" description="Registre despesas recorrentes ou avulsas para incluir no balanço."
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            action={<Link to={'/expenses/new' as any}><button style={btnPrimary}>+ Nova Despesa</button></Link>} />
        ) : (
          <>
            <div className="list-filter-bar" style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-neutral-200)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text" placeholder="Buscar por nome..." value={search}
                onChange={(e) => handleSearch(e.target.value)}
                style={{ width: 220, padding: '6px 10px', border: '1px solid var(--color-neutral-300)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box' }}
              />
              <div className="list-filter-bar__group" style={{ display: 'flex', gap: 4, alignItems: 'center', marginLeft: 8 }}>
                <select value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} style={selectStyle}>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <select value={filterYear} onChange={(e) => setFilterYear(e.target.value)} style={selectStyle}>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <button onClick={applyMonthFilter} style={{ ...btnPrimary, padding: '5px 10px', fontSize: '0.8rem' }}>Filtrar</button>
                {monthFilter && (
                  <button onClick={clearMonthFilter} style={{ padding: '5px 10px', fontSize: '0.8rem', background: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)', border: 'none', borderRadius: 4, cursor: 'pointer' }}>
                    Limpar
                  </button>
                )}
              </div>
              {monthFilter && (
                <span style={{ fontSize: '0.8rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                  {MONTHS[monthFilter.month - 1]}/{monthFilter.year}
                </span>
              )}
            </div>
            <ExpenseMobileSortControls
              sort={sort}
              onSortKeyChange={handleMobileSortKeyChange}
              onSortDirectionToggle={toggleMobileSortDirection}
            />
            <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                  <SortableHeader label="Nome" sortKey="name" currentSort={sort} onSort={handleSort} />
                  <th style={thStyle}>Valor</th>
                  <th style={thStyle}>Categoria</th>
                  <SortableHeader label="Vencimento" sortKey="dueDay" currentSort={sort} onSort={handleSort} />
                  <th style={thStyle}>Válida até</th>
                  <th className="no-print" style={thStyle}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {displayExpenses.map((e, i) => (
                  <tr key={e.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td data-label="Nome" data-mobile-title style={{ padding: '8px 12px' }}>
                      {e.name}
                      <TypeBadge isRecurring={e.isRecurring} />
                    </td>
                    <td data-label="Valor" data-mobile-summary style={{ padding: '8px 12px' }}>{formatCurrency(e.amount)}</td>
                    <td data-label="Categoria" style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{e.category ?? '—'}</td>
                    <td data-label="Vencimento" data-mobile-summary style={{ padding: '8px 12px' }}>
                      {e.isRecurring ? `Dia ${e.dueDay ?? '—'}` : e.dueDate ? formatDueDate(e.dueDate) : '—'}
                    </td>
                    <td data-label="Válida até" style={{ padding: '8px 12px' }}>
                      {e.isRecurring ? <EndsAtBadge endsAt={e.endsAt} /> : <span style={{ color: 'var(--color-neutral-400)' }}>—</span>}
                    </td>
                    <td data-label="Ações" className="responsive-table__actions no-print" style={{ padding: '8px 12px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        <Link to={'/expenses/$id/edit' as any} params={{ id: e.id } as any}>
                          <button style={btnEdit}>Editar</button>
                        </Link>
                        <button
                          style={{ ...btnDelete, opacity: deletingId === e.id ? 0.6 : 1 }}
                          disabled={deletingId === e.id}
                          onClick={() => void handleDelete(e.id, e.name)}
                        >
                          Desativar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {displayExpenses.length === 0 && (search || monthFilter) && (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--color-neutral-500)' }}>
                      Nenhuma despesa encontrada{search ? ` para "${search}"` : ''}{monthFilter ? ` em ${MONTHS[monthFilter.month - 1]}/${monthFilter.year}` : ''}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderTop: '1px solid var(--color-neutral-200)', fontSize: '0.85rem', color: 'var(--color-neutral-600)' }}>
                <span>{filteredExpenses.length} resultado{filteredExpenses.length !== 1 ? 's' : ''}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} style={btnPage}>‹</button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button key={p} onClick={() => setPage(p)} style={{ ...btnPage, fontWeight: p === page ? 700 : 400, background: p === page ? 'var(--color-primary-bg)' : 'transparent', color: p === page ? 'var(--color-primary)' : 'var(--color-neutral-600)' }}>
                      {p}
                    </button>
                  ))}
                  <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={btnPage}>›</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger)', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnPage: React.CSSProperties = { background: 'transparent', border: '1px solid var(--color-neutral-300)', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--color-neutral-600)', minWidth: 28 }
const thStyle: React.CSSProperties = { padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }
const selectStyle: React.CSSProperties = { padding: '5px 8px', border: '1px solid var(--color-neutral-300)', borderRadius: 4, fontSize: '0.85rem', background: 'var(--color-surface)' }
const mobileSortWrapStyle: React.CSSProperties = { padding: 12, borderBottom: '1px solid var(--color-neutral-200)' }
const mobileSortLabelStyle: React.CSSProperties = { display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-neutral-600)', marginBottom: 6 }
const mobileSortControlsStyle: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }
const mobileSortSelectStyle: React.CSSProperties = { flex: '1 1 180px', minWidth: 180, padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-neutral-300)', background: 'var(--color-surface)' }
const mobileSortButtonStyle: React.CSSProperties = { border: '1px solid var(--color-neutral-300)', background: 'var(--color-neutral-100)', color: 'var(--color-neutral-900)', borderRadius: 6, padding: '8px 12px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }
