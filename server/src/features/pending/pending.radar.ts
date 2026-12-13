import type { PendingItem, PendingRadar, PendingRole, PendingType, PendingWorkSignal } from './pending.types'

export function isPendingActionable(type: PendingType, role: PendingRole) {
  return role === 'ADMIN' || (role === 'SALES' ? !['RECEIVABLE_OVERDUE', 'WHATSAPP_DOCUMENT'].includes(type) : ['RECEIVABLE_OVERDUE', 'WHATSAPP_DOCUMENT'].includes(type))
}
const context = (item: PendingItem) => item.work ? `work:${item.work.id}` : item.client ? `client:${item.client.id}` : `item:${item.id}`
export function buildPendingRadar(items: PendingItem[], role: PendingRole): PendingRadar {
  const signals = new Map<string, PendingWorkSignal>()
  const selected = new Set<string>()
  const radar: PendingRadar = { schedule: { overdueStages: 0, maxDaysOverdue: 0 }, budget: { overBudgetWorks: 0, forecastExcessCents: 0 }, evidence: { missingReceipts: 0 }, missions: [], workSignals: [], totalWorksWithPending: 0 }
  if (role !== 'SALES') radar.receivables = { overdueCount: 0, overdueBalanceCents: 0 }
  for (const item of items) {
    let signal = item.work ? signals.get(item.work.id) : undefined
    if (item.work && !signal) {
      signal = { work: item.work, urgent: 0, attention: 0, overdueStages: 0, maxDaysOverdue: 0, overdueBalanceCents: role === 'SALES' ? null : 0, forecastExcessCents: 0, missingReceipts: 0 }
      signals.set(item.work.id, signal)
    }
    if (signal) { signal[item.priority === 'URGENT' ? 'urgent' : 'attention']++; signal.maxDaysOverdue = Math.max(signal.maxDaysOverdue, item.daysOverdue ?? 0) }
    let headline: string, whyNow: string, steps: string[]
    switch (item.type) {
      case 'QUOTE_FOLLOWUP':
        headline = `Retome o orçamento de ${item.client?.name ?? 'cliente'}`; whyNow = item.description
        steps = ['Abra o orçamento e confira a mensagem pronta.', 'Envie pelo WhatsApp e registre a decisão quando o cliente responder.']; break
      case 'WHATSAPP_DOCUMENT':
      case 'WHATSAPP_REPLY':
        headline = item.title; whyNow = item.description
        steps = ['Confira a mensagem original e a obra vinculada.', item.type === 'WHATSAPP_DOCUMENT' ? 'Vincule a um custo existente ou registre sua conferência, sem baixa automática.' : 'Responda pelo WhatsApp ou registre que já conferiu a solicitação.']; break
      case 'STAGE_OVERDUE':
        radar.schedule.overdueStages++; radar.schedule.maxDaysOverdue = Math.max(radar.schedule.maxDaysOverdue, item.daysOverdue ?? 0)
        if (signal) signal.overdueStages++
        headline = `Destrave ${item.title}`; whyNow = `Prazo de ${item.dueDate}: ${item.daysOverdue} ${item.daysOverdue === 1 ? 'dia' : 'dias'} de atraso.`
        steps = ['Revise o contexto da etapa no cronograma.', 'Atualize o prazo ou conclua a etapa conforme a situação real.']; break
      case 'RECEIVABLE_OVERDUE':
        if (radar.receivables) { radar.receivables.overdueCount++; radar.receivables.overdueBalanceCents += item.amountCents ?? 0 }
        if (signal && signal.overdueBalanceCents !== null) signal.overdueBalanceCents += item.amountCents ?? 0
        headline = 'Confira o recebimento pendente'; whyNow = `Parcela vencida em ${item.dueDate}, com saldo em aberto.`
        steps = ['Confira a parcela e os pagamentos registrados.', 'Registre somente o valor efetivamente recebido.']; break
      case 'WORK_OVER_BUDGET':
        radar.budget.overBudgetWorks++; radar.budget.forecastExcessCents += item.amountCents ?? 0
        if (signal) signal.forecastExcessCents += item.amountCents ?? 0
        headline = 'Revise a previsão da obra'; whyNow = 'A previsão atual supera o orçamento registrado.'
        steps = ['Compare o orçamento e os custos por etapa.', 'Revise os registros e o orçamento conforme os valores reais.']; break
      case 'MISSING_RECEIPT':
        radar.evidence.missingReceipts++; if (signal) signal.missingReceipts++
        headline = `Documente ${item.title}`; whyNow = 'Este custo ainda não tem comprovante vinculado.'
        steps = ['Localize o comprovante deste custo.', 'Vincule um arquivo da obra ou envie um novo comprovante.']; break
    }
    const key = context(item)
    if (radar.missions.length < 3 && !selected.has(key) && isPendingActionable(item.type, role)) {
      selected.add(key)
      radar.missions.push({ item, headline, whyNow, steps, relatedCount: items.filter(other => context(other) === key && other.id !== item.id).length })
    }
  }
  radar.totalWorksWithPending = signals.size
  radar.workSignals = [...signals.values()].sort((a, b) => b.urgent - a.urgent || b.maxDaysOverdue - a.maxDaysOverdue || a.work.id.localeCompare(b.work.id)).slice(0, 6)
  return radar
}
