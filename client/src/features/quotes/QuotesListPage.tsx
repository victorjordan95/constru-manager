import { useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuotes, useUpdateStatus, useDuplicateQuote, useDeleteQuote, useUpdateQuoteName } from './hooks'
import { STATUS_LABEL, STATUS_COLOR } from './statusLabels'
import { formatCurrency } from '@/lib/format'
import { useAuthStore } from '@/stores/authStore'
import { AcceptQuoteModal } from './AcceptQuoteModal'
import { usePagedList } from '@/components/usePagedList'
import { EmptyState } from '@/components/EmptyState'
import { useConfirm } from '@/components/useConfirm'
import { useToast } from '@/stores/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'
import type { QuoteStatus, StockWarning } from './types'

type SortKey = 'date' | 'total' | 'status' | 'client'
type SortDir = 'asc' | 'desc'

const ICON_QUOTES = 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2'

const PAGE_SIZE = 15
const thStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)', textAlign: 'left', fontSize: '0.875rem', color: 'var(--color-primary)' }
const QUOTE_SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'client', label: 'Cliente' },
  { key: 'status', label: 'Status' },
  { key: 'total', label: 'Total' },
  { key: 'date', label: 'Data' },
]

function renderSortIndicator(active: boolean, dir: SortDir) {
  return active ? (dir === 'asc' ? '↑' : '↓') : '↕'
}

