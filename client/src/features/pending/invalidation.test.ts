import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { invalidatePending } from './invalidation'
it('invalidates every scoped pending query without touching other domains', async () => {
  const qc = new QueryClient()
  const keys = [['pending', 'org-a', 'ADMIN', { page: 1 }], ['pending', 'org-b', 'SALES', { page: 5 }]]
  for (const key of keys) qc.setQueryData(key, { total: 1 })
  qc.setQueryData(['other'], 1)
  await invalidatePending(qc)
  for (const key of keys) expect(qc.getQueryState(key)?.isInvalidated).toBe(true)
  expect(qc.getQueryState(['other'])?.isInvalidated).toBe(false)
})
