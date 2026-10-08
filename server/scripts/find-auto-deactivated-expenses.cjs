// Read-only: lists expenses the old DRE bug may have deactivated (isActive=false,
// endsAt set, no manual EXPENSE_DEACTIVATED audit event). Changes nothing.
// Local dev:  node scripts/find-auto-deactivated-expenses.cjs
// Production: railway run node scripts/find-auto-deactivated-expenses.cjs
require('dotenv').config()
const { PrismaClient } = require('@prisma/client')

const url = process.env.DATABASE_PUBLIC_URL || process.env.DATABASE_URL
const db = new PrismaClient({ datasourceUrl: url })

db.$transaction(async (tx) => {
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')
  return tx.$queryRawUnsafe(`
    SELECT e.id, e.name, e."endsAt", o.name AS organization
    FROM "FixedExpense" e JOIN "Organization" o ON o.id = e."organizationId"
    WHERE e."isActive" = false AND e."endsAt" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "AuditEvent" a WHERE a."entityId" = e.id AND a.action = 'EXPENSE_DEACTIVATED')
    ORDER BY o.name, e.name`)
})
  .then((rows) => {
    console.log(`${rows.length} suspect expense(s) on ${new URL(url).host}`)
    if (rows.length) console.table(rows)
  })
  .catch((error) => { console.error(error.message); process.exitCode = 1 })
  .finally(() => db.$disconnect())
