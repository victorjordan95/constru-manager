import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'
import { applyCashDiscount } from './quotes.service'

const UNIQUE = `cash-discount-${Date.now()}`

let adminToken: string
let orgId: string
let clientId: string
const productIds: string[] = []
const quoteIds: string[] = []

const auth = () => ({ Authorization: `Bearer ${adminToken}` })

async function createQuote(unitPrice: number, cashDiscountPercent?: number) {
  const productId = (await prisma.product.create({
    data: { name: `${UNIQUE} Serviço ${unitPrice}`, basePrice: unitPrice, markupPercent: 0, finalPrice: unitPrice, stockQty: 100, organizationId: orgId },
  })).id
  productIds.push(productId)
  const res = await request(app)
    .post('/quotes')
    .set(auth())
    .send({
      clientId,
      sections: [{ name: 'S', laborCost: 0, items: [{ productId, quantity: 1 }] }],
      discount: 0,
      ...(cashDiscountPercent === undefined ? {} : { cashDiscountPercent }),
    })
  expect(res.status).toBe(201)
  quoteIds.push(res.body.id)
  return res.body as { id: string; activeVersion: { total: number } }
}

const accept = (quoteId: string, body: Record<string, unknown>) =>
  request(app).post(`/quotes/${quoteId}/accept`).set(auth()).send(body)

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } })
  orgId = org.id
  const user = await prisma.user.create({
    data: { email: `${UNIQUE}-admin@test.com`, passwordHash: await hashPassword('TestPass123!'), role: 'ADMIN', organizationId: orgId },
  })
  adminToken = signAccessToken({ userId: user.id, role: 'ADMIN', organizationId: orgId, subscriptionStatus: null })
  clientId = (await prisma.client.create({ data: { name: `${UNIQUE} Client`, taxId: `${Date.now()}`, organizationId: orgId } })).id
})

afterAll(async () => {
  try {
    await prisma.quote.updateMany({ where: { id: { in: quoteIds } }, data: { activeVersionId: null } })
    const saleIds = (await prisma.sale.findMany({ where: { quoteId: { in: quoteIds } }, select: { id: true } })).map((s) => s.id)
    await prisma.work.deleteMany({ where: { saleId: { in: saleIds } } })
    await prisma.installment.deleteMany({ where: { saleId: { in: saleIds } } })
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } })
    const versionIds = (await prisma.quoteVersion.findMany({ where: { quoteId: { in: quoteIds } }, select: { id: true } })).map((v) => v.id)
    await prisma.quoteItem.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteSection.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteVersion.deleteMany({ where: { id: { in: versionIds } } })
    await prisma.quote.deleteMany({ where: { id: { in: quoteIds } } })
    await prisma.stockMovement.deleteMany({ where: { productId: { in: productIds } } })
    await prisma.product.deleteMany({ where: { id: { in: productIds } } })
    await prisma.client.deleteMany({ where: { id: clientId } })
    await prisma.auditEvent.deleteMany({ where: { organizationId: orgId } })
    await prisma.user.deleteMany({ where: { organizationId: orgId } })
    await prisma.organization.deleteMany({ where: { id: orgId } })
  } finally {
    await prisma.$disconnect()
  }
})

describe('applyCashDiscount formula', () => {
  it('uses Math.round(total * (100 - percent) / 100)', () => {
    expect(applyCashDiscount(33333, 5)).toBe(31666) // 31666.35
    expect(applyCashDiscount(10001, 5)).toBe(9501) // 9500.95
    expect(applyCashDiscount(10010, 5)).toBe(9510) // 9509.5 arredonda para cima
    expect(applyCashDiscount(50000, 0)).toBe(50000)
    expect(applyCashDiscount(50000, 100)).toBe(0)
  })
})

