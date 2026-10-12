import { describe, expect, it, vi } from 'vitest'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ user: null }), subscribe: () => () => {} },
}))

const { redactUrl } = await import('./rollbar')

describe('redactUrl', () => {
  it('masks share-link tokens in app and API paths', () => {
    expect(redactUrl('https://app.x/p/quotes/abc123')).toBe('https://app.x/p/quotes/[token]')
    expect(redactUrl('https://app.x/acompanhar/abc123')).toBe('https://app.x/acompanhar/[token]')
    expect(redactUrl('https://api.x/public/change-orders/abc/decision')).toBe('https://api.x/public/change-orders/[token]/decision')
  })

  it('drops query strings and hashes', () => {
    expect(redactUrl('https://app.x/reset-password?token=s3cret#top')).toBe('https://app.x/reset-password')
  })

  it('leaves regular app paths alone', () => {
    expect(redactUrl('https://app.x/quotes/123')).toBe('https://app.x/quotes/123')
  })
})
