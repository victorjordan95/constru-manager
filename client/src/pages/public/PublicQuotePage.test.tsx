import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getPublicErrorCode, getPublicQuoteErrorMessage, getPublicQuotePresentation } from './publicPresentation'

describe('public quote presentation', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3001')
  })

  it('exports a presentation helper for every lifecycle state', () => {
    expect(getPublicQuotePresentation).toEqual(expect.any(Function))
  })

  it.each([
    ['SENT', true],
    ['VIEWED', true],
    ['CLIENT_ACCEPTED', false],
    ['REJECTED', false],
    ['EXPIRED', false],
    ['CANCELLED', false],
  ] as const)('maps %s to the correct decision availability', (status, canDecide) => {
    expect(getPublicQuotePresentation(status).canDecide).toBe(canDecide)
  })

  it('maps lifecycle errors to safe Portuguese messages', () => {
    const error = { response: { status: 409, data: { code: 'QUOTE_CANCELLED' } } }
    expect(getPublicErrorCode(error)).toBe('QUOTE_CANCELLED')
    expect(getPublicQuoteErrorMessage(error, 'aceite')).toContain('cancelado')
    expect(getPublicQuoteErrorMessage({ response: { status: 429, data: { code: 'RATE_LIMITED' } } }, 'recusa')).toContain('Muitas tentativas')
  })
})
