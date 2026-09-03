import { describe, expect, it } from '@jest/globals'
import { prisma } from './prisma'
import { createDatabaseRateLimitStore } from './database-rate-limit-store'

describe('database rate limit store', () => {
  it('shares a counter between independent store instances', async () => {
    const key = `rate-store-test-${Date.now()}`
    const first = createDatabaseRateLimitStore({ bucket: 'rate-store-test', windowMs: 60_000 })
    const second = createDatabaseRateLimitStore({ bucket: 'rate-store-test', windowMs: 60_000 })

    await first.resetKey(key)

    expect(first.localKeys).toBe(false)
    expect((await first.increment(key)).totalHits).toBe(1)
    expect((await second.increment(key)).totalHits).toBe(2)

    await second.resetKey(key)
    expect(await second.get?.(key)).toBeUndefined()
  })
})
