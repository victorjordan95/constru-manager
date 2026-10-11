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
import { useFocusSessionStore } from '@/features/pending/focusSessionStore'

const user = { userId: 'a', organizationId: 'org-a', role: 'ADMIN' as const, subscriptionStatus: 'active' }

beforeEach(() => {
  queryClient.clear()
  useAuthStore.getState().clearAuth()
})

describe('session query isolation', () => {
  it('clears focus state on logout and organization or role change, preserving normal refresh', () => {
    const auth = useAuthStore.getState()
    auth.setAuth('token', user)
    useFocusSessionStore.getState().start('private-context', [])
    auth.setAuth('refresh', user)
    expect(useFocusSessionStore.getState().context).toBe('private-context')
    auth.setAuth('new-role', { ...user, role: 'FINANCE' })
    expect(useFocusSessionStore.getState().context).toBeNull()
    useFocusSessionStore.getState().start('other-context', [])
    auth.setAuth('new-org', { ...user, organizationId: 'org-b' })
    expect(useFocusSessionStore.getState().context).toBeNull()
    useFocusSessionStore.getState().start('last-context', [])
    auth.clearAuth()
    expect(useFocusSessionStore.getState().context).toBeNull()
  })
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
