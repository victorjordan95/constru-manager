import { describe, expect, it } from 'vitest'
import { canAcceptQuote } from './quoteAccess'

describe('canAcceptQuote', () => {
  it('allows converting a quote the client already accepted, even when it is now overdue', () => {
    expect(canAcceptQuote('CLIENT_ACCEPTED', true, true)).toBe(true)
  })

  it('blocks a quote already converted into a sale', () => {
    expect(canAcceptQuote('ACCEPTED', true, true)).toBe(false)
  })

  it('blocks cancelled, expired or draft quotes', () => {
    expect(canAcceptQuote('CANCELLED', true, true)).toBe(false)
    expect(canAcceptQuote('EXPIRED', true, true)).toBe(false)
    expect(canAcceptQuote('DRAFT', true, true)).toBe(false)
  })

  it('requires an admin and an active version', () => {
    expect(canAcceptQuote('SENT', false, true)).toBe(false)
    expect(canAcceptQuote('SENT', true, false)).toBe(false)
  })

  it('allows the normal pre-acceptance statuses', () => {
    expect(canAcceptQuote('SENT', true, true)).toBe(true)
    expect(canAcceptQuote('VIEWED', true, true)).toBe(true)
    expect(canAcceptQuote('PENDING_REVIEW', true, true)).toBe(true)
    expect(canAcceptQuote('NO_RESPONSE', true, true)).toBe(true)
    expect(canAcceptQuote('REJECTED', true, true)).toBe(true)
  })
})
