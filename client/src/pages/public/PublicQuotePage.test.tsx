import { beforeEach, describe, expect, it, vi } from 'vitest'

type PublicPageHelpers = {
  getPublicQuotePresentation: (status: string) => {
    label: string
    canDecide: boolean
  }
}

describe('public quote presentation', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3001')
  })

  it('exports a presentation helper for every lifecycle state', () => {
    return import('./PublicQuotePage').then((publicPage) => {
      const helpers = publicPage as unknown as PublicPageHelpers
      expect(helpers.getPublicQuotePresentation).toEqual(expect.any(Function))
    })
  })

  it.each([
    ['SENT', true],
    ['VIEWED', true],
    ['CLIENT_ACCEPTED', false],
    ['REJECTED', false],
    ['EXPIRED', false],
    ['CANCELLED', false],
  ] as const)('maps %s to the correct decision availability', (status, canDecide) => {
    return import('./PublicQuotePage').then((publicPage) => {
      const helpers = publicPage as unknown as PublicPageHelpers
      expect(helpers.getPublicQuotePresentation(status).canDecide).toBe(canDecide)
    })
  })
})
