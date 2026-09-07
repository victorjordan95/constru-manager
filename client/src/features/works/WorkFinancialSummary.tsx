import { Link } from '@tanstack/react-router'
import { formatCurrency } from '@/lib/format'
import { useWorkCosts } from './costs.types'
import type { WorkDetail } from './types'

/**
 * The money headline on the work overview. Everything operable about costs
 * lives on /works/:id/costs — this only answers "how is the job doing?".
 */
export function WorkFinancialSummary({ work }: { work: WorkDetail }) {
  const { data, isLoading, isError, refetch } = useWorkCosts(work.id)

  if (isLoading) return <section className="works-money" aria-busy="true"><p className="works-list__muted">Carregando resultado da obra…</p></section>
  if (isError || !data) {
    return (
      <section className="works-money">
        <p role="alert">Não foi possível carregar o resultado. <button className="works-action-button" onClick={() => void refetch()}>Tentar novamente</button></p>
      </section>
    )
  }

  const { summary } = data
  const negative = summary.margin !== null && summary.margin < 0

  return (
    <section className="works-money" aria-labelledby="works-money-title">
      <div className="works-money__head">
        <div>
          <h2 id="works-money-title">Resultado previsto</h2>
          <p className="works-list__muted">
            {summary.marginPercent === null
              ? 'Sem contrato vinculado. Os gastos seguem sendo acompanhados.'
              : `Margem de ${summary.marginPercent.toFixed(1).replace('.', ',')}% sobre o contrato.`}
          </p>
        </div>
        <Link to="/works/$id/costs" params={{ id: work.id }} className="works-action-button">
          Abrir custos e margem
        </Link>
      </div>

      <div className={`works-money__figure${negative ? ' works-money__figure--negative' : ''}`}>
        <span>Margem prevista</span>
        <strong>{summary.margin === null ? 'Não definida' : formatCurrency(summary.margin)}</strong>
      </div>

      <dl className="works-money__breakdown">
        <div><dt>Contrato</dt><dd>{summary.revenue === null ? 'Não vinculado' : formatCurrency(summary.revenue)}</dd></div>
        <div><dt>Custo previsto</dt><dd>{formatCurrency(summary.forecast)}</dd></div>
        <div><dt>Pago</dt><dd>{formatCurrency(summary.paid)}</dd></div>
        <div><dt>A pagar</dt><dd>{formatCurrency(summary.committed)}</dd></div>
      </dl>
    </section>
  )
}
