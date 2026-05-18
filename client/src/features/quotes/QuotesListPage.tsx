import { useState, useMemo, useRef, useEffect } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuotes, useUpdateStatus, useDuplicateQuote, useDeleteQuote, useUpdateQuoteName } from './hooks'
import { STATUS_LABEL, STATUS_COLOR } from './statusLabels'
import { formatCurrency } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { AcceptQuoteModal } from './AcceptQuoteModal'
import { Pagination } from '@/components/Pagination'
import type { QuoteStatus, StockWarning } from './types'

const PAGE_SIZE = 15

export function QuotesListPage() {
  const { data: quotes, isLoading, error } = useQuotes()
  const { user } = useAuthStore()
  const updateStatusMutation = useUpdateStatus()
  const deleteMutation = useDeleteQuote()
  const updateNameMutation = useUpdateQuoteName()
  const [acceptModal, setAcceptModal] = useState<{ quoteId: string; total: number } | null>(null)
  const [stockWarnings, setStockWarnings] = useState<StockWarning[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | ''>('')
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingNameId, setEditingNameId] = useState<string | null>(null)
  const [editingNameValue, setEditingNameValue] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  const canEditName = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || user?.role === 'SALES'
  const navigate = useNavigate()
  const duplicateMutation = useDuplicateQuote()

  async function handleDuplicate(id: string) {
    const result = await duplicateMutation.mutateAsync(id)
    void navigate({ to: '/quotes/$id', params: { id: result.id } })
  }

  function startEditingName(id: string, currentName: string | null) {
    setEditingNameId(id)
    setEditingNameValue(currentName ?? '')
  }

  async function saveEditingName(id: string) {
    const trimmed = editingNameValue.trim()
    await updateNameMutation.mutateAsync({ id, name: trimmed || null })
    setEditingNameId(null)
  }

  function cancelEditingName() {
    setEditingNameId(null)
  }

  useEffect(() => {
    if (editingNameId) nameInputRef.current?.focus()
  }, [editingNameId])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return (quotes ?? []).filter((qt) => {
      const matchSearch = qt.client.name.toLowerCase().includes(q)
      const matchStatus = statusFilter === '' || qt.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [quotes, search, statusFilter])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  function handleSearch(v: string) { setSearch(v); setPage(1) }
  function handleStatusFilter(v: QuoteStatus | '') { setStatusFilter(v); setPage(1) }

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar orçamentos.</p>

  function canShowActions(status: QuoteStatus): boolean {
    return isAdmin && status !== 'ACCEPTED' && status !== 'DRAFT'
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Orçamentos</h1>
        {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
          <Link to="/quotes/new">
            <button style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
              + Novo Orçamento
            </button>
          </Link>
        )}
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-1)', marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
        <input
          placeholder="Buscar por cliente..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
          style={{ flex: 1, minWidth: 180, padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.9rem' }}
        />
        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilter(e.target.value as QuoteStatus | '')}
          style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.9rem' }}
        >
          <option value="">Todos os status</option>
          <option value="PENDING_REVIEW">Em análise</option>
          <option value="ACCEPTED">Aceito</option>
          <option value="REJECTED">Recusado</option>
          <option value="NO_RESPONSE">Sem retorno</option>
        </select>
      </div>
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>N°</th>
              <th style={thStyle}>Cliente</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Versão</th>
              <th style={thStyle}>Total</th>
              <th style={thStyle}>Data</th>
              <th style={thStyle}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>
                  {search || statusFilter ? 'Nenhum orçamento encontrado.' : 'Nenhum orçamento cadastrado.'}
                </td>
              </tr>
            )}
            {paginated.map((q, i) => {
              const colors = STATUS_COLOR[q.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
              const showActions = canShowActions(q.status)
              const isMutating = updateStatusMutation.isPending

              return (
                <tr key={q.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.8rem' }}>#{q.quoteNumber}</td>
                  <td style={tdStyle}>
                    {editingNameId === q.id ? (
                      <input
                        ref={nameInputRef}
                        value={editingNameValue}
                        onChange={(e) => setEditingNameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveEditingName(q.id)
                          if (e.key === 'Escape') cancelEditingName()
                        }}
                        onBlur={() => void saveEditingName(q.id)}
                        placeholder={q.client.name}
                        style={{ ...inputInlineStyle, opacity: updateNameMutation.isPending ? 0.5 : 1 }}
                      />
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Link to="/quotes/$id" params={{ id: q.id }} style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>
                          {q.name ?? q.client.name}
                        </Link>
                        {canEditName && (
                          <button
                            onClick={() => startEditingName(q.id, q.name)}
                            title="Editar nome"
                            style={btnEditName}
                          >✎</button>
                        )}
                      </div>
                    )}
                  </td>
                  <td style={tdStyle}>
                    <span style={{ background: colors.bg, color: colors.text, padding: '2px 8px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {STATUS_LABEL[q.status] ?? q.status}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)' }}>{q.activeVersion ? `v${q.activeVersion.version}` : '—'}</td>
                  <td style={{ ...tdStyle, fontWeight: 600 }}>{q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>{new Date(q.createdAt).toLocaleDateString('pt-BR')}</td>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Link to="/quotes/$id" params={{ id: q.id }}>
                        <button style={btnSecondary}>Ver</button>
                      </Link>
                      {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
                        <button onClick={() => void handleDuplicate(q.id)} disabled={duplicateMutation.isPending} style={{ ...btnSecondary, opacity: duplicateMutation.isPending ? 0.6 : 1 }}>
                          Duplicar
                        </button>
                      )}
                      {showActions && (
                        <>
                          {q.activeVersion && (
                            <button disabled={isMutating} onClick={() => setAcceptModal({ quoteId: q.id, total: q.activeVersion!.total })} style={{ ...btnSuccess, opacity: isMutating ? 0.6 : 1 }}>Aceitar</button>
                          )}
                          {q.status !== 'REJECTED' && (
                            <button disabled={isMutating} onClick={() => updateStatusMutation.mutate({ id: q.id, payload: { status: 'REJECTED' } })} style={{ ...btnDanger, opacity: isMutating ? 0.6 : 1 }}>Recusar</button>
                          )}
                          {q.status !== 'NO_RESPONSE' && (
                            <button disabled={isMutating} onClick={() => updateStatusMutation.mutate({ id: q.id, payload: { status: 'NO_RESPONSE' } })} style={{ ...btnNeutral, opacity: isMutating ? 0.6 : 1 }}>Sem Retorno</button>
                          )}
                        </>
                      )}
                      {isAdmin && (
                        <button
                          disabled={deletingId === q.id}
                          onClick={() => {
                            const msg = q.status === 'ACCEPTED'
                              ? `Orçamento #${q.quoteNumber} está APROVADO.\n\nAo excluí-lo, a venda, parcelas, movimentações financeiras e o estoque dos produtos serão revertidos.\n\nConfirma a exclusão?`
                              : `Excluir orçamento #${q.quoteNumber} de "${q.client.name}"?`
                            if (confirm(msg)) {
                              setDeletingId(q.id)
                              deleteMutation.mutate(q.id, { onSettled: () => setDeletingId(null) })
                            }
                          }}
                          style={{ ...btnDeleteSm, opacity: deletingId === q.id ? 0.6 : 1, cursor: deletingId === q.id ? 'not-allowed' : 'pointer' }}
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {stockWarnings.length > 0 && (
        <div style={{ position: 'fixed', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 200, background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning)', borderRadius: 8, padding: 'var(--space-2)', minWidth: 340, maxWidth: 560, boxShadow: '0 4px 16px rgba(0,0,0,0.15)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 600, color: 'var(--color-warning)', marginBottom: 'var(--space-1)' }}>Atenção: reposição de estoque necessária</p>
              <table style={{ borderCollapse: 'collapse', fontSize: '0.875rem', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Produto</th>
                    <th style={{ textAlign: 'right', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Estoque atual</th>
                    <th style={{ textAlign: 'right', padding: '2px 8px', color: 'var(--color-neutral-600)' }}>Mínimo</th>
                  </tr>
                </thead>
                <tbody>
                  {stockWarnings.map((w) => (
                    <tr key={w.productId} style={{ borderTop: '1px solid var(--color-warning)' }}>
                      <td style={{ padding: '2px 8px' }}>{w.productName}</td>
                      <td style={{ padding: '2px 8px', textAlign: 'right', fontWeight: 700, color: w.stockQty < 0 ? 'var(--color-danger)' : 'var(--color-warning)' }}>{w.stockQty}</td>
                      <td style={{ padding: '2px 8px', textAlign: 'right', color: 'var(--color-neutral-600)' }}>{w.minStock ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setStockWarnings([])} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-warning)', fontWeight: 700, fontSize: '1rem', marginLeft: 'var(--space-2)', flexShrink: 0 }}>OK, entendi</button>
          </div>
        </div>
      )}

      {acceptModal && (
        <AcceptQuoteModal
          quoteId={acceptModal.quoteId}
          total={acceptModal.total}
          onClose={() => setAcceptModal(null)}
          onAccepted={(warnings) => { setAcceptModal(null); setStockWarnings(warnings) }}
        />
      )}
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnSecondary: React.CSSProperties = { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnSuccess: React.CSSProperties = { background: 'var(--color-success)', color: 'var(--color-surface)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnDanger: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnNeutral: React.CSSProperties = { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-300)', padding: '4px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }
const btnDeleteSm: React.CSSProperties = { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: 'none', padding: '4px 10px', borderRadius: 4, fontSize: '0.8rem', fontWeight: 500 }
const btnEditName: React.CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-neutral-400)', fontSize: '0.85rem', padding: '0 2px', lineHeight: 1, opacity: 0.7 }
const inputInlineStyle: React.CSSProperties = { border: '1px solid var(--color-primary)', borderRadius: 4, padding: '2px 6px', fontSize: '0.875rem', width: '100%', outline: 'none' }
