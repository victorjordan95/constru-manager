import { formatCurrency } from '@/lib/format'
import type { PendingRadar } from './types'
import { plural } from '@/lib/format'
export function WorkSignalsTable({ radar, onWork }: { radar: PendingRadar; onWork: (id: string) => void }) {
  return <section className="radar-signals"><div className="pending-section-heading"><h2>Onde concentrar atenção</h2><span>{radar.workSignals.length} de {plural(radar.totalWorksWithPending, 'obra', 'obras')} com pendências</span></div>
    {!radar.workSignals.length ? <p>Nenhuma obra vinculada às pendências deste recorte.</p> : <ul>{radar.workSignals.map(signal => <li key={signal.work.id}>
      <button className="radar-work-link" onClick={() => onWork(signal.work.id)}><strong>{signal.work.name}</strong><span>{signal.work.code}</span></button>
      <div className="radar-work-facts"><span>{plural(signal.urgent, 'urgente', 'urgentes')} · {signal.attention} atenção</span><span>{plural(signal.overdueStages, 'etapa atrasada', 'etapas atrasadas')}</span>{signal.overdueBalanceCents !== null && <span>Saldo vencido: {formatCurrency(signal.overdueBalanceCents)}</span>}<span>Excesso previsto: {formatCurrency(signal.forecastExcessCents)}</span><span>{plural(signal.missingReceipts, 'comprovante ausente', 'comprovantes ausentes')}</span></div>
    </li>)}</ul>}
  </section>
}
