import { calculateProgress, getNextStage, isStageOverdue, isWorkOverdue } from './works.utils'

type StageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
type WorkStatus = 'PLANNING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'CANCELLED'

describe('works progress and overdue rules', () => {
  it('calculates completed non-cancelled stages as an integer percentage', () => {
    expect(calculateProgress([])).toBe(0)
    expect(calculateProgress([
      { status: 'COMPLETED' as StageStatus },
      { status: 'IN_PROGRESS' as StageStatus },
      { status: 'CANCELLED' as StageStatus },
    ])).toBe(50)
  })

  it('marks a stage overdue only after its due date day has ended', () => {
    const now = new Date('2026-09-04T14:30:00.000Z')
    expect(isStageOverdue({ dueDate: new Date('2026-09-03T12:00:00.000Z'), status: 'PENDING' }, now)).toBe(true)
    expect(isStageOverdue({ dueDate: new Date('2026-09-04T00:00:00.000Z'), status: 'IN_PROGRESS' }, now)).toBe(false)
    expect(isStageOverdue({ dueDate: new Date('2026-09-03T12:00:00.000Z'), status: 'COMPLETED' }, now)).toBe(false)
  })

  it('marks a work overdue from an overdue stage or its planned end date', () => {
    const now = new Date('2026-09-04T14:30:00.000Z')
    const base = { stages: [], status: 'IN_PROGRESS' as WorkStatus }
    expect(isWorkOverdue({ ...base, plannedEndAt: new Date('2026-09-03T12:00:00.000Z') }, now)).toBe(true)
    expect(isWorkOverdue({ ...base, plannedEndAt: new Date('2026-09-05T12:00:00.000Z'), stages: [{ dueDate: new Date('2026-09-03T12:00:00.000Z'), status: 'PENDING' }] }, now)).toBe(true)
    expect(isWorkOverdue({ ...base, plannedEndAt: new Date('2026-09-03T12:00:00.000Z'), status: 'COMPLETED' }, now)).toBe(false)
  })

  it('returns the first unfinished stage by order as the next stage', () => {
    expect(getNextStage([
      { order: 2, dueDate: null, status: 'PENDING' },
      { order: 1, dueDate: null, status: 'COMPLETED' },
      { order: 3, dueDate: null, status: 'CANCELLED' },
    ])).toEqual({ order: 2, dueDate: null, status: 'PENDING' })
  })
})
