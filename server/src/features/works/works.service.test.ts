import { toWorkListResponse } from './works.service'

describe('toWorkListResponse', () => {
  it('exposes client, sale value, progress, next stage and overdue state', () => {
    const response = toWorkListResponse({
      id: 'work-1',
      workNumber: 12,
      name: 'Obra Centro',
      address: 'Rua A, 10',
      status: 'IN_PROGRESS',
      plannedStartAt: new Date('2026-09-01T00:00:00.000Z'),
      plannedEndAt: new Date('2026-09-20T00:00:00.000Z'),
      responsibleUser: { id: 'user-1', email: 'obra@cantrus.dev' },
      sale: {
        id: 'sale-1',
        total: 125000,
        paidAmount: 50000,
        quote: { quoteNumber: 401, client: { id: 'client-1', name: 'Cliente Centro' } },
      },
      stages: [
        { order: 0, name: 'Preparação', status: 'COMPLETED', dueDate: new Date('2026-09-02T00:00:00.000Z') },
        { order: 1, name: 'Execução', status: 'IN_PROGRESS', dueDate: new Date('2026-09-03T00:00:00.000Z') },
        { order: 2, name: 'Entrega', status: 'CANCELLED', dueDate: null },
      ],
    }, new Date('2026-09-04T12:00:00.000Z'))

    expect(response).toMatchObject({
      id: 'work-1',
      code: 'OBR-000012',
      clientName: 'Cliente Centro',
      quoteNumber: 401,
      total: 125000,
      paidAmount: 50000,
      progress: 50,
      stageCounts: { done: 1, doing: 1, planned: 0 },
      overdue: true,
      nextStage: { name: 'Execução', order: 1 },
      responsibleUser: { id: 'user-1', email: 'obra@cantrus.dev' },
    })
    expect(response.plannedStartAt).toBe('2026-09-01T00:00:00.000Z')
  })
})
