import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { getTrialSummary } from './api'

/**
 * SUPER_ADMIN has no organization, and a non-trialing org gets 402 here — both are
 * expected "nothing to show" cases for the card, not failures worth retrying.
 */
export function useTrialSummary() {
  const user = useAuthStore((s) => s.user)
  return useQuery({
    queryKey: ['billing', 'trial-summary'],
    queryFn: getTrialSummary,
    enabled: Boolean(user) && user?.role !== 'SUPER_ADMIN',
    staleTime: 60 * 1000,
    retry: false,
  })
}
