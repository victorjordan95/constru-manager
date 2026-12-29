import request from 'supertest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { businessDay } from '../../lib/business-date'

jest.mock('../../lib/prisma', () => {
  const { PrismaClient } = jest.requireActual('@prisma/client')
  const queries: string[] = []
  const client = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] })
  client.$on('query', (event: { query: string }) => queries.push(event.query))
  return { prisma: client, queries }
})
jest.setTimeout(120000)
it('keeps full results and bounded query count at operational scale', async () => {
  const org = await prisma.organization.create({ data: { name: 'Radar performance isolated' } })
  try {
    const user = await prisma.user.create({ data: { organizationId: org.id, email: `${org.id}@radar-perf.test`, role: 'ADMIN', passwordHash: 'unused' } })
    const token = signAccessToken({ userId: user.id, organizationId: org.id, role: 'ADMIN', subscriptionStatus: null })
    const client = await prisma.client.create({ data: { organizationId: org.id, name: 'Performance' } })
    const quote = await prisma.quote.create({ data: { organizationId: org.id, clientId: client.id, quoteNumber: 1, status: 'ACCEPTED' } })
    const sale = await prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'INSTALLMENTS', total: 2000000 } })
    const dueDate = new Date(businessDay().getTime() - 2 * 86400000)
    const works = Array.from({ length: 100 }, (_, i) => ({ id: `${org.id}-w${i}`, organizationId: org.id, clientId: client.id, name: `Performance ${i}` }))
    await prisma.work.createMany({ data: works })
    await prisma.workStage.createMany({ data: works.flatMap(work => Array.from({ length: 10 }, (_, order) => ({ workId: work.id, name: `Stage ${order}`, order, dueDate }))) })
    await prisma.workBudgetLine.createMany({ data: works.map(work => ({ workId: work.id, description: 'Budget', amount: 1000, requestKey: 'budget' })) })
    await prisma.workCost.createMany({ data: works.flatMap(work => Array.from({ length: 20 }, (_, i) => ({ workId: work.id, description: `Cost ${i}`, category: 'Material', amount: 100, requestKey: `cost-${i}` }))) })
    await prisma.installment.createMany({ data: Array.from({ length: 1000 }, () => ({ saleId: sale.id, amount: 2000, paidAmount: 500, dueDate })) })
    const call = () => request(app).get('/pending').set('Authorization', `Bearer ${token}`)
    await call(); await call()
    const queries = (jest.requireMock('../../lib/prisma') as { queries: string[] }).queries
    const measurements: number[] = [], counts: number[] = []
    for (let i = 0; i < 20; i++) {
      const previous = queries.length, start = performance.now()
      const response = await call()
      measurements.push(performance.now() - start); counts.push(queries.length - previous)
      expect(response.status).toBe(200); expect(response.body.total).toBe(4100)
      expect(response.body.radar.evidence.missingReceipts).toBe(2000)
      expect(response.body.radar.schedule.overdueStages).toBe(1000)
      expect(response.body.radar.receivables.overdueCount).toBe(1000)
    }
    const p95Ms = [...measurements].sort((a, b) => a - b)[18]
    const evidence = { measuredAt: new Date().toISOString(), environment: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0].model, node: process.version, database: 'local PostgreSQL 16 test', fixture: { works: 100, stages: 1000, costs: 2000, installments: 1000 }, requests: 20, p95Ms, queryCounts: [...new Set(counts)], measurementsMs: measurements }
    const target = path.resolve(process.cwd(), '../docs/audit-evidence/radar-performance.json')
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, JSON.stringify(evidence, null, 2) + '\n')
    // The query count is deterministic and is what catches N+1 regressions.
    expect(Math.max(...counts)).toBeLessThanOrEqual(25)
    // Wall-clock time depends on the machine (1050-1183 ms seen under load on a dev box),
    // so the time limit only catches big regressions. The real p95 goes to the evidence file.
    expect(p95Ms).toBeLessThanOrEqual(3000)
  } finally {
    await prisma.work.deleteMany({ where: { organizationId: org.id } })
    await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: org.id } } } })
    await prisma.sale.deleteMany({ where: { quote: { organizationId: org.id } } })
    await prisma.quote.deleteMany({ where: { organizationId: org.id } })
    await prisma.client.deleteMany({ where: { organizationId: org.id } })
    await prisma.user.deleteMany({ where: { organizationId: org.id } })
    await prisma.organization.delete({ where: { id: org.id } })
    await prisma.$disconnect()
  }
})