describe('POST /quotes/:id/accept applyCashDiscount', () => {
  it('creates a lump-sum sale with the cash discount and exposes it on detail, list, audit and finance', async () => {
    const quote = await createQuote(33333)
    expect(quote.activeVersion.total).toBe(33333)

    const res = await accept(quote.id, { paymentType: 'LUMP_SUM', downPayment: 31666, applyCashDiscount: true })
    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.quote.sale).toMatchObject({ total: 31666, cashDiscountAmount: 1667, downPayment: 31666 })

    const detail = await request(app).get(`/quotes/${quote.id}`).set(auth())
    expect(detail.body.sale).toMatchObject({ total: 31666, cashDiscountAmount: 1667 })
    expect(detail.body.activeVersion.total).toBe(33333)

    const list = await request(app).get('/quotes').set(auth())
    const listed = list.body.find((q: { id: string }) => q.id === quote.id)
    expect(listed.sale).toEqual({ id: expect.any(String), total: 31666, cashDiscountAmount: 1667 })

    const audit = await prisma.auditEvent.findFirst({ where: { organizationId: orgId, action: 'SALE_CREATED', entityId: listed.sale.id } })
    expect(audit?.metadata).toMatchObject({ total: 31666, versionTotal: 33333, cashDiscountAmount: 1667, cashDiscountPercent: 5 })

    const receivables = await request(app).get('/finance/receivables?status=ALL').set(auth())
    expect(receivables.status).toBe(200)
    const row = receivables.body.find((r: { saleId: string }) => r.saleId === listed.sale.id)
    expect(row).toMatchObject({ kind: 'SALE', amount: 31666, remainingAmount: 31666 })

    const work = await prisma.work.findUniqueOrThrow({ where: { saleId: listed.sale.id }, select: { id: true } })
    const workRes = await request(app).get(`/works/${work.id}`).set(auth())
    expect(workRes.status).toBe(200)
    expect(JSON.stringify(workRes.body)).toContain('"total":31666')
    expect(JSON.stringify(workRes.body)).not.toContain('"total":33333')
  })

  it('validates the down payment against the discounted total', async () => {
    const quote = await createQuote(33333)
    const res = await accept(quote.id, { paymentType: 'LUMP_SUM', downPayment: 33333, applyCashDiscount: true })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_DOWN_PAYMENT')
    expect(await prisma.sale.count({ where: { quoteId: quote.id } })).toBe(0)
  })

  it('rejects the cash discount on installments with INVALID_CASH_DISCOUNT', async () => {
    const quote = await createQuote(33333)
    const res = await accept(quote.id, {
      paymentType: 'INSTALLMENTS',
      downPayment: 0,
      applyCashDiscount: true,
      installments: [{ dueDate: '2030-01-10T12:00:00.000Z', amount: 33333 }],
    })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_CASH_DISCOUNT')
    expect(await prisma.sale.count({ where: { quoteId: quote.id } })).toBe(0)
    const still = await prisma.quote.findUniqueOrThrow({ where: { id: quote.id }, select: { status: true } })
    expect(still.status).not.toBe('ACCEPTED')
  })

  it('keeps the old behaviour when the flag is absent (full total, zero discount)', async () => {
    const quote = await createQuote(33333)

    const before = await request(app).get('/quotes').set(auth())
    expect(before.body.find((q: { id: string }) => q.id === quote.id).sale).toBeNull()
    const detailBefore = await request(app).get(`/quotes/${quote.id}`).set(auth())
    expect(detailBefore.body.sale).toBeNull()

    const res = await accept(quote.id, { paymentType: 'LUMP_SUM', downPayment: 33333 })
    expect(res.status).toBe(200)
    expect(res.body.quote.sale).toMatchObject({ total: 33333, cashDiscountAmount: 0 })
  })

  it('accepts installments without the flag using the full version total', async () => {
    const quote = await createQuote(33333)
    const res = await accept(quote.id, {
      paymentType: 'INSTALLMENTS',
      downPayment: 3333,
      applyCashDiscount: false,
      installments: [{ dueDate: '2030-01-10T12:00:00.000Z', amount: 30000 }],
    })
    expect(res.status).toBe(200)
    expect(res.body.quote.sale).toMatchObject({ total: 33333, cashDiscountAmount: 0 })
  })

  it('uses the quote own cashDiscountPercent', async () => {
    const quote = await createQuote(10001, 10)
    const res = await accept(quote.id, { paymentType: 'LUMP_SUM', downPayment: 0, applyCashDiscount: true })
    expect(res.status).toBe(200)
    expect(res.body.quote.sale).toMatchObject({ total: 9001, cashDiscountAmount: 1000 }) // 9000.9
  })

  it('rejects a non-boolean applyCashDiscount', async () => {
    const quote = await createQuote(33333)
    const res = await accept(quote.id, { paymentType: 'LUMP_SUM', applyCashDiscount: 'yes' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
  })
})
