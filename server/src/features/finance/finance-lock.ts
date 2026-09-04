import { Prisma } from '@prisma/client'

type FinanceTransaction = Prisma.TransactionClient

export async function lockSaleForUpdate(tx: FinanceTransaction, saleId: string, organizationId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT s."id"
    FROM "Sale" AS s
    INNER JOIN "Quote" AS q ON q."id" = s."quoteId"
    WHERE s."id" = ${saleId} AND q."organizationId" = ${organizationId}
    FOR UPDATE OF s
  `
  return rows.length === 1
}

export async function lockInstallmentForUpdate(tx: FinanceTransaction, installmentId: string, organizationId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT i."id"
    FROM "Installment" AS i
    INNER JOIN "Sale" AS s ON s."id" = i."saleId"
    INNER JOIN "Quote" AS q ON q."id" = s."quoteId"
    WHERE i."id" = ${installmentId} AND q."organizationId" = ${organizationId}
    FOR UPDATE OF i
  `
  return rows.length === 1
}
