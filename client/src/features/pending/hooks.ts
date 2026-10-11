import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { getPending } from './api'
import type { PendingQuery } from './types'
export const pendingQueryKey = (org: string | null | undefined, role: string | undefined, query: PendingQuery) => ['pending', org, role, query]
export function usePending(query: PendingQuery) {
  const user = useAuthStore(state => state.user)
  return useQuery({ queryKey: pendingQueryKey(user?.organizationId, user?.role, query), queryFn: () => getPending(query), enabled: Boolean(user?.organizationId) && user?.role !== 'SUPER_ADMIN', staleTime: 15000, refetchInterval: 60000, refetchIntervalInBackground: false, refetchOnWindowFocus: true })
}
