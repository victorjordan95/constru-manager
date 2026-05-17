import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useClients, useDeleteClient } from './hooks'
import { useAuthStore } from '@/stores/authStore'
import { Pagination } from '@/components/Pagination'

const PAGE_SIZE = 20

export function ClientsListPage() {
  const { data: clients, isLoading, error } = useClients()
  const deleteMutation = useDeleteClient()
  const { user } = useAuthStore()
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

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar clientes.</p>

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Clientes</h1>
        <Link to="/clients/new">
          <button style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
            + Novo Cliente
          </button>
        </Link>
      </div>
      <input
        placeholder="Buscar por nome, CPF/CNPJ ou email..."
        value={search}
        onChange={(e) => handleSearch(e.target.value)}
        style={{ width: '100%', padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', marginBottom: 'var(--space-2)', fontSize: '0.9rem', boxSizing: 'border-box' }}
      />
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>Nome</th>
              <th style={thStyle}>CPF/CNPJ</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Telefone</th>
              <th style={thStyle}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>
                  {search ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.'}
                </td>
              </tr>
            )}
            {paginated.map((client, i) => (
              <tr key={client.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td style={tdStyle}>{client.name}</td>
                <td style={{ ...tdStyle, fontFamily: 'monospace', color: client.taxId ? 'inherit' : 'var(--color-neutral-600)' }}>{client.taxId ?? '—'}</td>
                <td style={{ ...tdStyle, color: client.email ? 'inherit' : 'var(--color-neutral-600)' }}>{client.email ?? '—'}</td>
                <td style={{ ...tdStyle, color: client.phone ? 'inherit' : 'var(--color-neutral-600)' }}>{client.phone ?? '—'}</td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link to="/clients/$id/edit" params={{ id: client.id }}>
                      <button style={btnEdit}>Editar</button>
                    </Link>
                    {user?.role === 'ADMIN' && (
                      <button
                        disabled={deletingId === client.id}
                        onClick={() => {
                          if (confirm(`Excluir "${client.name}"?`)) {
                            setDeletingId(client.id)
                            deleteMutation.mutate(client.id, { onSettled: () => setDeletingId(null) })
                          }
                        }}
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
const btnEdit: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem' }
const btnDelete: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, fontSize: '0.875rem' }
