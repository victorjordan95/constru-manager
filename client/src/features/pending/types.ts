export type PendingType = 'STAGE_OVERDUE' | 'RECEIVABLE_OVERDUE'
  | 'WORK_OVER_BUDGET' | 'MISSING_RECEIPT' | 'WHATSAPP_DOCUMENT' | 'WHATSAPP_REPLY'
  | 'QUOTE_FOLLOWUP'
export type PendingPriority = 'URGENT' | 'ATTENTION'
export type PendingRole = 'ADMIN' | 'SALES' | 'FINANCE'
export type PendingQuery = {
  type?: PendingType; priority?: PendingPriority; q?: string; workId?: string
  page: number; pageSize: number
}
export type PendingTarget =
  | { kind: 'WHATSAPP_SIGNAL'; messageId: string }
  | { kind: 'QUOTE'; quoteId: string }
  | { kind: 'WORK_STAGE'; workId: string; stageId: string }
  | { kind: 'RECEIVABLE'; installmentId: string }
  | { kind: 'WORK_COSTS'; workId: string }
  | { kind: 'WORK_RECEIPT'; workId: string; costId: string }
export type PendingItem = {
  id: string; type: PendingType; priority: PendingPriority
  title: string; description: string
  work: { id: string; name: string; code: string } | null
  client: { id: string; name: string } | null
  dueDate: string | null; referenceDate: string | null
  daysOverdue: number | null; amountCents: number | null
  target: PendingTarget
}
export type PendingResponse = {
  generatedAt: string; businessDate: string; availableTypes: PendingType[]
  summary: { total: number; urgent: number; attention: number
    byType: Partial<Record<PendingType, number>> }
  radar: PendingRadar
  items: PendingItem[]; page: number; pageSize: number
  total: number; hasMore: boolean
}
export type PendingMission = {
  item: PendingItem; headline: string; whyNow: string
  steps: string[]; relatedCount: number
}
export type PendingWorkSignal = {
  work: NonNullable<PendingItem['work']>; urgent: number; attention: number
  overdueStages: number; maxDaysOverdue: number
  overdueBalanceCents: number | null; forecastExcessCents: number; missingReceipts: number
}
export type PendingRadar = {
  schedule: { overdueStages: number; maxDaysOverdue: number }
  receivables?: { overdueCount: number; overdueBalanceCents: number }
  budget: { overBudgetWorks: number; forecastExcessCents: number }
  evidence: { missingReceipts: number }
  missions: PendingMission[]; workSignals: PendingWorkSignal[]
  totalWorksWithPending: number
}
export type PendingItemState =
  | {state: 'OPEN'; item: PendingItem}
  | {state: 'RESOLVED'; item: null}
