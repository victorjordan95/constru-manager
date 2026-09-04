import type { WorkStageStatus, WorkStatus } from './types'
import { formatWorkStageStatus, formatWorkStatus } from './works.utils'

const statusTone: Record<WorkStatus | WorkStageStatus, { background: string; color: string; symbol: string }> = {
  PLANNING: { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)', symbol: '○' },
  IN_PROGRESS: { background: 'var(--color-primary-bg)', color: 'var(--color-primary)', symbol: '●' },
  PAUSED: { background: 'var(--color-warning-bg)', color: 'var(--color-warning)', symbol: 'Ⅱ' },
  COMPLETED: { background: 'var(--color-success-bg, #dcfce7)', color: 'var(--color-success)', symbol: '✓' },
  CANCELLED: { background: 'var(--color-danger-bg, #fef2f2)', color: 'var(--color-danger)', symbol: '×' },
  PENDING: { background: 'var(--color-neutral-200)', color: 'var(--color-neutral-700)', symbol: '○' },
}

export function WorkStatusBadge({ status, stage = false }: { status: WorkStatus | WorkStageStatus; stage?: boolean }) {
  const tone = statusTone[status]
  const label = stage ? formatWorkStageStatus(status as WorkStageStatus) : formatWorkStatus(status as WorkStatus)
  return (
    <span
      className="works-status-badge"
      style={{ background: tone.background, color: tone.color }}
      aria-label={`Status: ${label}`}
    >
      <span aria-hidden="true">{tone.symbol}</span> {label}
    </span>
  )
}
