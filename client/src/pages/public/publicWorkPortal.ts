import type { WorkFileCategory } from '@/features/works/works.utils'
import { publicApi } from '@/lib/publicApi'
import { brDate as brDateStrict } from '@/lib/pix'

export type PublicWorkPortal = {
  organization: { name: string; logoUrl: string | null; phone: string | null; email: string | null }
  work: { name: string; address: string | null; status: 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED'; plannedStartAt: string | null; plannedEndAt: string | null }
  progress: { completedStages: number; totalStages: number; percent: number }
  stages: Array<{ name: string; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; dueDate: string | null; completedAt: string | null }>
  diary: Array<{ id: string; happenedAt: string; body: string; photos: Array<{ url: string; name: string }> }>
  documents: Array<{ url: string; name: string; category: WorkFileCategory; createdAt: string }>
  changeOrders: Array<{ title: string; amount: number; additionalDays: number; status: 'SHARED' | 'ACCEPTED' | 'REJECTED'; decidedAt: string | null }>
  payments: null | Array<{ kind: 'SALE' | 'INSTALLMENT'; label: string; dueDate: string | null; amount: number; remainingAmount: number; status: 'PENDING' | 'PAID' | 'OVERDUE'; pix: { payload: string } | null }>
}

export async function getPublicWorkPortal(token: string): Promise<PublicWorkPortal> {
  return (await publicApi.get<PublicWorkPortal>(`/public/work-portal/${encodeURIComponent(token)}`)).data
}

export const absoluteFileUrl = (path: string, base: string) => `${base.replace(/\/+$/, '')}${path}`
// lib/pix brDate only takes non-null ISO; the portal has many nullable dates.
export const brDate = (iso: string | null) => (iso ? brDateStrict(iso) : '—')

export const stageStatusLabel = (s: PublicWorkPortal['stages'][number]['status']) => ({ PENDING: 'A fazer', IN_PROGRESS: 'Em andamento', COMPLETED: 'Concluída' })[s]
export const workStatusLabel = (s: PublicWorkPortal['work']['status']) => ({ PLANNING: 'Em planejamento', IN_PROGRESS: 'Em andamento', PAUSED: 'Pausada', COMPLETED: 'Concluída' })[s]
export const paymentStatusLabel = (s: 'PENDING' | 'PAID' | 'OVERDUE') => ({ PENDING: 'Em aberto', PAID: 'Paga', OVERDUE: 'Vencida' })[s]
export const changeOrderStatusLabel = (s: 'SHARED' | 'ACCEPTED' | 'REJECTED') => ({ SHARED: 'Aguardando sua decisão', ACCEPTED: 'Aceito', REJECTED: 'Recusado' })[s]
