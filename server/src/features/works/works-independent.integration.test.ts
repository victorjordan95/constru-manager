import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)
let org: string, other: string, admin: string, finance: string, foreign: string, foreignClient: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Independent works test' } })).id
  other = (await prisma.organization.create({ data: { name: 'Other works test' } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@works.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); finance = await token(org, 'FINANCE'); foreign = await token(other, 'ADMIN')
  foreignClient = (await prisma.client.create({ data: { organizationId: other, name: 'Other client', taxId: other } })).id
})
afterAll(async () => {
  await prisma.work.deleteMany({ where: { organizationId: org } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: org } } })
  await prisma.quote.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: other } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other].filter(Boolean) } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other].filter(Boolean) } } })
  await prisma.$disconnect()
})

it('keeps the contracted client authoritative and preserves the work if the sale is removed', async () => {
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Contract client' } })
  const otherClient = await prisma.client.create({ data: { organizationId: org, name: 'Different client' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 42, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, total: 100000, paymentType: 'LUMP_SUM' } })
  const work = await prisma.work.create({ data: { name: 'Contracted', organizationId: org, clientId: client.id, saleId: sale.id } })
  const response = await request(app).put(`/works/${work.id}`).set('Authorization', `Bearer ${admin}`).send({ name: 'Contracted', address: null, responsibleUserId: null, plannedStartAt: null, plannedEndAt: null, status: 'PLANNING', clientId: otherClient.id })
  expect(response.status).toBe(409)
  expect(response.body.code).toBe('CLIENT_LINKED_TO_SALE')
  await prisma.sale.delete({ where: { id: sale.id } })
  const retained = await request(app).get(`/works/${work.id}`).set('Authorization', `Bearer ${admin}`)
  expect(retained.status).toBe(200)
  expect(retained.body).toMatchObject({ id: work.id, saleId: null, clientId: client.id, total: null })
})
const post = (body: object, token = admin) => request(app).post('/works').set('Authorization', `Bearer ${token}`).send(body)

it('creates independent works with unique visible codes under concurrent requests', async () => {
  const responses = await Promise.all([post({ name: 'Casa', propertyType: 'RESIDENTIAL', areaM2: 123.45, description: 'Dois pavimentos' }), post({ name: 'Loja' })])
  for (const response of responses) {
    expect(response.status).toBe(201)
    expect(response.body.saleId).toBeNull()
    expect(response.body.total).toBeNull()
    expect(response.body.code).toMatch(/^OBR-\d+$/)
  }
  expect(responses[0].body.code).not.toBe(responses[1].body.code)
  expect(responses[0].body).toMatchObject({ areaM2: 123.45, propertyType: 'RESIDENTIAL', description: 'Dois pavimentos' })
})
it('rejects invalid data, foreign clients and finance writes', async () => {
  expect((await post({ name: 'Loja', clientId: foreignClient })).status).toBe(400)
  expect((await post({ name: 'Loja', areaM2: -1 })).status).toBe(400)
  expect((await post({ name: 'Loja', propertyType: 'INVALID' })).status).toBe(400)
  expect((await post({ name: 'Loja', plannedStartAt: '2026-10-01', plannedEndAt: '2026-09-01' })).status).toBe(400)
  expect((await post({ name: 'Loja' }, finance)).status).toBe(403)
})
it('supports details, costs, payments and isolation without a sale', async () => {
  const created = await post({ name: 'Sem contrato', areaM2: 80, propertyType: 'COMMERCIAL' })
  expect(created.status).toBe(201)
  const id = created.body.id
  const auth = { Authorization: `Bearer ${admin}` }
  const update = await request(app).put(`/works/${id}`).set(auth).send({ name: 'Loja atualizada', address: null, responsibleUserId: null, plannedStartAt: null, plannedEndAt: null, status: 'IN_PROGRESS', areaM2: null, description: 'Reforma interna', propertyType: 'MIXED' })
  expect(update.status).toBe(200)
  expect(update.body).toMatchObject({ areaM2: null, description: 'Reforma interna', propertyType: 'MIXED' })
  expect((await request(app).get(`/works/${id}`).set('Authorization', `Bearer ${foreign}`)).status).toBe(404)
  const cost = await request(app).post(`/works/${id}/costs`).set(auth).send({ description: 'Pintura', category: 'Serviço', amount: 25000, requestKey: 'service-1' })
  expect(cost.status).toBe(201)
  expect((await request(app).post(`/works/${id}/costs/${cost.body.id}/pay`).set(auth)).status).toBe(200)
  const summary = await request(app).get(`/works/${id}/costs`).set(auth)
  expect(summary.body.summary).toMatchObject({ revenue: null, margin: null, marginPercent: null, paid: 25000, committed: 0 })
  expect((await request(app).post(`/works/${id}/costs/${cost.body.id}/cancel`).set(auth)).status).toBe(409)
  expect(await prisma.cashTransaction.count({ where: { workCostId: cost.body.id } })).toBe(1)
  const change = await request(app).post(`/works/${id}/change-orders`).set(auth).send({ title: 'Extra', scope: 'Pintura', amount: 1000, additionalDays: 0, dueDate: '2028-01-01', validUntil: '2028-01-01' })
  expect(change.status).toBe(409)
  expect(change.body.code).toBe('SALE_REQUIRED')
})
