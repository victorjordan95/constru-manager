import { useMemo, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuotes } from '@/features/quotes/hooks'
import { useOverdueInstallments, useUpcomingInstallments } from '@/features/finance/hooks'
import { STATUS_LABEL, STATUS_COLOR } from '@/features/quotes/statusLabels'
import { formatCurrency } from '@/lib/format'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useAuthStore } from '@/stores/authStore'
import { PageLoading } from '@/components/PageLoading'
import '@/components/ui.css'
import './dashboard.css'

const FUNNEL = ['PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'NO_RESPONSE'] as const
const FUNNEL_TONE: Record<(typeof FUNNEL)[number], string> = {
  PENDING_REVIEW: 'var(--color-warning)',
  ACCEPTED: 'var(--color-success)',
  REJECTED: 'var(--color-danger)',
  NO_RESPONSE: 'var(--color-neutral-400)',
}

function greeting(date: Date) {
  const h = date.getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function AttentionRow({ to, tone, count, label, detail }: { to: string; tone: 'danger' | 'warn' | 'info'; count: number; label: string; detail?: string }) {
  return (
    <li>
      <Link to={to} className={`dash-attention__row dash-attention__row--${tone}`}>
        <b className="dash-attention__count">{count}</b>
        <span className="dash-attention__label">{label}</span>
        {detail && <span className="dash-attention__detail">{detail}</span>}
        <svg className="dash-attention__go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Link>
    </li>
  )
}

function Panel({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`p-card ${className}`}>
      <header className="p-card__head">
        <h2 className="p-card__title">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

export function DashboardPage() {
  usePageTitle('Painel')
  const { user } = useAuthStore()
  const canSeeQuotes = user?.role === 'ADMIN' || user?.role === 'SALES'
  const canSeeFinance = user?.role === 'ADMIN' || user?.role === 'FINANCE'

  const { data: quotes, isLoading } = useQuotes({ enabled: canSeeQuotes })
  const { data: overdue } = useOverdueInstallments({ enabled: canSeeFinance })
  const { data: upcoming } = useUpcomingInstallments({ enabled: canSeeFinance })

  const stats = useMemo(() => {
    if (!quotes) return null
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    const accepted = quotes.filter((q) => q.status === 'ACCEPTED')
    const acceptedThisMonth = accepted.filter((q) => new Date(q.updatedAt ?? q.createdAt) >= startOfMonth)
    const byStatus = Object.fromEntries(FUNNEL.map((s) => [s, quotes.filter((q) => q.status === s).length])) as Record<(typeof FUNNEL)[number], number>
    const recent = [...quotes]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)
    return {
      pending: byStatus.PENDING_REVIEW,
      acceptedThisMonth: acceptedThisMonth.length,
      revenueThisMonth: acceptedThisMonth.reduce((sum, q) => sum + (q.activeVersion?.total ?? 0), 0),
      totalRevenue: accepted.reduce((sum, q) => sum + (q.activeVersion?.total ?? 0), 0),
      byStatus,
      funnelTotal: FUNNEL.reduce((sum, s) => sum + byStatus[s], 0),
      recent,
    }
  }, [quotes])

  const overdueTotal = useMemo(() => (overdue ?? []).reduce((s, i) => s + i.amount, 0), [overdue])
  const upcomingTotal = useMemo(() => (upcoming ?? []).reduce((s, i) => s + i.amount, 0), [upcoming])

  if (canSeeQuotes && isLoading) return <PageLoading />

  const now = new Date()
  const weekday = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const today = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  const monthName = now.toLocaleDateString('pt-BR', { month: 'long' })
  const attention = [
    canSeeFinance && (overdue?.length ?? 0) > 0 && (
      <AttentionRow key="overdue" to="/finance" tone="danger" count={overdue!.length} label={plural(overdue!.length, 'parcela vencida', 'parcelas vencidas')} detail={formatCurrency(overdueTotal)} />
    ),
    stats && stats.pending > 0 && (
      <AttentionRow key="review" to="/quotes" tone="warn" count={stats.pending} label={plural(stats.pending, 'orçamento em análise', 'orçamentos em análise')} detail="Aguardando revisão" />
    ),
    canSeeFinance && (upcoming?.length ?? 0) > 0 && (
      <AttentionRow key="upcoming" to="/finance" tone="info" count={upcoming!.length} label={`${plural(upcoming!.length, 'parcela vence', 'parcelas vencem')} em 15 dias`} detail={formatCurrency(upcomingTotal)} />
    ),
  ].filter(Boolean)

  return (
    <div className="app-page--wide dash">
      <div className="p-page-head">
        <div>
          <h1>Painel</h1>
          <p className="p-page-head__sub">{greeting(now)}. {today}.</p>
        </div>
        <div className="dash__actions">
          {canSeeFinance && <Link to="/expenses/new" className="p-btn p-btn--secondary">Registrar despesa</Link>}
          {canSeeQuotes && (
            <Link to="/quotes/new" className="p-btn p-btn--primary">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" /></svg>
              Novo orçamento
            </Link>
          )}
        </div>
      </div>

      <section className="dash-attention" aria-labelledby="dash-attention-title">
        <h2 id="dash-attention-title" className="dash-section-title">Precisa de você</h2>
        {attention.length > 0 ? (
          <ul className="dash-attention__list">{attention}</ul>
        ) : (
          <p className="dash-attention__clear">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Nada atrasado nem esperando revisão. Siga com a obra.
          </p>
        )}
      </section>

      {stats && (
        <div className="dash-grid">
          <Panel title="Orçamentos recentes" action={<Link to="/quotes" className="p-link dash-more">Ver todos</Link>} className="dash-recent">
            {stats.recent.length === 0 ? (
              <p className="dash-empty">Nenhum orçamento ainda. <Link to="/quotes/new" className="p-link">Criar o primeiro</Link></p>
            ) : (
              <table className="responsive-table dash-table">
                <thead>
                  <tr><th scope="col">Orçamento</th><th scope="col">Status</th><th scope="col" className="dash-num">Valor</th><th scope="col">Criado em</th></tr>
                </thead>
                <tbody>
                  {stats.recent.map((q) => {
                    const c = STATUS_COLOR[q.status]
                    return (
                      <tr key={q.id} className="tr-hover">
                        <td data-label="Orçamento" data-mobile-title>
                          <Link to="/quotes/$id" params={{ id: q.id }} className="dash-table__name">{q.name ?? q.client.name}</Link>
                          <small>#{q.quoteNumber}</small>
                        </td>
                        <td data-label="Status">
                          <span className="p-badge" style={{ background: c.bg, color: c.text }}>{STATUS_LABEL[q.status] ?? q.status}</span>
                        </td>
                        <td data-label="Valor" className="dash-num">{q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}</td>
                        <td data-label="Criado em" className="dash-muted">{new Date(q.createdAt).toLocaleDateString('pt-BR')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title={`Resultado de ${monthName}`} className="dash-month">
            <div className="p-card__body">
              <p className="dash-month__label">Aprovado no mês</p>
              <p className="dash-month__value">{formatCurrency(stats.revenueThisMonth)}</p>
              <p className="dash-muted">{plural(stats.acceptedThisMonth, 'orçamento aceito', 'orçamentos aceitos')} · {formatCurrency(stats.totalRevenue)} desde o início</p>

              <h3 className="dash-funnel__title">Orçamentos por situação</h3>
              {stats.funnelTotal > 0 && (
                <div className="dash-funnel__bar" aria-hidden="true">
                  {FUNNEL.map((s) => stats.byStatus[s] > 0 && (
                    <i key={s} style={{ flexGrow: stats.byStatus[s], background: FUNNEL_TONE[s] }} />
                  ))}
                </div>
              )}
              <ul className="dash-funnel__list">
                {FUNNEL.map((s) => (
                  <li key={s}>
                    <span className="dash-funnel__dot" style={{ background: FUNNEL_TONE[s] }} aria-hidden="true" />
                    <span>{STATUS_LABEL[s]}</span>
                    <b>{stats.byStatus[s]}</b>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
      )}

      {canSeeFinance && upcoming && upcoming.length > 0 && (
        <Panel title="Próximos vencimentos" action={<Link to="/finance" className="p-link dash-more">Ver financeiro</Link>} className="dash-upcoming">
          <table className="responsive-table dash-table">
            <thead>
              <tr><th scope="col">Cliente</th><th scope="col">Vencimento</th><th scope="col" className="dash-num">Valor</th></tr>
            </thead>
            <tbody>
              {upcoming.map((inst) => (
                <tr key={inst.id} className="tr-hover">
                  <td data-label="Cliente" data-mobile-title><strong>{inst.clientName}</strong></td>
                  <td data-label="Vencimento" className="dash-muted">
                    {new Date(inst.dueDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {inst.daysUntilDue <= 3 && (
                      <span className="p-badge p-badge--warn dash-soon">{inst.daysUntilDue === 0 ? 'hoje' : `em ${inst.daysUntilDue} ${inst.daysUntilDue === 1 ? 'dia' : 'dias'}`}</span>
                    )}
                  </td>
                  <td data-label="Valor" className="dash-num">{formatCurrency(inst.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  )
}
