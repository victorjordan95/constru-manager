import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { AuthUser } from '@/lib/jwt'
import { queryClient } from '@/lib/queryClient'

interface AuthState {
  accessToken: string | null
  user: AuthUser | null
  setAuth: (accessToken: string, user: AuthUser) => void
  clearAuth: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      setAuth: (accessToken, user) => {
        const previous = get().user
        if (previous?.userId !== user.userId || previous?.organizationId !== user.organizationId || previous?.role !== user.role) {
          queryClient.clear()
        }
        set({ accessToken, user })
      },
      clearAuth: () => {
        queryClient.clear()
        set({ accessToken: null, user: null })
      },
    }),
    {
      name: 'constru-auth',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
