export type WorkStatus = 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'
export type WorkStageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type WorkFileCategory = 'CONTRACT' | 'PROJECT' | 'RECEIPT' | 'PHOTO' | 'INVOICE' | 'OTHER'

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

const WORK_FILE_CATEGORY_LABELS: Record<WorkFileCategory, string> = {
  CONTRACT: 'Contrato',
  PROJECT: 'Projeto',
  RECEIPT: 'Comprovante',
  PHOTO: 'Foto',
  INVOICE: 'Nota',
  OTHER: 'Outro',
}

export function formatWorkStatus(status: WorkStatus): string {
  return WORK_STATUS_LABELS[status]
}

export function formatWorkStageStatus(status: WorkStageStatus): string {
  return STAGE_STATUS_LABELS[status]
}

export function formatWorkFileCategory(category: WorkFileCategory): string {
  return WORK_FILE_CATEGORY_LABELS[category]
}

export function formatWorkFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes
  let unitIndex = -1
  do {
    value /= 1024
    unitIndex += 1
  } while (value >= 1024 && unitIndex < units.length - 1)
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)} ${units[unitIndex]}`
}

export function filterWorks<T extends { name: string; code?: string; address?: string | null; clientName: string; status: WorkStatus; overdue: boolean }>(
  works: T[],
  filters: { search?: string; status?: WorkStatus; onlyOverdue?: boolean },
): T[] {
  const search = filters.search?.trim().toLocaleLowerCase('pt-BR') ?? ''
  return works.filter((work) => {
    // Builders name a job by its street as often as by its client ("a obra da Rua X").
    const matchesSearch = !search || `${work.name} ${work.clientName} ${work.code ?? ''} ${work.address ?? ''}`.toLocaleLowerCase('pt-BR').includes(search)
    const matchesStatus = !filters.status || work.status === filters.status
    const matchesOverdue = !filters.onlyOverdue || work.overdue
    return matchesSearch && matchesStatus && matchesOverdue
  })
}

export function formatWorkDate(value: string | null): string {
  if (!value) return 'Sem data'
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
}

export const propertyTypes = [
  ['RESIDENTIAL', 'Residencial'], ['COMMERCIAL', 'Comercial'], ['INDUSTRIAL', 'Industrial'], ['MIXED', 'Misto'], ['OTHER', 'Outro'],
] as const
export function formatPropertyType(value: string | null | undefined) {
  return propertyTypes.find(([key]) => key === value)?.[1] ?? 'Não informado'
}
