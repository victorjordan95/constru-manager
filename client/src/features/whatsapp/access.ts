import { queryOptions, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/axios'
import { useAuthStore } from '@/stores/authStore'

export const whatsappAccessOptions = (userId: string | undefined) => queryOptions({
  queryKey: ['whatsapp-access', userId],
  queryFn: async () => (await api.get<{ allowed: boolean }>('/integrations/whatsapp/access')).data,
  enabled: Boolean(userId),
  staleTime: 30_000,
})

export function useWhatsappAccess() {
  const userId = useAuthStore(state => state.user?.userId)
  return useQuery(whatsappAccessOptions(userId)).data?.allowed === true
}
