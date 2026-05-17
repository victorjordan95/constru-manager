import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useKits, useDeleteKit } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { formatCurrency } from '@/lib/format'
import { Pagination } from '@/components/Pagination'

const PAGE_SIZE = 20

export function KitsListPage() {
  const { data: kits, isLoading, error } = useKits()
  const { user } = useAuthStore()
  const deleteKit = useDeleteKit()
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

  function handleDelete(id: string, name: string) {
    if (!confirm(`Deletar o kit "${name}"? Esta ação não pode ser desfeita.`)) return
    deleteKit.mutate(id)
  }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar kits.</p>

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 'var(--space-3)',
        }}
      >
        <h1 style={{ fontSize: '1.5rem' }}>Kits</h1>
        {user?.role === 'ADMIN' && (
          <Link to="/kits/new">
            <button
              style={{
                background: 'var(--color-primary)',
                color: 'var(--color-surface)',
                border: 'none',
                padding: 'var(--space-1) var(--space-2)',
                borderRadius: 4,
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              + Novo Kit
            </button>
          </Link>
        )}
      </div>
      <input
        placeholder="Buscar por nome..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {paginated.length === 0 && (
          <p style={{ color: 'var(--color-neutral-600)' }}>
            {search ? 'Nenhum kit encontrado.' : 'Nenhum kit cadastrado.'}
          </p>
        )}
        {paginated.map((kit) => (
          <div
            key={kit.id}
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-neutral-300)',
              borderRadius: 8,
              padding: 'var(--space-2) var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 4 }}>{kit.name}</h2>
                <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
                  {kit.items.length} {kit.items.length === 1 ? 'item' : 'itens'} ·{' '}
                  <strong style={{ color: 'var(--color-success)' }}>{formatCurrency(kit.totalPrice)}</strong>
                </p>
              </div>
              {user?.role === 'ADMIN' && (
                <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
                  <Link to="/kits/$id/edit" params={{ id: kit.id }}>
                    <button
                      style={{
                        background: 'var(--color-primary-bg)',
                        color: 'var(--color-primary)',
                        border: 'none',
                        padding: '4px 10px',
                        borderRadius: 4,
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                      }}
                    >
                      Editar
                    </button>
                  </Link>
                  <button
                    onClick={() => handleDelete(kit.id, kit.name)}
                    disabled={deleteKit.isPending}
                    style={{
                      background: 'var(--color-danger-bg, #fef2f2)',
                      color: 'var(--color-danger)',
                      border: 'none',
                      padding: '4px 10px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                    }}
                  >
                    Deletar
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
