import React, { useState } from 'react'
import { EditClausesModal } from './EditClausesModal'
import { Link, useParams, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuote, useUpdateStatus, useDuplicateQuote, useShareQuote } from './hooks'
import { PrintButton } from '@/components/PrintButton'
import { STATUS_LABEL, STATUS_COLOR } from './statusLabels'
import { formatCurrency } from '@/lib/format'
import { formatQuantity, lineTotalCents } from '@/lib/quantity'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/stores/toastStore'
import type { QuoteVersion, StockWarning } from './types'
import { AcceptQuoteModal } from './AcceptQuoteModal'
import { canAcceptQuote } from './quoteAccess'
import { getQuotePix, type QuotePix } from './api'
import { useCurrentOrganization } from '@/features/organizations/hooks'
import { Breadcrumb } from '@/components/Breadcrumb'
import { usePageTitle } from '@/hooks/usePageTitle'
import { PageLoading } from '@/components/PageLoading'
import { useConfirm } from '@/components/useConfirm'
import { PlusIcon } from '@/components/PlusIcon'
import { whatsappPhone } from '@/lib/whatsapp'
import { PendingReturnLink } from '@/features/pending/SourceLink'
import { QuoteFollowUp } from './QuoteFollowUp'

export function QuoteDetailPage() {
  const params = useParams({ strict: false }) as { id: string }
  const { returnTo } = useSearch({ strict: false }) as { returnTo?: string }
  const { data: quote, isLoading, error } = useQuote(params.id)
  const { user } = useAuthStore()
  usePageTitle(quote ? `Orçamento #${quote.quoteNumber}` : 'Orçamento')
  const { data: currentOrg } = useCurrentOrganization()
  const [showAcceptModal, setShowAcceptModal] = useState(false)
  const [showEditClauses, setShowEditClauses] = useState(false)
  const [clausesExpanded, setClausesExpanded] = useState(false)
  const [stockWarnings, setStockWarnings] = useState<StockWarning[]>([])
  const [pdfGenerating, setPdfGenerating] = useState(false)
  const updateStatusMutation = useUpdateStatus()
  const navigate = useNavigate()
  const duplicateMutation = useDuplicateQuote()
  const shareMutation = useShareQuote()
  const toast = useToast()
  const { confirm, modal } = useConfirm()

  async function handleDownloadPDF() {
    if (!quote?.activeVersion || pdfGenerating) return
    setPdfGenerating(true)
    try {
      const [{ generateQuotePDF }, { toQuotePdfInput }] = await Promise.all([
        import('./QuotePDF'),
        import('./pdfTypes'),
      ])
      let pix: QuotePix | undefined
      if (quote.sale) {
        try { pix = await getQuotePix(quote.id) } catch { pix = undefined }
      }
      await generateQuotePDF(toQuotePdfInput(quote, currentOrg), pix)
    } catch {
      toast.error('Não foi possível gerar o PDF. Tente novamente.')
    } finally {
      setPdfGenerating(false)
    }
  }

  async function handleShare() {
    if (!quote) return
    try {
      const result = await shareMutation.mutateAsync(quote.id)
      const publicUrl = `${window.location.origin}/p/quotes/${result.publicToken}`

      const phone = whatsappPhone(quote.client.phone)
      if (phone) {
        const message = `Olá ${quote.client.name}, seu orçamento nº ${quote.quoteNumber} está disponível: ${publicUrl}`
        const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
        const tab = window.open(waUrl, '_blank')
        if (!tab) window.location.href = waUrl
      } else {
        await navigator.clipboard.writeText(publicUrl)
        toast.success('Link copiado! Cole onde quiser.')
      }
    } catch {
      toast.error('Não foi possível gerar o link. Tente novamente.')
    }
  }

  async function handleChangeStatus(status: 'PENDING_REVIEW' | 'EXPIRED' | 'NO_RESPONSE' | 'REJECTED' | 'CANCELLED', label: string) {
    const ok = await confirm({
      title: `Marcar como ${label}`,
      message: `Você deseja mesmo marcar este orçamento como "${label}"?`,
      confirmLabel: 'Confirmar',
      danger: status === 'REJECTED' || status === 'CANCELLED',
    })
    if (ok) updateStatusMutation.mutate({ id: quote!.id, payload: { status } })
  }

  async function handleDuplicate() {
    const ok = await confirm({
      title: 'Duplicar orçamento',
      message: 'Você deseja mesmo criar uma cópia deste orçamento?',
      confirmLabel: 'Duplicar',
    })
    if (!ok) return
    const result = await duplicateMutation.mutateAsync(quote!.id)
    void navigate({ to: '/quotes/$id', params: { id: result.id } })
  }

  if (isLoading) return <PageLoading />
  if (error || !quote) return <p style={{ color: 'var(--color-danger)' }}>Orçamento não encontrado.</p>

  const colors = STATUS_COLOR[quote.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
  const decisions = quote.decisions ?? []
  const canAddVersion =
    !['ACCEPTED', 'CLIENT_ACCEPTED', 'CANCELLED'].includes(quote.status) &&
    (user?.role === 'ADMIN' || user?.role === 'SALES')
  const isAdmin = user?.role === 'ADMIN'
  const canChangeStatus = isAdmin && !['ACCEPTED', 'CLIENT_ACCEPTED', 'CANCELLED', 'DRAFT'].includes(quote.status)
  const canAccept = canAcceptQuote(quote.status, isAdmin, quote.activeVersion !== null)

  return (
    <div className="app-page--wide" style={{ minWidth: 0 }}>
      {modal}
      <Breadcrumb items={[{ label: 'Orçamentos', to: '/quotes' }, { label: `#${quote.quoteNumber} — ${quote.name ?? quote.client.name}` }]} />
      {stockWarnings.length > 0 && (
        <div
          className="quote-detail__warning"
          style={{
            background: 'var(--color-warning-bg)',
            border: '1px solid var(--color-warning)',
            borderRadius: 8,
            padding: 'var(--space-2)',
            marginBottom: 'var(--space-3)',
          }}
        >
          <div className="quote-detail__warning-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <p style={{ fontWeight: 600, color: 'var(--color-warning)', marginBottom: 'var(--space-1)' }}>
                Atenção: reposição de estoque necessária
              </p>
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
                      <td data-label="Estoque atual" style={{ padding: '2px 8px', textAlign: 'right', fontWeight: 700, color: w.stockQty < 0 ? 'var(--color-danger)' : 'var(--color-warning)' }}>
                        {formatQuantity(w.stockQty)}
                      </td>
                      <td data-label="Mínimo" style={{ padding: '2px 8px', textAlign: 'right', color: 'var(--color-neutral-600)' }}>
                        {w.minStock ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              onClick={() => setStockWarnings([])}
              className="no-print"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-warning)',
                fontWeight: 700,
                fontSize: '1rem',
                marginLeft: 'var(--space-2)',
                flexShrink: 0,
              }}
              aria-label="Fechar aviso"
            >
              OK, entendi
            </button>
          </div>
        </div>
      )}
      {/* Header */}
      <QuoteFollowUp quote={quote} />
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <Link to="/quotes" style={{ color: 'var(--color-primary)', fontSize: '0.875rem', textDecoration: 'none' }}>
          ← Orçamentos
        </Link>
        {returnTo && <div className="no-print"><PendingReturnLink returnTo={returnTo} /></div>}
        <div className="quote-detail__header-row" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <h1 style={{ fontSize: '1.5rem', margin: 0 }}>{quote.client.name}</h1>
          <span
            style={{
              background: colors.bg,
              color: colors.text,
              padding: '4px 12px',
              borderRadius: 12,
              fontSize: '0.875rem',
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {STATUS_LABEL[quote.status] ?? quote.status}
          </span>
          <PrintButton className="page-actions" label="Baixar / imprimir" style={{ marginLeft: 'auto', padding: '6px 10px', border: '1px solid var(--color-neutral-300)', borderRadius: 6, background: 'var(--color-surface)', color: 'var(--color-primary)', fontWeight: 600 }} />
        </div>
        <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', marginTop: 2 }}>
          Criado em {new Date(quote.createdAt).toLocaleDateString('pt-BR')}
        </p>
        {/* Zone 1 — Status transitions */}
        {canChangeStatus && (
          <div className="quote-detail__status-actions no-print" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 'var(--space-2)' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)', fontWeight: 500, flexShrink: 0 }}>
              Marcar como:
            </span>
            {quote.status !== 'PENDING_REVIEW' && (
              <button
                disabled={updateStatusMutation.isPending}
                onClick={() => void handleChangeStatus('PENDING_REVIEW', 'Em análise')}
                style={statusBtnStyle('warning')}
              >
                Em análise
              </button>
            )}
            {quote.status !== 'EXPIRED' && (
              <button
                disabled={updateStatusMutation.isPending}
                onClick={() => void handleChangeStatus('EXPIRED', 'Vencido')}
                style={statusBtnStyle('expired')}
              >
                Vencido
              </button>
            )}
            {quote.status !== 'NO_RESPONSE' && (
              <button
                disabled={updateStatusMutation.isPending}
                onClick={() => void handleChangeStatus('NO_RESPONSE', 'Sem retorno')}
                style={statusBtnStyle('neutral')}
              >
                Sem retorno
              </button>
            )}
            {quote.status !== 'REJECTED' && (
              <button
                disabled={updateStatusMutation.isPending}
                onClick={() => void handleChangeStatus('REJECTED', 'Rejeitado')}
                style={statusBtnStyle('danger')}
              >
                Rejeitar
              </button>
            )}
            {quote.status !== 'CANCELLED' && (
              <button
                disabled={updateStatusMutation.isPending}
                onClick={() => void handleChangeStatus('CANCELLED', 'Cancelado')}
                style={statusBtnStyle('danger')}
              >
                Cancelar
              </button>
            )}
          </div>
        )}

        {/* Zone 2 — Document actions */}
        <div className="quote-detail__doc-actions no-print" style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginTop: 'var(--space-2)',
          paddingTop: canChangeStatus ? 'var(--space-2)' : 0,
          borderTop: canChangeStatus ? '1px solid var(--color-neutral-200)' : 'none',
        }}>
          {canAccept && (
            <button
              onClick={() => setShowAcceptModal(true)}
              disabled={updateStatusMutation.isPending}
              style={{
                background: 'var(--color-success)',
                color: 'var(--color-surface)',
                border: 'none',
                padding: '6px var(--space-2)',
                borderRadius: 4,
                cursor: updateStatusMutation.isPending ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: 600,
                opacity: updateStatusMutation.isPending ? 0.7 : 1,
              }}
            >
              Aceitar
            </button>
          )}
          {canAddVersion && (
            <Link
              to="/quotes/$id/versions/new"
              params={{ id: quote.id }}
              style={{
                background: 'transparent',
                color: 'var(--color-primary)',
                textDecoration: 'none',
                padding: '6px var(--space-2)',
                borderRadius: 4,
                fontSize: '0.875rem',
                fontWeight: 600,
                border: '1px solid var(--color-primary)',
              }}
            >
              <PlusIcon />Nova versão
            </Link>
          )}
          {(canAccept || canAddVersion) && quote.activeVersion && (
            <div style={{ width: 1, height: 24, background: 'var(--color-neutral-300)', flexShrink: 0 }} />
          )}
          {quote.activeVersion && (
            <button
              onClick={() => void handleDownloadPDF()}
              disabled={pdfGenerating}
              aria-busy={pdfGenerating}
              style={{ ...actionBtnStyle, opacity: pdfGenerating ? 0.7 : 1, cursor: pdfGenerating ? 'wait' : 'pointer' }}
            >
              {pdfGenerating ? 'Gerando PDF...' : 'Baixar PDF'}
            </button>
          )}
          {quote.activeVersion && (
            <button
              onClick={() => void handleShare()}
              disabled={shareMutation.isPending}
              style={{
                ...actionBtnStyle,
                background: '#25D366',
                color: '#fff',
                border: 'none',
                opacity: shareMutation.isPending ? 0.7 : 1,
                cursor: shareMutation.isPending ? 'not-allowed' : 'pointer',
              }}
            >
              {shareMutation.isPending
                ? '...'
                : (quote.client.phone?.replace(/\D/g, '').length ?? 0) >= 10
                  ? 'Enviar pelo WhatsApp'
                  : 'Copiar link do orçamento'}
            </button>
          )}
          {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
            <button
              onClick={() => void handleDuplicate()}
              disabled={duplicateMutation.isPending}
              style={{ ...actionBtnStyle, opacity: duplicateMutation.isPending ? 0.6 : 1, cursor: duplicateMutation.isPending ? 'not-allowed' : 'pointer' }}
            >
              {duplicateMutation.isPending ? 'Duplicando...' : 'Duplicar'}
            </button>
          )}
        </div>
      </div>

      {/* Two-column layout: main content + margin sidebar */}
      <div className="quote-detail__layout">

        {/* Main column */}
        <div className="quote-detail__main" style={{ flex: 1, minWidth: 0 }}>

          {/* Active version */}
          {quote.activeVersion && (
            <VersionCard version={quote.activeVersion} isActive />
          )}

          {/* Version history (all non-active versions) */}
          {quote.versions.length > 1 && (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>
                Histórico de versões
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {quote.versions
                  .filter((v) => v.id !== quote.activeVersion?.id)
                  .map((v) => (
                    <VersionCard key={v.id} version={v} isActive={false} />
                  ))}
              </div>
            </div>
          )}

          {/* Clauses */}
          <div className="quote-detail__clauses" style={{ marginTop: 'var(--space-3)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'visible' }}>
            <div
              className="quote-detail__clauses-header"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 'var(--space-2)', background: 'var(--color-primary-bg)', cursor: 'pointer', borderRadius: clausesExpanded ? '8px 8px 0 0' : 8 }}
              onClick={() => setClausesExpanded((v) => !v)}
            >
              <span style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--color-primary)' }}>
                Cláusulas{quote.selectedClauses.length > 0 ? ` (${quote.selectedClauses.length})` : ''}
              </span>
              <div className="quote-detail__clauses-actions no-print" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {(user?.role === 'ADMIN' || user?.role === 'SALES') && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowEditClauses(true) }}
                    style={{ fontSize: '0.75rem', padding: '3px 10px', borderRadius: 4, border: '1px solid var(--color-primary)', background: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Editar
                  </button>
                )}
                <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)', userSelect: 'none' }}>
                  {clausesExpanded ? '▲' : '▼'}
                </span>
              </div>
            </div>

            {clausesExpanded && (
              <div className="quote-detail__clauses-body" style={{ padding: 'var(--space-2)', display: 'flex', flexDirection: 'column', gap: 12, borderTop: '1px solid var(--color-neutral-300)' }}>
                {quote.selectedClauses.length === 0 && !quote.customClausesText && (
                  <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-500)', margin: 0 }}>
                    Nenhuma cláusula selecionada.
                  </p>
                )}
                {quote.selectedClauses.length > 0 && (
                  <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {[...quote.selectedClauses]
                      .sort((a, b) => a.clause.order - b.clause.order)
                      .map((sc) => (
                        <li key={sc.id} style={{ fontSize: '0.875rem', color: 'var(--color-neutral-800)' }}>
                          <span style={{ fontWeight: 700 }}>{sc.clause.title}</span>
                          <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: 'var(--color-neutral-600)', lineHeight: 1.5 }}>
                            {sc.clause.body}
                          </p>
                        </li>
                      ))}
                  </ol>
                )}
                {quote.customClausesText && (
                  <div style={{ borderTop: quote.selectedClauses.length > 0 ? '1px solid var(--color-neutral-200)' : undefined, paddingTop: quote.selectedClauses.length > 0 ? 10 : 0 }}>
                    <p style={{ margin: '0 0 6px', fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
                      Disposições adicionais
                    </p>
                    <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {quote.customClausesText
                        .split('\n')
                        .filter((line) => line.trim() !== '')
                        .map((line, i) => (
                          <li key={i} style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', lineHeight: 1.5 }}>
                            {line.trim()}
                          </li>
                        ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>

          {decisions.length > 0 && (
            <section aria-labelledby="quote-decision-history-title" style={{ marginTop: 'var(--space-3)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, padding: 'var(--space-2)' }}>
              <h2 id="quote-decision-history-title" style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 var(--space-2)' }}>
                Histórico de decisões
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {decisions.map((decision) => {
                  const version = quote.versions.find((item) => item.id === decision.versionId)
                  const accepted = decision.decision === 'ACCEPTED'
                  return (
                    <article key={decision.id} style={{ borderTop: '1px solid var(--color-neutral-200)', paddingTop: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <strong style={{ color: accepted ? 'var(--color-success)' : 'var(--color-danger)' }}>
                          {accepted ? 'Aceite pelo cliente' : 'Recusa pelo cliente'}
                        </strong>
                        <time dateTime={decision.decidedAt} style={{ color: 'var(--color-neutral-500)', fontSize: '0.75rem' }}>
                          {new Date(decision.decidedAt).toLocaleString('pt-BR')}
                        </time>
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--color-neutral-600)' }}>
                        {version ? `Versão ${version.version}` : 'Versão registrada'} · Origem: {decision.source === 'PUBLIC_LINK' ? 'link público' : decision.source}
                      </p>
                      {decision.reason && (
                        <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--color-neutral-800)', whiteSpace: 'pre-wrap' }}>
                          Motivo: {decision.reason}
                        </p>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          )}

        </div>

        {/* Sidebar: Margin card */}
        {quote.activeVersion && (
          <div className="quote-detail__sidebar" style={{ width: 240, flexShrink: 0, position: 'sticky', top: 20 }}>
            <MarginCard version={quote.activeVersion} total={quote.sale?.total ?? quote.activeVersion.total} />
          </div>
        )}

      </div>

      {/* Sale info */}
      {quote.sale && (
        <div
          style={{
            marginTop: 'var(--space-3)',
            background: 'var(--color-success-bg)',
            border: '1px solid var(--color-success)',
            borderRadius: 8,
            padding: 'var(--space-2) var(--space-3)',
          }}
        >
          <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 8, color: 'var(--color-success)' }}>
            Venda Registrada
          </h2>
          <p style={{ fontSize: '0.875rem' }}>
            Tipo:{' '}
            <strong>{quote.sale.paymentType === 'LUMP_SUM' ? 'À vista' : 'Parcelado'}</strong>
            {quote.sale.downPayment > 0 && (
              <> · Entrada: <strong>{formatCurrency(quote.sale.downPayment)}</strong></>
            )}
            {' '}· Total: <strong>{formatCurrency(quote.sale.total)}</strong>
            {quote.sale.cashDiscountAmount > 0 && (
              <> · Desconto à vista: <strong>{formatCurrency(quote.sale.cashDiscountAmount)}</strong></>
            )}
          </p>
          {quote.sale.installments.length > 0 && (
            <table className="responsive-table" style={{ marginTop: 8, width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', paddingBottom: 4, color: 'var(--color-neutral-600)' }}>Vencimento</th>
                  <th style={{ textAlign: 'right', paddingBottom: 4, color: 'var(--color-neutral-600)' }}>Valor</th>
                  <th style={{ textAlign: 'right', paddingBottom: 4, color: 'var(--color-neutral-600)' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {quote.sale.installments.map((inst) => (
                  <tr key={inst.id}>
                    <td data-label="Vencimento" style={{ paddingTop: 4 }}>{new Date(inst.dueDate).toLocaleDateString('pt-BR')}</td>
                    <td data-label="Valor" style={{ paddingTop: 4, textAlign: 'right' }}>{formatCurrency(inst.amount)}</td>
                    <td
                      data-label="Status"
                      style={{
                        paddingTop: 4,
                        textAlign: 'right',
                        color: inst.status === 'PAID' ? 'var(--color-success)' : inst.status === 'OVERDUE' ? 'var(--color-danger)' : 'var(--color-neutral-600)',
                      }}
                    >
                      {inst.status === 'PAID' ? 'Pago' : inst.status === 'OVERDUE' ? 'Vencido' : 'Pendente'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {showAcceptModal && (
        <AcceptQuoteModal
          quoteId={quote.id}
          total={quote.activeVersion!.total}
          cashDiscountPercent={quote.cashDiscountPercent}
          onClose={() => setShowAcceptModal(false)}
          onAccepted={(warnings) => {
            setShowAcceptModal(false)
            setStockWarnings(warnings)
          }}
        />
      )}
      {showEditClauses && (
        <EditClausesModal
          quote={quote}
          onClose={() => setShowEditClauses(false)}
        />
      )}
    </div>
  )
}

function statusBtnStyle(variant: 'warning' | 'expired' | 'neutral' | 'danger'): React.CSSProperties {
  const styles: Record<string, React.CSSProperties> = {
    warning: { background: 'var(--color-warning-bg)', color: 'var(--color-warning)', border: '1px solid var(--color-warning)' },
    expired: { background: 'var(--color-warning-bg)', color: 'var(--color-warning-text)', border: '1px solid var(--color-warning)' },
    neutral: { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-300)' },
    danger: { background: 'var(--color-danger-bg)', color: 'var(--color-danger)', border: '1px solid var(--color-danger)' },
  }
  return {
    ...styles[variant],
    padding: '4px 10px',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: '0.75rem',
    fontWeight: 600,
  }
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-900)',
  border: '1px solid var(--color-neutral-300)',
  padding: '6px var(--space-2)',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: '0.875rem',
  fontWeight: 600,
}

function renderVersionItems(version: QuoteVersion) {
  const isMultiSection = version.sections.length > 0

  if (isMultiSection) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {version.sections.map((section) => (
            <div key={section.id} style={{ border: '1px solid var(--color-neutral-300)', borderRadius: 6, overflow: 'hidden' }}>
              <div style={{ background: 'var(--color-primary)', color: 'var(--color-surface)', padding: '8px 12px', fontWeight: 600, fontSize: '0.875rem' }}>
                {section.name}
              </div>
            <table className="responsive-table responsive-table--report" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ background: 'var(--color-neutral-100)' }}>
                  <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>#</th>
                  <th style={{ textAlign: 'left', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Produto</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Qtd</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Unit.</th>
                  <th style={{ textAlign: 'right', padding: '6px 12px', color: 'var(--color-neutral-600)', fontWeight: 500 }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {section.items.map((item, i) => (
                  <tr key={item.id} style={{ borderTop: '1px solid var(--color-neutral-300)' }}>
                    <td style={{ padding: '6px 12px', color: 'var(--color-neutral-600)' }}>{i + 1}</td>
                    <td style={{ padding: '6px 12px' }}>
                      {item.product
                        ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                        : item.kit?.name ?? '—'}
                      {item.kit && <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', marginLeft: 4 }}>[kit]</span>}
                    </td>
                    <td style={{ padding: '6px 12px', textAlign: 'right' }}>{formatQuantity(item.quantity)}</td>
                    <td style={{ padding: '6px 12px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
                    <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 500 }}>{formatCurrency(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: '2px solid var(--color-neutral-300)', background: 'var(--color-neutral-100)' }}>
                  <td colSpan={4} style={{ padding: '6px 12px', textAlign: 'right', fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
                    {section.laborCost > 0 && `M.O.: ${formatCurrency(section.laborCost)} · `}Subtotal
                  </td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>
                    {formatCurrency(section.subtotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
      </div>
    )
  }

  return (
    <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
      <thead>
        <tr style={{ background: 'var(--color-neutral-100)' }}>
          <th style={{ textAlign: 'left', padding: '4px 8px', color: 'var(--color-neutral-600)' }}>Item</th>
          <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--color-neutral-600)' }}>Qtd</th>
          <th style={{ textAlign: 'right', padding: '4px 8px', color: 'var(--color-neutral-600)' }}>Unit.</th>
          <th style={{ textAlign: 'right', padding: '4px 8px', color: 'var(--color-neutral-600)' }}>Total</th>
        </tr>
      </thead>
      <tbody>
        {version.items.map((item) => (
          <tr key={item.id} style={{ borderTop: '1px solid var(--color-neutral-200)' }}>
            <td data-label="Item" style={{ padding: '4px 8px' }}>
              {item.product
                ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
                : item.kit?.name ?? '—'}
              {item.kit && (
                <span style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', marginLeft: 4 }}>
                  [kit]
                </span>
              )}
            </td>
            <td data-label="Qtd" style={{ padding: '4px 8px', textAlign: 'center' }}>{formatQuantity(item.quantity)}</td>
            <td data-label="Unit." style={{ padding: '4px 8px', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
            <td data-label="Total" style={{ padding: '4px 8px', textAlign: 'right', fontWeight: 600 }}>
              {formatCurrency(item.lineTotal)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function computeMargin(version: QuoteVersion, total: number) {
  const allItems =
    version.sections.length > 0
      ? version.sections.flatMap((s) => s.items)
      : version.items
  const totalLaborCost =
    version.sections.length > 0
      ? version.sections.reduce((s, sec) => s + sec.laborCost, 0)
      : version.laborCost
  const hasKitItems = allItems.some((item) => item.kitId !== null)
  const productItems = allItems.filter((item) => item.product !== null)
  const materialCost = productItems.reduce(
    (s, item) => s + lineTotalCents(item.quantity, item.product!.basePrice),
    0,
  )
  const grossMargin = total - materialCost - totalLaborCost
  const marginPercent = total > 0 ? (grossMargin / total) * 100 : 0
  return { materialCost, totalLaborCost, grossMargin, marginPercent, hasKitItems }
}

// `total` is what was actually sold (after any cash discount), else the proposal total.
function MarginCard({ version, total }: { version: QuoteVersion; total: number }) {
  const { materialCost, totalLaborCost, grossMargin, marginPercent, hasKitItems } =
    computeMargin(version, total)
  const color =
    marginPercent >= 20
      ? 'var(--color-success)'
      : marginPercent >= 10
        ? 'var(--color-warning)'
        : 'var(--color-danger)'
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-neutral-300)',
        borderRadius: 10,
        padding: '20px 24px',
        marginTop: 'var(--space-3)',
      }}
      className="quote-detail__margin-card"
    >
      <h2
        style={{
          fontSize: '0.875rem',
          fontWeight: 700,
          color: 'var(--color-neutral-500)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: 16,
        }}
      >
        Margem do Orçamento
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.875rem' }}>
        <MarginRow label="Valor total" value={total} />
        <MarginRow label="(-) Custo dos materiais" value={-materialCost} />
        <MarginRow label="(-) Mão de obra" value={-totalLaborCost} />
        <div
          style={{
            borderTop: '1px solid var(--color-neutral-300)',
            paddingTop: 8,
            marginTop: 4,
            display: 'flex',
            justifyContent: 'space-between',
            fontWeight: 700,
          }}
        >
          <span>(=) Margem bruta</span>
          <span style={{ color }}>
            {formatCurrency(grossMargin)} ({marginPercent.toFixed(1)}%)
          </span>
        </div>
      </div>
      {hasKitItems && (
        <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)', marginTop: 8 }}>
          * Kits não incluídos no custo de materiais.
        </p>
      )}
    </div>
  )
}

function MarginRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="quote-detail__margin-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ color: 'var(--color-neutral-600)' }}>{label}</span>
      <span>{formatCurrency(value)}</span>
    </div>
  )
}

function VersionCard({ version, isActive }: { version: QuoteVersion; isActive: boolean }) {
  return (
    <div
      className="quote-detail__version-card"
      style={{
        background: 'var(--color-surface)',
        border: `1px solid ${isActive ? 'var(--color-primary)' : 'var(--color-neutral-300)'}`,
        borderRadius: 8,
        padding: 'var(--space-2) var(--space-3)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ fontWeight: 600 }}>
          Versão {version.version}
          {isActive && (
            <span
              style={{
                marginLeft: 8,
                fontSize: '0.75rem',
                color: 'var(--color-primary)',
                background: 'var(--color-primary-bg)',
                padding: '2px 6px',
                borderRadius: 10,
              }}
            >
              ativa
            </span>
          )}
        </span>
        <span style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)' }}>
          {new Date(version.createdAt).toLocaleDateString('pt-BR')}
        </span>
      </div>
      {renderVersionItems(version)}
      <div
        className="quote-detail__version-summary"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 'var(--space-3)',
          flexWrap: 'wrap',
          marginTop: 8,
          fontSize: '0.875rem',
        }}
      >
        <span style={{ color: 'var(--color-neutral-600)' }}>Subtotal: {formatCurrency(version.subtotal)}</span>
        {version.laborCost > 0 && (
          <span style={{ color: 'var(--color-neutral-600)' }}>M.O.: +{formatCurrency(version.laborCost)}</span>
        )}
        {version.discount > 0 && (
          <span style={{ color: 'var(--color-neutral-600)' }}>Desconto: -{formatCurrency(version.discount)}</span>
        )}
        <strong>Total: {formatCurrency(version.total)}</strong>
      </div>
    </div>
  )
}
