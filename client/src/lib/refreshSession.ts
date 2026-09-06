import axios from 'axios'
import { config } from '@/config/env'
import { useAuthStore } from '@/stores/authStore'
import { decodeToken, isTokenExpired } from './jwt'

let pending: Promise<string> | null = null
/** Share rotation between the router, HTTP retries and other tabs. */
export function refreshSession(): Promise<string> {
  if (pending) return pending
  const initialToken = useAuthStore.getState().accessToken
  const run = async () => {
    const stored = localStorage.getItem('constru-auth')
    if (stored) {
      try {
        const token: unknown = JSON.parse(stored)?.state?.accessToken
        if (typeof token === 'string' && token !== initialToken && !isTokenExpired(token)) {
          const user = decodeToken(token)
          const previous = useAuthStore.getState().user
          if (previous && previous.userId !== user.userId) throw new Error('SESSION_CHANGED')
          useAuthStore.getState().setAuth(token, user)
          return token
        }
      } catch (error) { if (error instanceof Error && error.message === 'SESSION_CHANGED') throw error }
    }
    const { data } = await axios.post<{ accessToken: string }>(`${config.apiBaseUrl}/auth/refresh`, {}, { withCredentials: true })
    useAuthStore.getState().setAuth(data.accessToken, decodeToken(data.accessToken))
    return data.accessToken
  }
  const promise = typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('cantrus-session-refresh', run) : run()
  pending = promise.finally(() => { pending = null })
  return pending
}
