import { businessDay } from './business-date'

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
