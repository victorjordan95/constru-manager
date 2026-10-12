import { describe, expect, it } from 'vitest'
import type { WorkListItem } from './types'
import { receivedShare, sortWorks, triageWork } from './works-triage'

const today = Date.parse('2026-10-14T00:00:00Z') // a Wednesday

function work(patch: Partial<WorkListItem>): WorkListItem {
  return {
    id: 'w', code: 'OBR-000001', propertyType: null, areaM2: null, description: null, name: 'Obra', address: null,
    status: 'IN_PROGRESS', plannedStartAt: null, plannedEndAt: null, responsibleUser: null, clientId: null, clientName: 'Cliente',
    quoteNumber: null, saleId: null, total: null, paidAmount: 0, progress: 40, stageCounts: { done: 2, doing: 1, planned: 2 }, overdue: false, nextStage: null, ...patch,
  }
}

const stage = (name: string, dueDate: string | null, overdue = false) => ({ id: 's', name, order: 1, status: 'PENDING' as const, dueDate, overdue })

describe('triageWork', () => {
  it('says which stage is late and by how much', () => {
    const t = triageWork(work({ overdue: true, nextStage: stage('Alvenaria', '2026-10-09T00:00:00.000Z', true) }), today)
    expect(t).toMatchObject({ tone: 'late', group: 'attention', reason: 'Alvenaria venceu há 5 dias' })
  })

  it('uses singular for one day', () => {
    expect(triageWork(work({ overdue: true, nextStage: stage('Cobertura', '2026-10-13T00:00:00.000Z', true) }), today).reason).toBe('Cobertura venceu há 1 dia')
  })

  it('falls back to the final deadline when no stage is late', () => {
    const t = triageWork(work({ overdue: true, plannedEndAt: '2026-10-04T00:00:00.000Z' }), today)
    expect(t.reason).toBe('Prazo final passou há 10 dias')
  })

  it('flags a stage due within a week', () => {
    expect(triageWork(work({ nextStage: stage('Fundação', '2026-10-14T00:00:00.000Z') }), today).reason).toBe('Fundação vence hoje')
    expect(triageWork(work({ nextStage: stage('Fundação', '2026-10-15T00:00:00.000Z') }), today).reason).toBe('Fundação vence amanhã')
    const friday = triageWork(work({ nextStage: stage('Cobertura', '2026-10-16T00:00:00.000Z') }), today)
    expect(friday).toMatchObject({ tone: 'soon', reason: 'Cobertura vence sexta, 16/10' })
  })

  it('turns an obra with every stage done into an action', () => {
    expect(triageWork(work({ status: 'PLANNING', progress: 100 }), today)).toMatchObject({ tone: 'ready', reason: 'Todas as etapas feitas', detail: 'Pronta para encerrar' })
  })

  it('keeps planning, empty and closed obras out of attention', () => {
    expect(triageWork(work({ status: 'PLANNING', progress: 0 }), today)).toMatchObject({ group: 'planning', reason: 'Sem etapas cadastradas' })
    expect(triageWork(work({ nextStage: stage('Reboco', '2026-11-30T00:00:00.000Z') }), today)).toMatchObject({ group: 'active', reason: 'Reboco até 30/11' })
    expect(triageWork(work({ status: 'COMPLETED', progress: 100 }), today).group).toBe('closed')
  })
})

describe('sortWorks', () => {
  it('puts the latest late obra first, then due soon, then ready', () => {
    const rows = [
      work({ id: 'a', name: 'Pronta', progress: 100 }),
      work({ id: 'b', name: 'Atrasada 2d', overdue: true, nextStage: stage('X', '2026-10-12T00:00:00.000Z', true) }),
      work({ id: 'c', name: 'Vence amanhã', nextStage: stage('Y', '2026-10-15T00:00:00.000Z') }),
      work({ id: 'd', name: 'Atrasada 9d', overdue: true, nextStage: stage('Z', '2026-10-05T00:00:00.000Z', true) }),
    ].map((w) => ({ work: w, triage: triageWork(w, today) }))
    expect(sortWorks(rows, 'action').map((r) => r.work.id)).toEqual(['d', 'b', 'c', 'a'])
  })
})

describe('receivedShare', () => {
  it('is null without a contract and capped at 100', () => {
    expect(receivedShare({ total: null, paidAmount: 0 })).toBeNull()
    expect(receivedShare({ total: 1000, paidAmount: 420 })).toBe(42)
    expect(receivedShare({ total: 1000, paidAmount: 1500 })).toBe(100)
  })
})
