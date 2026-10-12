import { plural } from '@/lib/format'
import type { WorkListItem } from './types'

/** Why an obra sits where it does in the list, in the builder's words. */
export type TriageTone = 'late' | 'soon' | 'ready' | 'active' | 'paused' | 'planning' | 'closed'
export type TriageGroup = 'attention' | 'active' | 'planning' | 'closed'

export type Triage = {
  tone: TriageTone
  group: TriageGroup
  reason: string
  detail?: string
  /** Lower sorts first inside the same tone: days late (negated) or days until due. */
  rank: number
}

const GROUP_OF: Record<TriageTone, TriageGroup> = {
  late: 'attention',
  soon: 'attention',
  ready: 'attention',
  active: 'active',
  paused: 'active',
  planning: 'planning',
  closed: 'closed',
}

const TONE_ORDER: TriageTone[] = ['late', 'soon', 'ready', 'active', 'paused', 'planning', 'closed']

const DAY = 86_400_000

/** Today as a UTC day in Brasília, the server's business timezone (stage due dates are UTC days). */
export function businessToday(now = new Date()): number {
  const iso = now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  return Date.parse(`${iso}T00:00:00Z`)
}

function utcDay(iso: string): number {
  return Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
}

function when(dueIso: string, today: number): string {
  const days = Math.round((utcDay(dueIso) - today) / DAY)
  if (days === 0) return 'vence hoje'
  if (days === 1) return 'vence amanhã'
  const date = new Date(utcDay(dueIso))
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }).replace('-feira', '')
  const short = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  return `vence ${weekday}, ${short}`
}

function until(dueIso: string): string {
  return `até ${new Date(utcDay(dueIso)).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}`
}

export function triageWork(work: WorkListItem, today: number): Triage {
  const make = (tone: TriageTone, reason: string, detail?: string, rank = 0): Triage => ({ tone, group: GROUP_OF[tone], reason, detail, rank })
  const next = work.nextStage
  const daysLate = (iso: string) => Math.max(1, Math.round((today - utcDay(iso)) / DAY))

  if (work.status === 'COMPLETED') return make('closed', 'Obra concluída')
  if (work.status === 'CANCELLED') return make('closed', 'Obra cancelada')

  if (next?.overdue && next.dueDate) {
    const late = daysLate(next.dueDate)
    return make('late', `${next.name} venceu há ${plural(late, 'dia', 'dias')}`, undefined, -late)
  }
  if (work.overdue && work.plannedEndAt) {
    const late = daysLate(work.plannedEndAt)
    return make('late', `Prazo final passou há ${plural(late, 'dia', 'dias')}`, next ? `Próxima etapa: ${next.name}` : undefined, -late)
  }
  if (work.overdue) return make('late', 'Etapa atrasada', next?.name)

  if (work.progress === 100) return make('ready', 'Todas as etapas feitas', 'Pronta para encerrar')

  if (next?.dueDate && work.status !== 'PAUSED') {
    const days = Math.round((utcDay(next.dueDate) - today) / DAY)
    if (days >= 0 && days <= 7) return make('soon', `${next.name} ${when(next.dueDate, today)}`, undefined, days)
  }

  if (work.status === 'PAUSED') return make('paused', 'Obra pausada', next ? `Próxima etapa: ${next.name}` : undefined)

  const tone: TriageTone = work.status === 'IN_PROGRESS' ? 'active' : 'planning'
  if (!next) return make(tone, 'Sem etapas cadastradas', 'Aplique um modelo de obra')
  if (!next.dueDate) return make(tone, next.name, 'Etapa sem prazo')
  const days = Math.round((utcDay(next.dueDate) - today) / DAY)
  return make(tone, `${next.name} ${until(next.dueDate)}`, undefined, days)
}

export type SortKey = 'action' | 'deadline' | 'contract' | 'name'

export function sortWorks(rows: Array<{ work: WorkListItem; triage: Triage }>, key: SortKey) {
  const byName = (a: { work: WorkListItem }, b: { work: WorkListItem }) => a.work.name.localeCompare(b.work.name, 'pt-BR')
  const end = (w: WorkListItem) => (w.plannedEndAt ? utcDay(w.plannedEndAt) : Number.POSITIVE_INFINITY)
  return [...rows].sort((a, b) => {
    if (key === 'name') return byName(a, b)
    if (key === 'deadline') return end(a.work) - end(b.work) || byName(a, b)
    if (key === 'contract') return (b.work.total ?? -1) - (a.work.total ?? -1) || byName(a, b)
    return TONE_ORDER.indexOf(a.triage.tone) - TONE_ORDER.indexOf(b.triage.tone) || a.triage.rank - b.triage.rank || byName(a, b)
  })
}

/** Share of the contract already received, or null when there is no contract value. */
export function receivedShare(work: Pick<WorkListItem, 'total' | 'paidAmount'>): number | null {
  if (!work.total) return null
  return Math.min(100, Math.round((work.paidAmount / work.total) * 100))
}
