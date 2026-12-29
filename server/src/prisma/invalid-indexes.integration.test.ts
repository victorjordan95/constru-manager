import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { prisma } from '../lib/prisma'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { findInvalidIndexes } = require('../../scripts/check-invalid-indexes.cjs')

const SCRIPT = join(__dirname, '..', '..', 'scripts', 'check-invalid-indexes.cjs')
const TABLE = 'zz_invalid_index_probe'
const INDEX = 'zz_invalid_index_probe_v_key'

const runCheck = () => spawnSync(process.execPath, [SCRIPT], { env: process.env, encoding: 'utf8' })

async function dropProbe() {
  await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "${TABLE}"`)
}

describe('npm run db:check-indexes', () => {
  beforeAll(dropProbe)
  afterAll(async () => {
    await dropProbe()
    await prisma.$disconnect()
  })

  it('com todas as migrações aplicadas, nenhum índice inválido: sai com 0', async () => {
    expect(await findInvalidIndexes(prisma)).toEqual([])
    const out = runCheck()
    expect(out.status).toBe(0)
    expect(out.stdout).toContain('nenhum índice inválido')
  })

  it('CREATE INDEX CONCURRENTLY interrompido deixa índice INVALID: o script acusa e sai com 1', async () => {
    // Índice único sobre valores repetidos: o build concorrente falha no meio e
    // o Postgres deixa o índice registrado como INVALID (mesmo efeito de um timeout).
    await prisma.$executeRawUnsafe(`CREATE TABLE "${TABLE}" (v int)`)
    await prisma.$executeRawUnsafe(`INSERT INTO "${TABLE}" VALUES (1), (1)`)
    await expect(prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX CONCURRENTLY "${INDEX}" ON "${TABLE}" (v)`)).rejects.toThrow()

    expect(await findInvalidIndexes(prisma)).toEqual([{ index: INDEX, table: TABLE }])
    const out = runCheck()
    expect(out.status).toBe(1)
    expect(out.stderr).toContain(`"${INDEX}" (tabela "${TABLE}")`)
    expect(out.stderr + out.stdout).not.toMatch(/postgres(ql)?:\/\//)

    // Runbook: DROP INDEX CONCURRENTLY do inválido e conferir de novo.
    await prisma.$executeRawUnsafe(`DROP INDEX CONCURRENTLY "${INDEX}"`)
    expect(runCheck().status).toBe(0)
  })

  it('banco inacessível: sai com 2 sem imprimir a URL nem a senha', () => {
    const out = spawnSync(process.execPath, [SCRIPT], {
      env: { ...process.env, DATABASE_URL: 'postgresql://usuario:SenhaFicticia123@127.0.0.1:1/nada?connect_timeout=2' },
      encoding: 'utf8',
    })
    expect(out.status).toBe(2)
    expect(out.stdout + out.stderr).not.toContain('SenhaFicticia123')
    expect(out.stdout + out.stderr).not.toContain('postgresql://')
  })
})
