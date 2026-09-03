import { Prisma } from '@prisma/client'

/**
 * Serializes lifecycle mutations for one quote without widening tenant reads.
 * Callers must still apply their organization/isActive predicate when reading
 * the quote after the lock is acquired.
 */
export async function lockQuoteForUpdate(
  tx: Prisma.TransactionClient,
  quoteId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "Quote"
    WHERE "id" = ${quoteId}
    FOR UPDATE
  `
  return rows.length === 1
}
