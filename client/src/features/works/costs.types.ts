import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/axios'
import type { BudgetRow } from './work-csv'
import type { ClosingBlocker } from './work-financial'

export type CostPayment = { id: string; amount: number; paidAt: string; createdAt: string }

export type Cost = BudgetRow & {
  id: string
  category: string
  status: 'COMMITTED' | 'PAID' | 'CANCELLED'
  supplierName: string | null
  quantity: string | null
  unit: string | null
  unitAmount: number | null
  incurredAt: string | null
  dueDate: string | null
  receiptFileId: string | null
  paidAt: string | null
  paidAmount: number
  remainingAmount: number
  payments: CostPayment[]
}

export type BudgetRevision = { id: string; version: number; note: string | null; total: number; createdAt: string }
export type FinancialClosure = { id: string; snapshot: { closedAt?: string; baselineBudget: number; currentBudget: number }; createdAt: string; reopenedAt: string | null }

export type CostData = {
  budgetLines: (BudgetRow & { id: string })[]
  costs: Cost[]
  budgetRevisions: BudgetRevision[]
  financialClosures: FinancialClosure[]
  closingCheck: { ready: boolean; blockers: ClosingBlocker[] }
  summary: { revenue: number | null; budget: number; paid: number; committed: number; cancelled: number; recorded: number; forecast: number; margin: number | null; marginPercent: number | null }
}

export type LinkableSale = { id: string; total: number; quoteNumber: number; quoteName: string | null; clientName: string }

export const workCostsKey = (workId: string) => ['work-costs', workId]

export function useWorkCosts(workId: string) {
  return useQuery({
    queryKey: workCostsKey(workId),
    queryFn: async () => (await api.get<CostData>(`/works/${workId}/costs`)).data,
    enabled: Boolean(workId),
  })
}
