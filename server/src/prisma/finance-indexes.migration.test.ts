import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '../lib/prisma'

// Índices de vencimento de parcelas e data de venda (recebíveis, DRE, parcelas vencidas).
const migrations = [
  { dir: '20261218120000_installment_sale_due_date_index', index: 'Installment_saleId_dueDate_idx' },
  { dir: '20261218120100_installment_due_date_index', index: 'Installment_dueDate_idx' },
  { dir: '20261218120200_sale_created_at_index', index: 'Sale_createdAt_idx' },
]

function readMigration(dir: string): string {
  return readFileSync(join(__dirname, 'migrations', dir, 'migration.sql'), 'utf8')
}

function statements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
}

async function indexState(name: string) {
  const rows = await prisma.$queryRaw<Array<{ valid: boolean }>>`
    SELECT i.indisvalid AS valid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE c.relname = ${name}`
  return rows[0] ?? null
}

afterAll(async () => {
  await prisma.$disconnect()
})

describe('finance index migrations', () => {
  it.each(migrations)('$dir has a single non-blocking, repeatable statement', ({ dir }) => {
    const parts = statements(readMigration(dir))
    // CREATE INDEX CONCURRENTLY falha dentro de transação: um comando por arquivo.
    expect(parts).toHaveLength(1)
    expect(parts[0]).toMatch(/^CREATE INDEX CONCURRENTLY IF NOT EXISTS /)
  })

  it.each(migrations)('$dir creates $index and can be applied twice', async ({ dir, index }) => {
    const sql = readMigration(dir)
    await prisma.$executeRawUnsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${index}"`)
    expect(await indexState(index)).toBeNull()

    await expect(prisma.$executeRawUnsafe(sql)).resolves.toBeDefined()
    await expect(prisma.$executeRawUnsafe(sql)).resolves.toBeDefined()

    expect(await indexState(index)).toEqual({ valid: true })
  })
})
