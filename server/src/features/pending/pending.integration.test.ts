import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { businessDay } from '../../lib/business-date'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(60000)
let org: string, other: string, admin: string, sales: string, finance: string, foreign: string, superAdmin: string, noOrg: string, parcel: string
const get = (path: string, token = admin) => request(app).get(path).set('Authorization', `Bearer ${token}`)
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Radar integration' } })).id
  other = (await prisma.organization.create({ data: { name: 'Foreign radar' } })).id
  const tokens: string[] = []
  for (const [role, organizationId] of [['ADMIN', org], ['SALES', org], ['FINANCE', org], ['ADMIN', other], ['SUPER_ADMIN', org], ['ADMIN', null]] as const) {
    const u = await prisma.user.create({ data: { email: `radar-${role}-${organizationId}-${Date.now()}@test.local`, passwordHash: 'unused', role, organizationId } })
    tokens.push(signAccessToken({ userId: u.id, role, organizationId, subscriptionStatus: null }))
  }
  ;[admin, sales, finance, foreign, superAdmin, noOrg] = tokens
  for (const organizationId of [org, other]) {
    const client = await prisma.client.create({ data: { organizationId, name: 'Radar client' } })
    const quote = await prisma.quote.create({ data: { organizationId, clientId: client.id, quoteNumber: 1, status: 'ACCEPTED' } })
    const sale = await prisma.sale.create({ data: { quoteId: quote.id, total: 200000, paymentType: 'INSTALLMENTS' } })
    const dueDate = new Date(businessDay().getTime() - 2 * 86400000)
    await prisma.installment.createMany({ data: Array.from({ length: organizationId === org ? 101 : 1 }, () => ({ saleId: sale.id, amount: 2000, paidAmount: 500, dueDate })) })
    if (organizationId === org) parcel = (await prisma.installment.findFirstOrThrow({ where: { saleId: sale.id } })).id
  }
})
afterAll(async () => {
  const ids = [org, other].filter(Boolean)
  await prisma.work.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: { in: ids } } } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: { in: ids } } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.user.deleteMany({ where: { OR: [{ organizationId: { in: ids } }, { email: { startsWith: 'radar-ADMIN-null-' } }] } })
  await prisma.organization.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect()
})
it('requires authentication and tenant roles', async () => {
  expect((await request(app).get('/pending')).status).toBe(401)
  expect((await get('/pending', superAdmin)).status).toBe(403)
  expect((await get('/pending', noOrg)).status).toBe(403)
})
it('includes more than 100 installments, partial balances and complete radar totals', async () => {
  const a = await get('/pending'); expect(a.status).toBe(200)
  expect(a.headers['cache-control']).toBe('private, no-store')
  expect(a.body.total).toBe(101); expect(a.body.items).toHaveLength(25)
  expect(a.body.radar.receivables.overdueBalanceCents).toBe(101 * 1500)
  const b = await get('/pending?page=5'); expect(b.body.items).toHaveLength(1)
  expect(b.body.radar).toEqual(a.body.radar)
  expect((await get('/pending?page=100')).body.items).toEqual([])
})
it('does not disclose receivables to sales through filters or projections', async () => {
  const response = await get('/pending?q=Radar', sales)
  expect(response.status).toBe(200); expect(response.body.total).toBe(0)
  expect(response.body.availableTypes).not.toContain('RECEIVABLE_OVERDUE')
  expect(response.body.summary.byType).not.toHaveProperty('RECEIVABLE_OVERDUE')
  expect(response.body.radar).not.toHaveProperty('receivables')
  expect((await get('/pending?type=RECEIVABLE_OVERDUE', sales)).status).toBe(403)
  for (const query of ['page=0', 'type=nope', 'page=1&page=2', 'organizationId=x', 'view=focus']) expect((await get('/pending?' + query)).status).toBe(400)
  expect((await get('/pending?workId=foreign')).body.total).toBe(0)
})
it('verifies the owned source independently of list filters and reports actual resolution', async () => {
  const path = `/pending/items/RECEIVABLE_OVERDUE/${parcel}`
  expect((await get(path, foreign)).status).toBe(404)
  expect((await get(path, sales)).status).toBe(403)
  expect((await get(path, finance)).body.state).toBe('OPEN')
  await prisma.installment.update({ where: { id: parcel }, data: { paidAmount: 2000 } })
  expect((await get(path)).body).toEqual({ state: 'RESOLVED', item: null })
  await prisma.installment.delete({ where: { id: parcel } })
  expect((await get(path)).status).toBe(404)
})

it('loads a dedicated installment even outside monthly filters and limits', async () => {
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Old client' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 2, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, total: 3000, paymentType: 'INSTALLMENTS' } })
  const old = await prisma.installment.create({ data: { saleId: sale.id, amount: 3000, dueDate: new Date('2020-01-01'), paidAmount: 500 } })
  const path = `/finance/receivables/installment/${old.id}`
  expect((await get(path)).body).toMatchObject({ id: old.id, kind: 'INSTALLMENT', remainingAmount: 2500, dueDate: '2020-01-01' })
  expect((await get(path, sales)).status).toBe(403)
  expect((await get(path, foreign)).status).toBe(404)
  await prisma.installment.update({ where: { id: old.id }, data: { paidAmount: 3000 } })
  expect((await get(path, finance)).body.status).toBe('PAID')
})
