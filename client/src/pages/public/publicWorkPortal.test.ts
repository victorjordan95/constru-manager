import { describe, expect, it } from 'vitest'
import { absoluteFileUrl, brDate, paymentStatusLabel, stageStatusLabel, workStatusLabel } from './publicWorkPortal'

describe('public work portal helpers', () => {
  it('joins api base and relative file path without double slashes', () => {
    expect(absoluteFileUrl('/public/work-files/t', 'https://api.x.com/')).toBe('https://api.x.com/public/work-files/t')
    expect(absoluteFileUrl('/public/work-files/t', 'https://api.x.com')).toBe('https://api.x.com/public/work-files/t')
  })
  it('labels statuses in Portuguese', () => {
    expect(stageStatusLabel('COMPLETED')).toBe('Concluída')
    expect(stageStatusLabel('IN_PROGRESS')).toBe('Em andamento')
    expect(stageStatusLabel('PENDING')).toBe('A fazer')
    expect(workStatusLabel('PAUSED')).toBe('Pausada')
    expect(paymentStatusLabel('OVERDUE')).toBe('Vencida')
    expect(paymentStatusLabel('PAID')).toBe('Paga')
    expect(paymentStatusLabel('PENDING')).toBe('Em aberto')
  })
  it('formats nullable dates', () => {
    expect(brDate(null)).toBe('—')
    expect(brDate('2026-10-02T00:00:00.000Z')).toBe('02/10/2026')
  })
})
