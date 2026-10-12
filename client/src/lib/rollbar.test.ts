import { describe, expect, it, vi } from 'vitest'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ user: null }), subscribe: () => () => {} },
}))

const { redactUrl, reportUnreachableApi, rollbar } = await import('./rollbar')
const { AxiosError } = await import('axios')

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

describe('reportUnreachableApi', () => {
  const request = { method: 'post', url: '/public/quotes/abc/accept', headers: {} } as never

  it('reports requests that got no response, with the share token redacted', async () => {
    const spy = vi.spyOn(rollbar, 'error').mockReturnValue({ uuid: '' })
    const err = new AxiosError('Network Error', 'ERR_NETWORK', request)
    await expect(reportUnreachableApi(err)).rejects.toBe(err)
    expect(spy).toHaveBeenCalledWith('API inacessível', { code: 'ERR_NETWORK', method: 'post', url: '/public/quotes/[token]/accept' })
    spy.mockRestore()
  })

  it('ignores HTTP error responses and cancellations', async () => {
    const spy = vi.spyOn(rollbar, 'error').mockReturnValue({ uuid: '' })
    const http = new AxiosError('Bad', 'ERR_BAD_REQUEST', request, null, { status: 400 } as never)
    await expect(reportUnreachableApi(http)).rejects.toBe(http)
    await expect(reportUnreachableApi(new AxiosError('canceled', 'ERR_CANCELED', request))).rejects.toBeDefined()
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
