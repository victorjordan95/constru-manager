import { formatCurrency } from '@/lib/format'
import { radarBriefing } from './radar-copy'
import type { PendingResponse, PendingRole } from './types'
export function RadarBriefing({ data, role, filtered }: { data: PendingResponse; role: PendingRole; filtered: boolean }) {
  return <section className="radar-briefing" aria-label="Briefing da operação"><p className="radar-briefing__copy">{radarBriefing(data, role, filtered)}</p>
    <dl className="radar-indicators"><div><dt>Cronograma</dt><dd>{data.radar.schedule.overdueStages} <small>etapa(s) atrasada(s)</small></dd><p>Maior atraso: {data.radar.schedule.maxDaysOverdue} dia(s)</p></div>
      {data.radar.receivables && <div><dt>Saldo vencido</dt><dd>{formatCurrency(data.radar.receivables.overdueBalanceCents)}</dd><p>{data.radar.receivables.overdueCount} parcela(s) em aberto</p></div>}
      <div><dt>Excesso previsto</dt><dd>{formatCurrency(data.radar.budget.forecastExcessCents)}</dd><p>{data.radar.budget.overBudgetWorks} obra(s) acima do orçamento</p></div>
      <div><dt>Documentação</dt><dd>{data.radar.evidence.missingReceipts} <small>comprovante(s) ausente(s)</small></dd><p>Custos que precisam de evidência</p></div></dl>
  </section>
}
