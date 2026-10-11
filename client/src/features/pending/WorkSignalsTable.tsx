import { formatCurrency } from '@/lib/format'
import type { PendingRadar } from './types'
export function WorkSignalsTable({ radar, onWork }: { radar: PendingRadar; onWork: (id: string) => void }) {
  return <section className="radar-signals"><div className="pending-section-heading"><h2>Onde concentrar atenção</h2><span>{radar.workSignals.length} de {radar.totalWorksWithPending} obra(s) com pendências</span></div>
    {!radar.workSignals.length ? <p>Nenhuma obra vinculada às pendências deste recorte.</p> : <ul>{radar.workSignals.map(signal => <li key={signal.work.id}>
      <button className="radar-work-link" onClick={() => onWork(signal.work.id)}><strong>{signal.work.name}</strong><span>{signal.work.code}</span></button>
      <div className="radar-work-facts"><span>{signal.urgent} urgente(s) · {signal.attention} atenção</span><span>{signal.overdueStages} etapa(s) atrasada(s)</span>{signal.overdueBalanceCents !== null && <span>Saldo vencido: {formatCurrency(signal.overdueBalanceCents)}</span>}<span>Excesso previsto: {formatCurrency(signal.forecastExcessCents)}</span><span>{signal.missingReceipts} comprovante(s) ausente(s)</span></div>
    </li>)}</ul>}
  </section>
}
