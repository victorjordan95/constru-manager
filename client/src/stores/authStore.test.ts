import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.hoisted(() => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  })
})
import { queryClient } from '@/lib/queryClient'
import { useAuthStore } from './authStore'

const user = { userId: 'a', organizationId: 'org-a', role: 'ADMIN' as const, subscriptionStatus: 'active' }

beforeEach(() => {
  queryClient.clear()
  useAuthStore.getState().clearAuth()
})

describe('session query isolation', () => {
  it('removes cached business data on logout', () => {
    useAuthStore.getState().setAuth('token-a', user)
    queryClient.setQueryData(['clients'], [{ name: 'Private client A' }])
    useAuthStore.getState().clearAuth()
    expect(queryClient.getQueryData(['clients'])).toBeUndefined()
  })

  it('removes cached data when switching accounts without logout', () => {
    useAuthStore.getState().setAuth('token-a', user)
    queryClient.setQueryData(['clients'], [{ name: 'Private client A' }])
    useAuthStore.getState().setAuth('token-b', { ...user, userId: 'b', organizationId: 'org-b' })
    expect(queryClient.getQueryData(['clients'])).toBeUndefined()
  })

  it('preserves data on a normal token refresh', () => {
    useAuthStore.getState().setAuth('token-a', user)
    queryClient.setQueryData(['clients'], [{ name: 'Private client A' }])
    useAuthStore.getState().setAuth('refreshed-token', user)
    expect(queryClient.getQueryData(['clients'])).toEqual([{ name: 'Private client A' }])
  })
})
