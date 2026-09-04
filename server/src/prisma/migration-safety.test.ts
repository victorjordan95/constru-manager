import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '../lib/prisma'

const migrationPath = join(__dirname, 'migrations', '20260903031518_add_auth_sessions', 'migration.sql')
const enumStep = readFileSync(migrationPath, 'utf8').split('-- CreateTable')[0].trim()

describe('migration retry safety', () => {
  it('accepts an existing EXPIRED enum label when the sessions migration is retried', async () => {
    await expect(prisma.$executeRawUnsafe(enumStep)).resolves.toBeDefined()
  })
})
