import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { crc16 } from '../../lib/pix'

jest.setTimeout(30000)
let org: string, other: string, admin: string, finance: string, sales: string, foreign: string
let quoteId: string, saleId: string, inst1: string, inst2: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Pix receivables', pixKeyType: 'EMAIL', pixKey: 'financeiro@empresa.com', pixMerchantName: 'Empresa Teste', pixMerchantCity: 'Campinas' } })).id
  other = (await prisma.organization.create({ data: { name: 'Pix other' } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'FINANCE' | 'SALES') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@pixr.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); finance = await token(org, 'FINANCE'); sales = await token(org, 'SALES'); foreign = await token(other, 'ADMIN')
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Cliente Pix' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 9001, status: 'ACCEPTED' } })
  quoteId = quote.id
  const sale = await prisma.sale.create({ data: { quoteId, total: 300000, downPayment: 100000, paymentType: 'INSTALLMENTS', installments: { create: [
    { dueDate: new Date('2030-01-10'), amount: 100000, paidAmount: 40000 },
    { dueDate: new Date('2030-02-10'), amount: 100000, paidAmount: 100000, status: 'PAID' },
  ] } }, include: { installments: { orderBy: { dueDate: 'asc' } } } })
  saleId = sale.id; inst1 = sale.installments[0].id; inst2 = sale.installments[1].id
})
afterAll(async () => {
  await prisma.installment.deleteMany({ where: { saleId } })
  await prisma.sale.deleteMany({ where: { id: saleId } })
  await prisma.quote.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: org } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})
const get = (path: string, token = finance) => request(app).get(path).set('Authorization', `Bearer ${token}`)

it('charges the remaining balance of a partially paid installment', async () => {
  const res = await get(`/finance/receivables/installment/${inst1}/pix`)
  expect(res.status).toBe(200)
  expect(res.body).toMatchObject({ kind: 'INSTALLMENT', remainingAmount: 60000, label: 'Parcela 1 de 2', clientName: 'Cliente Pix', merchantName: 'Empresa Teste' })
  expect(res.body.payload).toContain('5406600.00')
  expect(res.body.payload).toContain('financeiro@empresa.com')
  expect(res.body.payload.slice(-4)).toBe(crc16(res.body.payload.slice(0, -4)))
})

it('returns Pix for the down payment and 409 for paid installments', async () => {
  const down = await get(`/finance/receivables/sale/${saleId}/pix`)
  expect(down.status).toBe(200)
  expect(down.body).toMatchObject({ kind: 'SALE', label: 'Entrada', remainingAmount: 100000 })
  expect((await get(`/finance/receivables/installment/${inst2}/pix`)).body.code).toBe('NOTHING_TO_PAY')
})

it('enforces roles and organization isolation', async () => {
  expect((await get(`/finance/receivables/installment/${inst1}/pix`, sales)).status).toBe(403)
  expect((await get(`/finance/receivables/installment/${inst1}/pix`, foreign)).status).toBe(404)
  expect((await get(`/finance/receivables/other/${inst1}/pix`)).status).toBe(400)
})

it('lists open Pix items for the quote PDF', async () => {
  const res = await get(`/quotes/${quoteId}/pix`, sales)
  expect(res.status).toBe(200)
  expect(res.body.configured).toBe(true)
  expect(res.body.items.map((item: { label: string; remainingAmount: number }) => [item.label, item.remainingAmount])).toEqual([['Entrada', 100000], ['Parcela 1 de 2', 60000]])
  expect((await get(`/quotes/${quoteId}/pix`, foreign)).status).toBe(404)
})

it('reports missing configuration', async () => {
  await prisma.organization.update({ where: { id: org }, data: { pixKeyType: null, pixKey: null, pixMerchantName: null, pixMerchantCity: null } })
  expect((await get(`/finance/receivables/installment/${inst1}/pix`)).body.code).toBe('PIX_NOT_CONFIGURED')
  expect((await get(`/quotes/${quoteId}/pix`, admin)).body).toEqual({ configured: false, items: [] })
})
