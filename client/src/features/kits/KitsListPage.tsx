import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useKits, useDeleteKit } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { formatCurrency } from '@/lib/format'
import { Pagination } from '@/components/Pagination'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'

const PAGE_SIZE = 20
const ICON_KITS = 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'

export function KitsListPage() {
  usePageTitle('Kits')
  const { data: kits, isLoading, error } = useKits()
  const { user } = useAuthStore()
  const deleteKit = useDeleteKit()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (kits ?? []).filter((k) => k.name.toLowerCase().includes(q))
  }, [kits, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Excluir kit', message: `Excluir o kit "${name}"? Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true })
    if (!ok) return
    deleteKit.mutate(id, {
      onSuccess: () => toast.success('Kit excluído.'),
      onError: () => toast.error('Erro ao excluir kit.'),
    })
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar kits.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Kits</h1>
        {user?.role === 'ADMIN' && (
          <div className="page-actions">
            <Link to="/kits/new"><button style={btnPrimary}>+ Novo Kit</button></Link>
          </div>
        )}
      </div>
      <input
        placeholder="Buscar por nome..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
      />

      {paginated.length === 0 && !search && (
        <EmptyState iconPath={ICON_KITS} title="Nenhum kit cadastrado" description="Kits agrupam produtos para agilizar a criação de orçamentos."
          action={user?.role === 'ADMIN' ? <Link to="/kits/new"><button style={btnPrimary}>+ Novo Kit</button></Link> : undefined} />
      )}
      {paginated.length === 0 && search && (
        <p style={{ color: 'var(--color-neutral-600)' }}>Nenhum kit encontrado.</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {paginated.map((kit) => (
          <div key={kit.id} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2) var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 4 }}>{kit.name}</h2>
                <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
                  {kit.items.length} {kit.items.length === 1 ? 'item' : 'itens'} ·{' '}
                  <strong style={{ color: 'var(--color-success)' }}>{formatCurrency(kit.totalPrice)}</strong>
                </p>
              </div>
              {user?.role === 'ADMIN' && (
                <div className="no-print" style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
                  <Link to="/kits/$id/edit" params={{ id: kit.id }}>
                    <button style={btnEdit}>Editar</button>
                  </Link>
                  <button
                    onClick={() => void handleDelete(kit.id, kit.name)}
                    disabled={deleteKit.isPending}
                    style={{ ...btnDelete, opacity: deleteKit.isPending ? 0.6 : 1 }}
                  >
                    Excluir
                  </button>
                </div>
              )}
            </div>
            <ul style={{ margin: '8px 0 0', padding: '0 0 0 var(--space-2)', fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
              {kit.items.map((item) => (
                <li key={item.id}>
                  {item.product.name} × {item.quantity}
                  {item.product.unit ? ` ${item.product.unit}` : ''} —{' '}
                  {formatCurrency(item.product.finalPrice * item.quantity)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  )
}

const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }
