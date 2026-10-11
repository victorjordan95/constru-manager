import { formatCurrency, plural, pluralWord } from '@/lib/format'
import { radarBriefing } from './radar-copy'
import type { PendingResponse, PendingRole } from './types'
export function RadarBriefing({ data, role, filtered }: { data: PendingResponse; role: PendingRole; filtered: boolean }) {
  return <section className="radar-briefing" aria-label="Briefing da operação"><p className="radar-briefing__copy">{radarBriefing(data, role, filtered)}</p>
    <dl className="radar-indicators"><div><dt>Cronograma</dt><dd>{data.radar.schedule.overdueStages} <small>{pluralWord(data.radar.schedule.overdueStages, 'etapa atrasada', 'etapas atrasadas')}</small></dd><p>Maior atraso: {plural(data.radar.schedule.maxDaysOverdue, 'dia', 'dias')}</p></div>
      {data.radar.receivables && <div><dt>Saldo vencido</dt><dd>{formatCurrency(data.radar.receivables.overdueBalanceCents)}</dd><p>{plural(data.radar.receivables.overdueCount, 'parcela em aberto', 'parcelas em aberto')}</p></div>}
      <div><dt>Excesso previsto</dt><dd>{formatCurrency(data.radar.budget.forecastExcessCents)}</dd><p>{plural(data.radar.budget.overBudgetWorks, 'obra acima do orçamento', 'obras acima do orçamento')}</p></div>
      <div><dt>Documentação</dt><dd>{data.radar.evidence.missingReceipts} <small>{pluralWord(data.radar.evidence.missingReceipts, 'comprovante ausente', 'comprovantes ausentes')}</small></dd><p>Custos que precisam de evidência</p></div></dl>
  </section>
}
