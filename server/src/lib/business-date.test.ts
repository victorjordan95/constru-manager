import { businessDay, businessDayStart } from './business-date'

describe('businessDay', () => {
  it('returns the Brasília calendar day as UTC midnight', () => {
    expect(businessDay(new Date('2026-10-31T12:00:00Z')).toISOString()).toBe('2026-10-31T00:00:00.000Z')
  })

  it('keeps late-evening payments on the same day and month', () => {
    // 22:30 on Oct 31 in Brasília is Nov 1 in UTC.
    expect(businessDay(new Date('2026-11-01T01:30:00Z')).toISOString()).toBe('2026-10-31T00:00:00.000Z')
  })

  it('rolls over at midnight in Brasília', () => {
    expect(businessDay(new Date('2026-11-01T03:00:00Z')).toISOString()).toBe('2026-11-01T00:00:00.000Z')
  })
})

describe('businessDayStart', () => {
  it.each([
    ['2026-12-01', '2026-12-01T03:00:00.000Z'],
    ['2027-01-01', '2027-01-01T03:00:00.000Z'],
    ['2026-10-31', '2026-10-31T03:00:00.000Z'],
    // Horário de verão antigo (até 2019): o dia começava às 02:00 UTC.
    ['2018-01-15', '2018-01-15T02:00:00.000Z'],
  ])('%s começa em %s', (day, instant) => {
    expect(businessDayStart(new Date(`${day}T00:00:00.000Z`)).toISOString()).toBe(instant)
  })

  it('é o inverso de businessDay na fronteira do dia', () => {
    const start = businessDayStart(new Date('2027-01-01T00:00:00.000Z'))
    expect(businessDay(start).toISOString()).toBe('2027-01-01T00:00:00.000Z')
    expect(businessDay(new Date(start.getTime() - 1)).toISOString()).toBe('2026-12-31T00:00:00.000Z')
  })
})
