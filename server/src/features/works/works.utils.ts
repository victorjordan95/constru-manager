import { businessDay } from '../../lib/business-date'

export type WorkStageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type WorkStatus = 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'

type StageLike = { status: WorkStageStatus }

function utcDay(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
}

function isOpenStage(status: WorkStageStatus): boolean {
  return status !== 'COMPLETED' && status !== 'CANCELLED'
}

export function calculateProgress(stages: StageLike[]): number {
  const activeStages = stages.filter((stage) => stage.status !== 'CANCELLED')
  if (activeStages.length === 0) return 0
  const completed = activeStages.filter((stage) => stage.status === 'COMPLETED').length
  return Math.round((completed / activeStages.length) * 100)
}

export function isStageOverdue(
  stage: { dueDate: Date | null; status: WorkStageStatus },
  now: Date,
): boolean {
  return Boolean(stage.dueDate) && isOpenStage(stage.status) && utcDay(stage.dueDate!) < businessDay(now).getTime()
}

export function isWorkOverdue(
  input: {
    plannedEndAt: Date | null
    status: WorkStatus
    stages: Array<{ dueDate: Date | null; status: WorkStageStatus }>
  },
  now: Date,
): boolean {
  if (input.status === 'COMPLETED' || input.status === 'CANCELLED') return false
  if (input.plannedEndAt && utcDay(input.plannedEndAt) < businessDay(now).getTime()) return true
  return input.stages.some((stage) => isStageOverdue(stage, now))
}

export function getNextStage<T extends { order: number; dueDate: Date | null; status: WorkStageStatus }>(
  stages: T[],
): T | null {
  return [...stages]
    .filter((stage) => isOpenStage(stage.status))
    .sort((a, b) => a.order - b.order)[0] ?? null
}
