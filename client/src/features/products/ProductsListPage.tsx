import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useProducts, useDeleteProduct } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { formatCurrency } from '@/lib/format'
import { Tooltip } from '@/components/Tooltip'
import { Pagination } from '@/components/Pagination'

const PAGE_SIZE = 20

export function ProductsListPage() {
  const { data: products, isLoading, error } = useProducts()
  const deleteMutation = useDeleteProduct()
  const { user } = useAuthStore()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (products ?? []).filter((p) => p.name.toLowerCase().includes(q))
  }, [products, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar produtos.</p>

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
        <h1 style={{ fontSize: '1.5rem' }}>Produtos</h1>
        {user?.role === 'ADMIN' && (
          <Link to="/products/new">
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
              + Novo Produto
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
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: 8,
          overflow: 'hidden',
          border: '1px solid var(--color-neutral-300)',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Nome</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Un.</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Custo</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Markup</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Preço Final</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Estoque Atual</th>
              <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Est. Mínimo</th>
              {user?.role === 'ADMIN' && (
                <th style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }}>Ações</th>
              )}
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && (
              <tr>
                <td colSpan={user?.role === 'ADMIN' ? 8 : 7} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>
                  {search ? 'Nenhum produto encontrado.' : 'Nenhum produto cadastrado.'}
                </td>
              </tr>
            )}
            {paginated.map((product, i) => (
              <tr key={product.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td style={{ padding: 'var(--space-1) var(--space-2)' }}>{product.name}</td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', color: 'var(--color-neutral-600)' }}>{product.unit ?? '—'}</td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontFamily: 'monospace' }}>{formatCurrency(product.basePrice)}</td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right' }}>{product.markupPercent}%</td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-success)' }}>{formatCurrency(product.finalPrice)}</td>
                <td style={{
                  padding: 'var(--space-1) var(--space-2)',
                  textAlign: 'right',
                  fontWeight: product.minStock > 0 && product.stockQty < product.minStock ? 700 : undefined,
                  color: product.minStock > 0 && product.stockQty < product.minStock ? 'var(--color-danger)' : undefined,
                }}>
                  {product.stockQty}
                  {product.minStock > 0 && product.stockQty < product.minStock && (
                    <Tooltip text="Estoque abaixo do mínimo">
                      <span style={{ marginLeft: 4, fontSize: '0.75rem', cursor: 'default' }}>⚠️</span>
                    </Tooltip>
                  )}
                </td>
                <td style={{ padding: 'var(--space-1) var(--space-2)', textAlign: 'right', color: 'var(--color-neutral-600)' }}>
                  {product.minStock}
                </td>
                {user?.role === 'ADMIN' && (
                  <td style={{ padding: 'var(--space-1) var(--space-2)' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Link to="/products/$id/edit" params={{ id: product.id }}>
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
                        disabled={deletingId === product.id}
                        onClick={() => {
                          if (confirm(`Excluir "${product.name}"?`)) {
                            setDeletingId(product.id)
                            deleteMutation.mutate(product.id, {
                              onSettled: () => setDeletingId(null),
                            })
                          }
                        }}
                        style={{
                          background: 'var(--color-danger-bg)',
                          color: 'var(--color-danger)',
                          border: 'none',
                          padding: '4px 10px',
                          borderRadius: 4,
                          cursor: deletingId === product.id ? 'not-allowed' : 'pointer',
                          fontSize: '0.875rem',
                          opacity: deletingId === product.id ? 0.6 : 1,
                        }}
                      >
                        Excluir
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  )
}
