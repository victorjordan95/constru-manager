import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuotes } from '@/features/quotes/hooks'
import { STATUS_LABEL, STATUS_COLOR } from '@/features/quotes/statusLabels'
import { formatCurrency } from '@/lib/format'
import { usePageTitle } from '@/hooks/usePageTitle'

export function DashboardPage() {
  usePageTitle('Painel')
  const { data: quotes, isLoading } = useQuotes()

  const stats = useMemo(() => {
    if (!quotes) return null
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const pending   = quotes.filter((q) => q.status === 'PENDING_REVIEW')
    const acceptedThisMonth = quotes.filter(
      (q) => q.status === 'ACCEPTED' && new Date(q.updatedAt ?? q.createdAt) >= startOfMonth,
    )
    const revenueThisMonth = acceptedThisMonth.reduce(
      (sum, q) => sum + (q.activeVersion?.total ?? 0), 0,
    )
    const totalRevenue = quotes
      .filter((q) => q.status === 'ACCEPTED')
      .reduce((sum, q) => sum + (q.activeVersion?.total ?? 0), 0)

    const byStatus = {
      PENDING_REVIEW: quotes.filter((q) => q.status === 'PENDING_REVIEW').length,
      ACCEPTED:       quotes.filter((q) => q.status === 'ACCEPTED').length,
      REJECTED:       quotes.filter((q) => q.status === 'REJECTED').length,
      NO_RESPONSE:    quotes.filter((q) => q.status === 'NO_RESPONSE').length,
    }

    const recent = [...quotes]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)

    return { pending, acceptedThisMonth, revenueThisMonth, totalRevenue, byStatus, recent }
  }, [quotes])

  if (isLoading) return <p style={{ color: 'var(--color-neutral-600)' }}>Carregando...</p>
  if (!stats) return null

  return (
    <div style={{ maxWidth: 960 }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-3)' }}>Painel</h1>

      {/* KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 16, marginBottom: 'var(--space-4)' }}>
        <KpiCard label="Em aberto" value={String(stats.pending.length)} sub="orçamentos aguardando" color="var(--color-warning)" />
        <KpiCard label="Aprovados este mês" value={String(stats.acceptedThisMonth.length)} sub="orçamentos aceitos" color="var(--color-success)" />
        <KpiCard label="Receita este mês" value={formatCurrency(stats.revenueThisMonth)} sub="de orçamentos aceitos" color="var(--color-primary)" />
        <KpiCard label="Receita total" value={formatCurrency(stats.totalRevenue)} sub="todos os tempos" color="var(--color-neutral-600)" />
      </div>

      {/* Status breakdown + Recent */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20, alignItems: 'start' }}>
        {/* Status breakdown */}
        <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', padding: '20px 24px' }}>
          <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 16 }}>Por Status</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(Object.entries(stats.byStatus) as [keyof typeof stats.byStatus, number][]).map(([status, count]) => {
              const c = STATUS_COLOR[status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
              return (
                <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ background: c.bg, color: c.text, padding: '2px 10px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600 }}>
                    {STATUS_LABEL[status] ?? status}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-neutral-800)' }}>{count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Recent quotes */}
        <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-neutral-200)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Orçamentos Recentes</h2>
            <Link to="/quotes" style={{ fontSize: '0.8rem', color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>Ver todos →</Link>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {stats.recent.map((q) => {
                const c = STATUS_COLOR[q.status] ?? { bg: 'var(--color-neutral-100)', text: 'var(--color-neutral-600)' }
                return (
                  <tr key={q.id} className="tr-hover" style={{ borderTop: '1px solid var(--color-neutral-100)' }}>
                    <td style={{ padding: '10px 20px' }}>
                      <Link to="/quotes/$id" params={{ id: q.id }} style={{ color: 'var(--color-neutral-900)', textDecoration: 'none', fontWeight: 500, fontSize: '0.875rem' }}>
                        {q.name ?? q.client.name}
                      </Link>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)', marginTop: 2 }}>#{q.quoteNumber}</div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ background: c.bg, color: c.text, padding: '2px 8px', borderRadius: 10, fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {STATUS_LABEL[q.status] ?? q.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 20px', textAlign: 'right', fontWeight: 600, fontSize: '0.875rem' }}>
                      {q.activeVersion ? formatCurrency(q.activeVersion.total) : '—'}
                    </td>
                    <td style={{ padding: '10px 20px', color: 'var(--color-neutral-500)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {new Date(q.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function KpiCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div style={{ background: 'var(--color-surface)', borderRadius: 10, border: '1px solid var(--color-neutral-300)', padding: '20px 22px' }}>
      <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>{label}</p>
      <p style={{ fontSize: '1.6rem', fontWeight: 800, color, lineHeight: 1, marginBottom: 4 }}>{value}</p>
      <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>{sub}</p>
    </div>
  )
}