function QuoteSortHeader({
  label,
  sortKey,
  activeSortKey,
  sortDir,
  onSort,
}: {
  label: string
  sortKey: SortKey
  activeSortKey: SortKey
  sortDir: SortDir
  onSort: (key: SortKey) => void
}) {
  const active = activeSortKey === sortKey

  return (
    <th style={{ ...thStyle, cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => onSort(sortKey)}>
      {label} <span style={{ opacity: active ? 1 : 0.3, fontSize: '0.75rem' }}>{renderSortIndicator(active, sortDir)}</span>
    </th>
  )
}

function QuoteMobileSortControls({
  sortKey,
  sortDir,
  onSortKeyChange,
  onSortDirectionToggle,
}: {
  sortKey: SortKey
  sortDir: SortDir
  onSortKeyChange: (key: SortKey) => void
  onSortDirectionToggle: () => void
}) {
  return (
    <div className="responsive-table__mobile-sort no-print" style={mobileSortWrapStyle}>
      <label htmlFor="quotes-mobile-sort-key" style={mobileSortLabelStyle}>Ordenar orçamentos por</label>
      <div style={mobileSortControlsStyle}>
        <select
          id="quotes-mobile-sort-key"
          aria-label="Ordenar orçamentos por"
          value={sortKey}
          onChange={(event) => onSortKeyChange(event.target.value as SortKey)}
          style={mobileSortSelectStyle}
        >
          {QUOTE_SORT_OPTIONS.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={sortDir === 'asc' ? 'Alternar para ordem decrescente' : 'Alternar para ordem crescente'}
          onClick={onSortDirectionToggle}
          style={mobileSortButtonStyle}
        >
          {sortDir === 'asc' ? 'Crescente ↑' : 'Decrescente ↓'}
        </button>
      </div>
    </div>
  )
}

export function QuotesListPage() {
  usePageTitle('Orçamentos')
  const { data: quotes, isLoading, error } = useQuotes()
  const { user } = useAuthStore()
  const updateStatusMutation = useUpdateStatus()
  const deleteMutation = useDeleteQuote()
  const updateNameMutation = useUpdateQuoteName()
  const toast = useToast()
  const { confirm, modal: confirmModal } = useConfirm()
  const [acceptModal, setAcceptModal] = useState<{ quoteId: string; total: number } | null>(null)
  const [stockWarnings, setStockWarnings] = useState<StockWarning[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | ''>('')
  const [sortKey, setSortKey] = useState<SortKey>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingNameId, setEditingNameId] = useState<string | null>(null)
  const [editingNameValue, setEditingNameValue] = useState('')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  const canEditName = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' || user?.role === 'SALES'
  const navigate = useNavigate()
  const duplicateMutation = useDuplicateQuote()

  async function handleDuplicate(id: string) {
    const ok = await confirm({
      title: 'Duplicar orçamento',
      message: 'Você deseja mesmo criar uma cópia deste orçamento?',
      confirmLabel: 'Duplicar',
    })
    if (!ok) return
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

  useEffect(() => {
    if (!openMenuId) return
    function handleOutside(e: MouseEvent) {
      if (!(e.target as Element).closest('[data-kebab-menu]')) { setOpenMenuId(null); setMenuPos(null) }
    }
    function handleScroll() { setOpenMenuId(null); setMenuPos(null) }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('scroll', handleScroll, true)
    }
  }, [openMenuId])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const from = dateFrom ? new Date(dateFrom + 'T00:00:00') : null
    const to = dateTo ? new Date(dateTo + 'T23:59:59') : null
    const list = (quotes ?? []).filter((qt) => {
      const matchSearch = qt.client.name.toLowerCase().includes(q) || (qt.name ?? '').toLowerCase().includes(q)
      const matchStatus = statusFilter === '' || qt.status === statusFilter
      const created = new Date(qt.createdAt)
      const matchFrom = !from || created >= from
      const matchTo = !to || created <= to
      return matchSearch && matchStatus && matchFrom && matchTo
    })

    list.sort((a, b) => {
      let diff = 0
      if (sortKey === 'date')   diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      if (sortKey === 'total')  diff = (a.activeVersion?.total ?? 0) - (b.activeVersion?.total ?? 0)
      if (sortKey === 'status') diff = a.status.localeCompare(b.status)
      if (sortKey === 'client') diff = (a.name ?? a.client.name).localeCompare(b.name ?? b.client.name)
      return sortDir === 'asc' ? diff : -diff
    })
    return list
  }, [quotes, search, statusFilter, dateFrom, dateTo, sortKey, sortDir])

  const { visible: paginated, setPage, pager } = usePagedList(filtered, PAGE_SIZE)

  function handleSearch(v: string) { setSearch(v); setPage(1) }
  function handleStatusFilter(v: QuoteStatus | '') { setStatusFilter(v); setPage(1) }
  function handleDateFrom(v: string) { setDateFrom(v); setPage(1) }
  function handleDateTo(v: string) { setDateTo(v); setPage(1) }
  function clearDates() { setDateFrom(''); setDateTo(''); setPage(1) }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(key); setSortDir('asc') }
    setPage(1)
  }

  function handleMobileSortKeyChange(key: SortKey) {
    if (sortKey === key) return
    setSortKey(key)
    setSortDir('asc')
    setPage(1)
  }

  function toggleMobileSortDirection() {
    setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'))
    setPage(1)
  }

  async function handleChangeStatus(
    id: string,
    status: 'REJECTED' | 'NO_RESPONSE' | 'EXPIRED',
    label: string,
    successMessage: string,
  ) {
    const ok = await confirm({
      title: `Marcar como ${label}`,
      message: `Você deseja mesmo marcar este orçamento como "${label}"?`,
      confirmLabel: 'Confirmar',
      danger: status === 'REJECTED',
    })
    if (!ok) return
    updateStatusMutation.mutate(
      { id, payload: { status } },
      { onSuccess: () => toast.info(successMessage), onError: () => toast.error('Erro ao atualizar status.') },
    )
  }

  async function handleDelete(id: string, quoteNumber: number, clientName: string, status: QuoteStatus) {
    const isAccepted = status === 'ACCEPTED'
    const ok = await confirm({
      title: isAccepted ? 'Excluir orçamento aprovado' : `Excluir orçamento #${quoteNumber}`,
      message: isAccepted
        ? `Orçamento #${quoteNumber} está APROVADO. Ao excluí-lo, a venda, parcelas, movimentações financeiras e o estoque dos produtos serão revertidos.`
        : `Excluir orçamento #${quoteNumber} de "${clientName}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    })
    if (!ok) return
    setDeletingId(id)
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(`Orçamento #${quoteNumber} excluído.`),
      onError: () => toast.error('Erro ao excluir orçamento.'),
      onSettled: () => setDeletingId(null),
    })
  }

  if (isLoading) return <PageLoading />
  if (error) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar orçamentos.</p>

  function canShowStatusActions(status: QuoteStatus): boolean {
    return isAdmin && status !== 'ACCEPTED' && status !== 'DRAFT'
  }

  return (
    <div>
      {confirmModal}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Orçamentos</h1>
        {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
          <div className="page-actions">
            <Link to="/quotes/new">
              <button style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: 'var(--space-1) var(--space-2)', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>
                + Novo Orçamento
              </button>
            </Link>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-1)', marginBottom: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          placeholder="Buscar por cliente ou nome..."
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
          <option value="EXPIRED">Vencido</option>
        </select>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>De</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => handleDateFrom(e.target.value)}
            style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.85rem' }}
          />
          <span style={{ fontSize: '0.85rem', color: 'var(--color-neutral-600)', whiteSpace: 'nowrap' }}>até</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => handleDateTo(e.target.value)}
            style={{ padding: 'var(--space-1)', borderRadius: 4, border: '1px solid var(--color-neutral-300)', fontSize: '0.85rem' }}
          />
          {(dateFrom || dateTo) && (
            <button onClick={clearDates} title="Limpar datas" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-neutral-400)', fontSize: '1rem', lineHeight: 1, padding: '0 2px' }}>✕</button>
          )}
        </div>
      </div>
      <QuoteMobileSortControls
        sortKey={sortKey}
        sortDir={sortDir}
        onSortKeyChange={handleMobileSortKeyChange}
        onSortDirectionToggle={toggleMobileSortDirection}
      />
      <div style={{ background: 'var(--color-surface)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--color-neutral-300)' }}>
        <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)' }}>
              <th style={thStyle}>N°</th>
              <QuoteSortHeader label="Cliente" sortKey="client" activeSortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <QuoteSortHeader label="Status" sortKey="status" activeSortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <th style={thStyle}>Versão</th>
              <QuoteSortHeader label="Total" sortKey="total" activeSortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <QuoteSortHeader label="Data" sortKey="date" activeSortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <th className="no-print" style={{ ...thStyle, width: 120 }}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 && !search && !statusFilter && !dateFrom && !dateTo && (
              <tr><td colSpan={7}>
                <EmptyState iconPath={ICON_QUOTES} title="Nenhum orçamento cadastrado" description="Crie seu primeiro orçamento para começar."
                  action={(user?.role === 'ADMIN' || user?.role === 'SALES') ? <Link to="/quotes/new"><button style={btnPrimarySmall}>+ Novo Orçamento</button></Link> : undefined} />
              </td></tr>
            )}
            {paginated.length === 0 && (search || statusFilter || dateFrom || dateTo) && (
              <tr><td colSpan={7} style={{ padding: 'var(--space-3)', textAlign: 'center', color: 'var(--color-neutral-600)' }}>Nenhum orçamento encontrado.</td></tr>
            )}
            {paginated.map((q, i) => {
              const colors = STATUS_COLOR[q.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
              const showStatusActions = canShowStatusActions(q.status)
              const isMutating = updateStatusMutation.isPending
              const showAccept = showStatusActions && Boolean(q.activeVersion)

              return (
                <tr key={q.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                  <td data-label="N°" data-mobile-summary style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.8rem' }}>#{q.quoteNumber}</td>
                  <td data-label="Cliente" data-mobile-title style={tdStyle}>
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
                          <button onClick={() => startEditingName(q.id, q.name)} title="Editar nome" style={btnEditName}>✎</button>
                        )}
                      </div>
                    )}
                  </td>
                  <td data-label="Status" data-mobile-summary style={tdStyle}>
                    <span style={{ background: colors.bg, color: colors.text, padding: '2px 8px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {STATUS_LABEL[q.status] ?? q.status}
                    </span>
                  </td>
                  <td data-label="Versão" style={{ ...tdStyle, color: 'var(--color-neutral-600)' }}>{q.activeVersion ? `v${q.activeVersion.version}` : '—'}</td>
                  <td data-label="Total" data-mobile-summary style={{ ...tdStyle, fontWeight: 600 }}>{q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}</td>
                  <td data-label="Data" style={{ ...tdStyle, color: 'var(--color-neutral-600)', fontSize: '0.875rem' }}>{new Date(q.createdAt).toLocaleDateString('pt-BR')}</td>

                  {/* ── Ações ───────────────────────────────────────────────── */}
                  <td data-label="Ações" className="responsive-table__actions no-print" style={tdStyle}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {showAccept && (
                        <button
                          disabled={isMutating}
                          onClick={() => setAcceptModal({ quoteId: q.id, total: q.activeVersion!.total })}
                          style={{ ...btnSuccess, opacity: isMutating ? 0.6 : 1 }}
                        >
                          Aceitar
                        </button>
                      )}

                      <div data-kebab-menu>
                        <button
                          onClick={(e) => {
                            if (openMenuId === q.id) { setOpenMenuId(null); setMenuPos(null) }
                            else {
                              const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect()
                              setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
                              setOpenMenuId(q.id)
                            }
                          }}
                          style={btnKebab}
                          title="Mais ações"
                        >
                          ⋯
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pager}

      {stockWarnings.length > 0 && (
        <div style={{ position: 'fixed', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 200, background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning)', borderRadius: 8, padding: 'var(--space-2)', width: 'min(560px, calc(100vw - 24px))', boxShadow: '0 4px 16px rgba(0,0,0,0.15)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 600, color: 'var(--color-warning)', marginBottom: 'var(--space-1)' }}>Atenção: reposição de estoque necessária</p>
              <table className="responsive-table" style={{ borderCollapse: 'collapse', fontSize: '0.875rem', width: '100%' }}>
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
                      <td data-label="Produto" style={{ padding: '2px 8px' }}>{w.productName}</td>
                      <td data-label="Estoque atual" style={{ padding: '2px 8px', textAlign: 'right', fontWeight: 700, color: w.stockQty < 0 ? 'var(--color-danger)' : 'var(--color-warning)' }}>{w.stockQty}</td>
                      <td data-label="Mínimo" style={{ padding: '2px 8px', textAlign: 'right', color: 'var(--color-neutral-600)' }}>{w.minStock ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setStockWarnings([])} className="no-print" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-warning)', fontWeight: 700, fontSize: '1rem', marginLeft: 'var(--space-2)', flexShrink: 0 }}>OK, entendi</button>
          </div>
        </div>
      )}

      {openMenuId && menuPos && (() => {
        const mq = paginated.find((q) => q.id === openMenuId)
        if (!mq) return null
        const mqShowStatus = canShowStatusActions(mq.status)
        const mqMutating = updateStatusMutation.isPending
        const mqShowDuplicate = user?.role === 'ADMIN' || user?.role === 'SALES'
        const mqShowReject = mqShowStatus && mq.status !== 'REJECTED'
        const mqShowNoResponse = mqShowStatus && mq.status !== 'NO_RESPONSE'
        const mqShowExpired = mqShowStatus && mq.status !== 'EXPIRED'
        const closeMenu = () => { setOpenMenuId(null); setMenuPos(null) }
        return createPortal(
          <div data-kebab-menu style={{ ...dropdownStyle, position: 'fixed', top: menuPos.top, right: menuPos.right, left: 'unset' }}>
            <Link to="/quotes/$id" params={{ id: mq.id }} onClick={closeMenu} style={{ textDecoration: 'none' }}>
              <button style={menuItem}>Ver orçamento</button>
            </Link>
            {mqShowDuplicate && (
              <button onClick={() => { closeMenu(); void handleDuplicate(mq.id) }} disabled={duplicateMutation.isPending} style={{ ...menuItem, opacity: duplicateMutation.isPending ? 0.6 : 1 }}>
                Duplicar
              </button>
            )}
            {(mqShowReject || mqShowNoResponse || mqShowExpired) && <div style={menuDivider} />}
            {mqShowReject && (
              <button disabled={mqMutating} onClick={() => { closeMenu(); void handleChangeStatus(mq.id, 'REJECTED', 'Recusado', 'Orçamento recusado.') }} style={{ ...menuItem, ...menuItemDanger, opacity: mqMutating ? 0.6 : 1 }}>
                Recusar
              </button>
            )}
            {mqShowNoResponse && (
              <button disabled={mqMutating} onClick={() => { closeMenu(); void handleChangeStatus(mq.id, 'NO_RESPONSE', 'Sem Retorno', 'Marcado como sem retorno.') }} style={{ ...menuItem, opacity: mqMutating ? 0.6 : 1 }}>
                Sem Retorno
              </button>
            )}
            {mqShowExpired && (
              <button disabled={mqMutating} onClick={() => { closeMenu(); void handleChangeStatus(mq.id, 'EXPIRED', 'Vencido', 'Orçamento marcado como vencido.') }} style={{ ...menuItem, opacity: mqMutating ? 0.6 : 1 }}>
                Marcar como Vencido
              </button>
            )}
            {isAdmin && <div style={menuDivider} />}
            {isAdmin && (
              <button disabled={deletingId === mq.id} onClick={() => { closeMenu(); void handleDelete(mq.id, mq.quoteNumber, mq.client.name, mq.status) }} style={{ ...menuItem, ...menuItemDanger, opacity: deletingId === mq.id ? 0.6 : 1, cursor: deletingId === mq.id ? 'not-allowed' : 'pointer' }}>
                Excluir
              </button>
            )}
          </div>,
          document.body,
        )
      })()}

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

const tdStyle: React.CSSProperties = { padding: 'var(--space-1) var(--space-2)' }
const btnSuccess: React.CSSProperties = { background: 'var(--color-success)', color: 'var(--color-surface)', border: 'none', padding: '4px 12px', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }
const btnKebab: React.CSSProperties = { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-300)', padding: '3px 10px', borderRadius: 4, cursor: 'pointer', fontSize: '1rem', fontWeight: 700, lineHeight: 1, letterSpacing: 1 }
const dropdownStyle: React.CSSProperties = { position: 'absolute', right: 0, top: 'calc(100% + 4px)', background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', zIndex: 400, minWidth: 160, overflow: 'hidden' }
const menuItem: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '8px 14px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--color-neutral-800)' }
const menuItemDanger: React.CSSProperties = { color: 'var(--color-danger)' }
const menuDivider: React.CSSProperties = { height: 1, background: 'var(--color-neutral-200)', margin: '2px 0' }
const btnEditName: React.CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-neutral-400)', fontSize: '0.85rem', padding: '0 2px', lineHeight: 1, opacity: 0.7 }
const inputInlineStyle: React.CSSProperties = { border: '1px solid var(--color-primary)', borderRadius: 4, padding: '2px 6px', fontSize: '0.875rem', width: '100%', outline: 'none' }
const btnPrimarySmall: React.CSSProperties = { background: 'var(--color-primary)', color: 'var(--color-surface)', border: 'none', padding: '7px 16px', borderRadius: 4, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }
const mobileSortWrapStyle: React.CSSProperties = { marginBottom: 'var(--space-2)' }
const mobileSortLabelStyle: React.CSSProperties = { display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-neutral-600)', marginBottom: 6 }
const mobileSortControlsStyle: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }
const mobileSortSelectStyle: React.CSSProperties = { flex: '1 1 180px', minWidth: 180, padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-neutral-300)', background: 'var(--color-surface)' }
const mobileSortButtonStyle: React.CSSProperties = { border: '1px solid var(--color-neutral-300)', background: 'var(--color-neutral-100)', color: 'var(--color-neutral-900)', borderRadius: 6, padding: '8px 12px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }
