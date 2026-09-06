import { prisma } from '../../lib/prisma'
import { updateStage } from './works.service'

afterEach(() => jest.restoreAllMocks())

describe('stage completion history', () => {
  it('keeps the original completion timestamp on a metadata edit', async () => {
    const completedAt = new Date('2026-09-02T00:00:00Z')
    jest.spyOn(prisma.work, 'findFirst').mockResolvedValue({ id: 'work' } as never)
    jest.spyOn(prisma.workStage, 'findFirst').mockResolvedValue({ id: 'stage', status: 'COMPLETED', completedAt } as never)
    jest.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma)) as never)
    jest.spyOn(prisma.auditEvent, 'create').mockResolvedValue({} as never)
    jest.spyOn(prisma.workStage, 'update').mockImplementation((async ({ data }: { data: object }) => ({ id: 'stage', ...data })) as never)
    const result = await updateStage('work', 'stage', 'org', 'user', {
      name: 'Renamed', responsibleUserId: null, dueDate: null, status: 'COMPLETED',
    })
    expect(result).toMatchObject({ stage: { name: 'Renamed', completedAt } })
  })
})
