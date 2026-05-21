import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useFixedExpenses, useDeleteFixedExpense } from './hooks'
import { formatCurrency } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/ConfirmModal'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'

const ICON_EXPENSES = 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'

type SortKey = 'name' | 'dueDay'
type SortDir = 'asc' | 'desc'

function SortableHeader({
  label,
  sortKey,
  currentSort,
  onSort,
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
      padding: '2px 8px',
      borderRadius: 10,
      fontSize: '0.78rem',
      fontWeight: 600,
      whiteSpace: 'nowrap',
    }}>
      até {label}
    </span>
  )
}

export function FixedExpensesListPage() {
  usePageTitle('Despesas Fixas')
  const { data: expenses, isLoading, error } = useFixedExpenses()
  const deleteMutation = useDeleteFixedExpense()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'dueDay', dir: 'asc' })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 10

  function handleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )
    setPage(1)
  }

  function handleSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  const sortedExpenses = useMemo(() => {
    if (!expenses) return []
    const filtered = search.trim()
      ? expenses.filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
      : expenses
    return [...filtered].sort((a, b) => {
      const mul = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'dueDay') return (a.dueDay - b.dueDay) * mul
      return a.name.localeCompare(b.name, 'pt-BR') * mul
    })
  }, [expenses, sort, search])

  const totalPages = Math.max(1, Math.ceil(sortedExpenses.length / PAGE_SIZE))
  const displayExpenses = sortedExpenses.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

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

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar despesas fixas.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Despesas Fixas</h1>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Link to={'/fixed-expenses/new' as any}>
          <button style={btnPrimary}>+ Nova Despesa</button>
        </Link>
      </div>
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        {expenses?.length === 0 ? (
          <EmptyState iconPath={ICON_EXPENSES} title="Nenhuma despesa fixa cadastrada" description="Registre despesas recorrentes para incluir no DRE."
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            action={<Link to={'/fixed-expenses/new' as any}><button style={btnPrimary}>+ Nova Despesa</button></Link>} />
        ) : (
          <>
            <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-neutral-200)' }}>
              <input
                type="text"
                placeholder="Buscar por nome..."
                value={search}
                onChange={(e) => handleSearch(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: 320,
                  padding: '6px 10px',
                  border: '1px solid var(--color-neutral-300)',
                  borderRadius: 4,
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                  <SortableHeader label="Nome" sortKey="name" currentSort={sort} onSort={handleSort} />
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Valor</th>
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Categoria</th>
                  <SortableHeader label="Dia Venc." sortKey="dueDay" currentSort={sort} onSort={handleSort} />
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Válida até</th>
                  <th style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {displayExpenses.map((e, i) => (
                  <tr key={e.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td style={{ padding: '8px 12px' }}>{e.name}</td>
                    <td style={{ padding: '8px 12px' }}>{formatCurrency(e.amount)}</td>
                    <td style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{e.category ?? '—'}</td>
                    <td style={{ padding: '8px 12px' }}>Dia {e.dueDay}</td>
                    <td style={{ padding: '8px 12px' }}><EndsAtBadge endsAt={e.endsAt} /></td>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                        <Link to={'/fixed-expenses/$id/edit' as any} params={{ id: e.id } as any}>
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
                {displayExpenses.length === 0 && search && (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--color-neutral-500)' }}>
                      Nenhuma despesa encontrada para &quot;{search}&quot;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderTop: '1px solid var(--color-neutral-200)', fontSize: '0.85rem', color: 'var(--color-neutral-600)' }}>
                <span>{sortedExpenses.length} resultado{sortedExpenses.length !== 1 ? 's' : ''}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    style={btnPage}
                  >
                    ‹
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      style={{ ...btnPage, fontWeight: p === page ? 700 : 400, background: p === page ? 'var(--color-primary-bg)' : 'transparent', color: p === page ? 'var(--color-primary)' : 'var(--color-neutral-600)' }}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    style={btnPage}
                  >
                    ›
                  </button>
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
