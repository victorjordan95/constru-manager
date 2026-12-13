import type { PendingTarget, PendingType, PendingRole } from './types'
export const pendingLabels: Record<PendingType, string> = { STAGE_OVERDUE: 'Etapas atrasadas', RECEIVABLE_OVERDUE: 'Recebíveis vencidos', WORK_OVER_BUDGET: 'Acima do orçamento', MISSING_RECEIPT: 'Comprovantes ausentes', WHATSAPP_DOCUMENT: 'Documentos do WhatsApp', WHATSAPP_REPLY: 'Retornos no WhatsApp', QUOTE_FOLLOWUP: 'Orçamentos sem resposta' }
export function pendingTargetUrl(target: PendingTarget): string {
  const id = encodeURIComponent
  switch (target.kind) {
    case 'QUOTE': return `/quotes/${id(target.quoteId)}`
    case 'WHATSAPP_SIGNAL': return '/pending/whatsapp/' + id(target.messageId)
    case 'WORK_STAGE': return `/works/${id(target.workId)}?stageId=${id(target.stageId)}`
    case 'WORK_COSTS': return `/works/${id(target.workId)}/costs`
    case 'WORK_RECEIPT': return `/works/${id(target.workId)}/costs?costId=${id(target.costId)}&action=receipt`
    case 'RECEIVABLE': return `/finance?receivableId=${id(target.installmentId)}`
  }
}
export function pendingActionLabel(type: PendingType, role: PendingRole) {
  if (type === 'WHATSAPP_DOCUMENT') return 'Conferir documento'
  if (type === 'WHATSAPP_REPLY') return 'Conferir solicitação'
  if (type === 'QUOTE_FOLLOWUP') return 'Chamar cliente'
  if (type === 'STAGE_OVERDUE') return role === 'FINANCE' ? 'Consultar etapa' : 'Revisar etapa'
  if (type === 'MISSING_RECEIPT') return role === 'FINANCE' ? 'Consultar custo' : 'Vincular comprovante'
  return type === 'RECEIVABLE_OVERDUE' ? 'Conferir recebível' : 'Revisar custos'
}
export function pendingAmountLabel(type: PendingType) { return type === 'RECEIVABLE_OVERDUE' ? 'Saldo vencido' : type === 'QUOTE_FOLLOWUP' ? 'Valor do orçamento' : 'Excesso previsto' }
