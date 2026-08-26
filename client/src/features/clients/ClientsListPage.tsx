import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useClients, useDeleteClient } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { Pagination } from '@/components/Pagination'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'

const PAGE_SIZE = 20
const ICON_CLIENTS = 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'

export function ClientsListPage() {
  usePageTitle('Clientes')
  const { data: clients, isLoading, error } = useClients()
  const deleteMutation = useDeleteClient()
  const { user } = useAuthStore()
  const toast = useToast()
  const { confirm, modal } = useConfirm()
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (clients ?? []).filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.taxId ?? '').toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q),
    )
  }, [clients, search])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }

  async function handleDelete(id: string, name: string) {
    const ok = await confirm({ title: 'Excluir cliente', message: `Excluir "${name}"? Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true })
    if (!ok) return
    setDeletingId(id)
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Cliente excluído.'),
      onError: () => toast.error('Erro ao excluir cliente.'),
      onSettled: () => setDeletingId(null),
    })
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar clientes.</p>

  return (
    <div>
      {modal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Clientes</h1>
        <div className="page-actions">
          <Link to="/clients/new">
            <button style={btnPrimary}>+ Novo Cliente</button>
          </Link>
        </div>
      </div>
      <input
        placeholder="Buscar por nome, CPF/CNPJ ou email..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
      />
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>Nome</th>
              <th style={thStyle}>CPF/CNPJ</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Telefone</th>
              <th className="no-print" style={thStyle}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && !search && (
              <tr><td colSpan={5}>
                <EmptyState iconPath={ICON_CLIENTS} title="Nenhum cliente cadastrado" description="Adicione seu primeiro cliente para começar a criar orçamentos."
                  action={<Link to="/clients/new"><button style={btnPrimary}>+ Novo Cliente</button></Link>} />
              </td></tr>
            )}
            {paginated.length === 0 && search && (
              <tr><td colSpan={5} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>Nenhum cliente encontrado.</td></tr>
            )}
            {paginated.map((client, i) => (
              <tr key={client.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td data-label="Nome" data-mobile-title style={tdStyle}>{client.name}</td>
                <td data-label="CPF/CNPJ" style={{ ...tdStyle, fontFamily: 'monospace', color: client.taxId ? 'inherit' : 'var(--color-neutral-400)' }}>{client.taxId ?? '—'}</td>
                <td data-label="Email" style={{ ...tdStyle, color: client.email ? 'inherit' : 'var(--color-neutral-400)' }}>{client.email ?? '—'}</td>
                <td data-label="Telefone" style={{ ...tdStyle, color: client.phone ? 'inherit' : 'var(--color-neutral-400)' }}>{client.phone ?? '—'}</td>
                <td data-label="Ações" className="responsive-table__actions no-print" style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link to="/clients/$id/edit" params={{ id: client.id }}>
                      <button style={btnEdit}>Editar</button>
                    </Link>
                    {user?.role === 'ADMIN' && (
                      <button
                        disabled={deletingId === client.id}
                        onClick={() => void handleDelete(client.id, client.name)}
                        style={{ ...btnDelete, opacity: deletingId === client.id ? 0.6 : 1, cursor: deletingId === client.id ? 'not-allowed' : 'pointer' }}
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnPrimary: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const btnEdit: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, fontSize: '0.875rem' }
