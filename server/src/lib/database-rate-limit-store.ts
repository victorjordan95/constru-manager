import crypto from 'crypto'
import type { Store, IncrementResponse } from 'express-rate-limit'
import { prisma } from './prisma'

type RateLimitStoreOptions = {
  bucket: string
  windowMs: number
}

type StoredBucket = {
  totalHits: number
  expiresAt: Date
}

/**
 * A small PostgreSQL-backed store for express-rate-limit.
 *
 * The counter is shared by all API instances and incremented atomically. The
 * bucket name keeps independent limiters isolated even when they see the same
 * client IP.
 */
export function createDatabaseRateLimitStore({ bucket, windowMs }: RateLimitStoreOptions): Store {
  const store: Store = {
    localKeys: false,

    async increment(key: string): Promise<IncrementResponse> {
      const now = new Date()
      const resetTime = new Date(now.getTime() + windowMs)
      // Keep the shared counter table bounded. The upsert below resets the
      // current key, while this purge removes abandoned keys from prior
      // windows across all application instances.
      await prisma.$executeRaw`
        DELETE FROM "RateLimitBucket"
        WHERE "bucket" = ${bucket} AND "expiresAt" <= ${now}
      `
      const rows = await prisma.$queryRaw<StoredBucket[]>`
        INSERT INTO "RateLimitBucket"
          ("id", "key", "bucket", "totalHits", "windowStart", "expiresAt", "createdAt", "updatedAt")
        VALUES
          (${crypto.randomUUID()}, ${key}, ${bucket}, 1, ${now}, ${resetTime}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ("key", "bucket") DO UPDATE SET
          "totalHits" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1
            ELSE "RateLimitBucket"."totalHits" + 1
          END,
          "windowStart" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now}
            ELSE "RateLimitBucket"."windowStart"
          END,
          "expiresAt" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${resetTime}
            ELSE "RateLimitBucket"."expiresAt"
          END,
          "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "totalHits", "expiresAt"
      `
      const result = rows[0]
      if (!result) throw new Error('Rate limit counter was not returned')
      return { totalHits: result.totalHits, resetTime: result.expiresAt }
    },

    async get(key: string) {
      const result = await prisma.rateLimitBucket.findUnique({
        where: { key_bucket: { key, bucket } },
        select: { totalHits: true, expiresAt: true },
      })
      if (!result || result.expiresAt <= new Date()) return undefined
      return { totalHits: result.totalHits, resetTime: result.expiresAt }
    },

    async decrement(key: string) {
      await prisma.$executeRaw`
        UPDATE "RateLimitBucket"
        SET "totalHits" = GREATEST("totalHits" - 1, 0), "updatedAt" = CURRENT_TIMESTAMP
        WHERE "key" = ${key} AND "bucket" = ${bucket}
      `
    },

    async resetKey(key: string) {
      await prisma.rateLimitBucket.deleteMany({ where: { key, bucket } })
    },

    async resetAll() {
      await prisma.rateLimitBucket.deleteMany({ where: { bucket } })
    },

    async shutdown() {
      // Prisma's shared client owns the connection lifecycle.
    },
  }

  return store
}
