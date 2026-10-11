import type { QueryClient } from '@tanstack/react-query'
export function invalidatePending(queryClient: QueryClient): Promise<void> { return queryClient.invalidateQueries({ queryKey: ['pending'] }) }
