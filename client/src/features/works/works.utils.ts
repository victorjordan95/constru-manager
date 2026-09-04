export type WorkStatus = 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'
export type WorkStageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'

const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  PLANNING: 'Planejamento',
  IN_PROGRESS: 'Em andamento',
  PAUSED: 'Pausada',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
}

const STAGE_STATUS_LABELS: Record<WorkStageStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
}

export function formatWorkStatus(status: WorkStatus): string {
  return WORK_STATUS_LABELS[status]
}

export function formatWorkStageStatus(status: WorkStageStatus): string {
  return STAGE_STATUS_LABELS[status]
}

export function filterWorks<T extends { name: string; clientName: string; status: WorkStatus; overdue: boolean }>(
  works: T[],
  filters: { search?: string; status?: WorkStatus; onlyOverdue?: boolean },
): T[] {
  const search = filters.search?.trim().toLocaleLowerCase('pt-BR') ?? ''
  return works.filter((work) => {
    const matchesSearch = !search || `${work.name} ${work.clientName}`.toLocaleLowerCase('pt-BR').includes(search)
    const matchesStatus = !filters.status || work.status === filters.status
    const matchesOverdue = !filters.onlyOverdue || work.overdue
    return matchesSearch && matchesStatus && matchesOverdue
  })
}

export function formatWorkDate(value: string | null): string {
  if (!value) return 'Sem data'
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
}
