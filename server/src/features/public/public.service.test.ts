import { describe, expect, it } from '@jest/globals'
import * as publicService from './public.service'

type PublicLifecycleHelpers = {
  hashPublicToken: (token: string) => string
  createPublicToken: () => string
  isQuoteExpired: (validUntil: Date | null, now?: Date) => boolean
  normalizeRejectionReason: (reason?: unknown) => { reason?: string } | { error: string }
}

const helpers = publicService as unknown as PublicLifecycleHelpers

describe('public quote lifecycle helpers', () => {
  it('exports the token and lifecycle helpers', () => {
    expect(helpers.hashPublicToken).toEqual(expect.any(Function))
    expect(helpers.createPublicToken).toEqual(expect.any(Function))
    expect(helpers.isQuoteExpired).toEqual(expect.any(Function))
    expect(helpers.normalizeRejectionReason).toEqual(expect.any(Function))
  })

  it('hashes tokens deterministically without returning the raw token', () => {
    const hash = helpers.hashPublicToken('token-a')
    expect(hash).toBe(helpers.hashPublicToken('token-a'))
    expect(hash).not.toBe('token-a')
    expect(hash).toHaveLength(64)
  })

  it('creates a high entropy URL-safe token', () => {
    const token = helpers.createPublicToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/)
  })

  it('keeps a quote valid through its last calendar day in Brasília', () => {
    expect(
      helpers.isQuoteExpired(
        new Date('2026-01-01T00:00:00.000Z'),
        new Date('2026-01-02T12:00:00.000Z'),
      ),
    ).toBe(true)
    // 22:00 on Jan 1 in Brasília is already Jan 2 in UTC.
    expect(
      helpers.isQuoteExpired(
        new Date('2026-01-01T00:00:00.000Z'),
        new Date('2026-01-02T01:00:00.000Z'),
      ),
    ).toBe(false)
    expect(
      helpers.isQuoteExpired(
        new Date('2026-01-02T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
      ),
    ).toBe(false)
  })

  it('trims a rejection reason and normalizes blank text', () => {
    expect(helpers.normalizeRejectionReason('  Revisar escopo  ')).toEqual({ reason: 'Revisar escopo' })
    expect(helpers.normalizeRejectionReason('   ')).toEqual({ reason: undefined })
  })

  it('rejects a non-string or oversized rejection reason', () => {
    expect(helpers.normalizeRejectionReason(42)).toEqual({ error: 'INVALID_REJECTION_REASON' })
    expect(helpers.normalizeRejectionReason('x'.repeat(1001))).toEqual({ error: 'INVALID_REJECTION_REASON' })
  })
})
