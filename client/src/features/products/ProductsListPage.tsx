import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useProducts, useDeleteProduct } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { formatCurrency } from '@/lib/format'
import { Tooltip } from '@/components/Tooltip'
import { usePagedList } from '@/components/usePagedList'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'
import { btnRow, btnRowDanger } from '@/components/actionStyles'
import { PlusIcon } from '@/components/PlusIcon'
import { formatQuantity } from '@/lib/quantity'

const PAGE_SIZE = 20
const ICON_PRODUCTS = 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z'

export function ProductsListPage() {
  usePageTitle('Produtos')
  const { data: products, isLoading, error } = useProducts()
  const deleteMutation = useDeleteProduct()
  const { user } = useAuthStore()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (products ?? []).filter((p) => p.name.toLowerCase().includes(q))
  }, [products, search])

  const { visible: paginated, setPage, pager } = usePagedList(filtered, PAGE_SIZE)

  function handleSearch(v: string) { setSearch(v); setPage(1) }

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Excluir produto', message: `Excluir "${name}"? Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true })
    if (!ok) return
    setDeletingId(id)
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Produto excluído.'),
      onError: () => toast.error('Erro ao excluir produto.'),
      onSettled: () => setDeletingId(null),
    })
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar produtos.</p>

  const colSpan = (user?.role === 'ADMIN' ? 8 : 7)

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Produtos</h1>
        {user?.role === 'ADMIN' && (
          <div className="page-actions">
            <Link to="/products/new"><button style={btnPrimary}><PlusIcon />Novo produto</button></Link>
          </div>
        )}
      </div>
      <input
        placeholder="Buscar por nome..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.875rem', boxSizing: 'border-box' }}
      />
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thL}>Nome</th>
              <th style={thL}>Un.</th>
              <th style={thR}>Custo</th>
              <th style={thR}>Markup</th>
              <th style={thR}>Preço final</th>
              <th style={thR}>Estoque</th>
              <th style={thR}>Estoque mínimo</th>
              {user?.role === 'ADMIN' && <th className="no-print" style={thL}>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && !search && (
              <tr><td colSpan={colSpan}>
                <EmptyState iconPath={ICON_PRODUCTS} title="Nenhum produto cadastrado" description="Cadastre produtos para usá-los nos orçamentos."
                  action={user?.role === 'ADMIN' ? <Link to="/products/new"><button style={btnPrimary}><PlusIcon />Novo produto</button></Link> : undefined} />
              </td></tr>
            )}
            {paginated.length === 0 && search && (
              <tr><td colSpan={colSpan} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>Nenhum produto encontrado.</td></tr>
            )}
            {paginated.map((product, i) => (
              <tr key={product.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td data-label="Nome" data-mobile-title style={tdL}>{product.name}</td>
                <td data-label="Un." style={{ ...tdL, color: 'var(--color-neutral-600)' }}>{product.unit ?? '—'}</td>
                <td data-label="Custo" style={{ ...tdR, color: 'var(--color-neutral-700)' }}>{formatCurrency(product.basePrice)}</td>
                <td data-label="Markup" style={tdR}>{product.markupPercent}%</td>
                <td data-label="Preço final" data-mobile-summary style={{ ...tdR, fontWeight: 700, color: 'var(--color-neutral-900)' }}>{formatCurrency(product.finalPrice)}</td>
                <td data-label="Estoque" data-mobile-summary style={{ ...tdR, fontWeight: stockAlert(product) ? 700 : undefined, color: stockAlert(product) ? 'var(--color-danger)' : undefined }}>
                  {formatQuantity(product.stockQty)}
                  {stockAlert(product) && (
                    <Tooltip text={stockAlert(product)!}>
                      <span role="img" tabIndex={0} aria-label={stockAlert(product)!} style={{ marginLeft: 6, display: 'inline-flex', verticalAlign: '-3px', cursor: 'default' }}>
                        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </span>
                    </Tooltip>
                  )}
                </td>
                <td data-label="Estoque mínimo" style={{ ...tdR, color: 'var(--color-neutral-600)' }}>{product.minStock}</td>
                {user?.role === 'ADMIN' && (
                  <td data-label="Ações" className="responsive-table__actions no-print" style={tdL}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Link to="/products/$id/edit" params={{ id: product.id }}>
                        <button style={btnEdit}>Editar</button>
                      </Link>
                      <button
                        disabled={deletingId === product.id}
                        onClick={() => void handleDelete(product.id, product.name)}
                        style={{ ...btnDelete, opacity: deletingId === product.id ? 0.6 : 1, cursor: deletingId === product.id ? 'not-allowed' : 'pointer' }}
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
      {pager}
    </div>
  )
}

/** Why a stock number needs attention, or null when it is fine. */
function stockAlert(product: { stockQty: number; minStock: number }): string | null {
  if (product.stockQty < 0) return 'Estoque negativo: saiu mais do que entrou'
  if (product.minStock > 0 && product.stockQty < product.minStock) return 'Estoque abaixo do mínimo'
  return null
}

const thL: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const thR: React.CSSProperties = { ...thL, textAlign: 'right' }
const tdL: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const tdR: React.CSSProperties = { ...tdL, textAlign: 'right' }
const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit = btnRow
const btnDelete = btnRowDanger
