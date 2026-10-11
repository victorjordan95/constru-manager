import type { PendingTarget, PendingType, PendingRole } from './types'
export const pendingLabels: Record<PendingType, string> = { STAGE_OVERDUE: 'Etapas atrasadas', RECEIVABLE_OVERDUE: 'Recebíveis vencidos', WORK_OVER_BUDGET: 'Acima do orçamento', MISSING_RECEIPT: 'Comprovantes ausentes' }
export function pendingTargetUrl(target: PendingTarget): string {
  const id = encodeURIComponent
  switch (target.kind) {
    case 'WORK_STAGE': return `/works/${id(target.workId)}?stageId=${id(target.stageId)}`
    case 'WORK_COSTS': return `/works/${id(target.workId)}/costs`
    case 'WORK_RECEIPT': return `/works/${id(target.workId)}/costs?costId=${id(target.costId)}&action=receipt`
    case 'RECEIVABLE': return `/finance?receivableId=${id(target.installmentId)}`
  }
}
export function pendingActionLabel(type: PendingType, role: PendingRole) {
  if (type === 'STAGE_OVERDUE') return role === 'FINANCE' ? 'Consultar etapa' : 'Revisar etapa'
  if (type === 'MISSING_RECEIPT') return role === 'FINANCE' ? 'Consultar custo' : 'Vincular comprovante'
  return type === 'RECEIVABLE_OVERDUE' ? 'Conferir recebível' : 'Revisar custos'
}
export function pendingAmountLabel(type: PendingType) { return type === 'RECEIVABLE_OVERDUE' ? 'Saldo vencido' : 'Excesso previsto' }
