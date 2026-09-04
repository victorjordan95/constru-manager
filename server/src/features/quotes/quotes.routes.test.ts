import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'

const UNIQUE = `p4-quotes-${Date.now()}`

let adminToken: string
let salesToken: string
let clientId: string
let productId: string
let kitId: string
let testOrgId: string
const createdQuoteIds: string[] = []
let setupCompleted = false

type QuoteItemBody = { productId?: string; kitId?: string; quantity: number }

function quoteBody(
  items: QuoteItemBody[],
  options: { clientId?: string; laborCost?: number; discount?: number; [key: string]: unknown } = {},
) {
  const {
    clientId: quoteClientId = clientId,
    laborCost = 0,
    discount = 0,
    ...rest
  } = options
  return {
    clientId: quoteClientId,
    sections: [{ name: 'Servico', laborCost, items }],
    discount,
    ...rest,
  }
}

beforeAll(async () => {
  await prisma.rateLimitBucket.deleteMany()
  const org = await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } })
  testOrgId = org.id
  const pw = await hashPassword('TestPass123!')
  await prisma.user.createMany({
    data: [
      { email: `${UNIQUE}-admin@test.com`, passwordHash: pw, role: 'ADMIN', organizationId: testOrgId },
      { email: `${UNIQUE}-sales@test.com`, passwordHash: pw, role: 'SALES', organizationId: testOrgId },
    ],
  })
  const users = await prisma.user.findMany({
    where: { email: { in: [`${UNIQUE}-admin@test.com`, `${UNIQUE}-sales@test.com`] } },
    select: { id: true, email: true, role: true },
  })
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]))
  adminToken = signAccessToken({
    userId: byEmail[`${UNIQUE}-admin@test.com`].id,
    role: byEmail[`${UNIQUE}-admin@test.com`].role,
    organizationId: testOrgId,
    subscriptionStatus: null,
  })
  salesToken = signAccessToken({
    userId: byEmail[`${UNIQUE}-sales@test.com`].id,
    role: byEmail[`${UNIQUE}-sales@test.com`].role,
    organizationId: testOrgId,
    subscriptionStatus: null,
  })

  const client = await prisma.client.create({
    data: { name: `${UNIQUE} Client`, taxId: `${Date.now()}`, organizationId: testOrgId },
  })
  clientId = client.id

  const product = await prisma.product.create({
    data: {
      name: `${UNIQUE} Prod`,
      basePrice: 10000,
      markupPercent: 20,
      finalPrice: 12000,
      stockQty: 0,
      organizationId: testOrgId,
    },
  })
  productId = product.id

  const kit = await prisma.kit.create({
    data: {
      name: `${UNIQUE} Kit`,
      totalPrice: 25000,
      organizationId: testOrgId,
      items: { create: [{ productId, quantity: 2 }] },
    },
  })
  kitId = kit.id
  setupCompleted = true
})

afterAll(async () => {
  if (!setupCompleted) {
    await prisma.$disconnect()
    return
  }

  const quoteIds = createdQuoteIds.filter((id): id is string => Boolean(id))

  if (quoteIds.length > 0) {
    await prisma.quote.updateMany({
      where: { id: { in: quoteIds } },
      data: { activeVersionId: null },
    })
    const saleIds = (
      await prisma.sale.findMany({
        where: { quoteId: { in: quoteIds } },
        select: { id: true },
      })
    ).map((s) => s.id)
    await prisma.installment.deleteMany({ where: { saleId: { in: saleIds } } })
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } })
    const versionIds = (
      await prisma.quoteVersion.findMany({
        where: { quoteId: { in: quoteIds } },
        select: { id: true },
      })
    ).map((v) => v.id)
    await prisma.quoteItem.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteSection.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteVersion.deleteMany({ where: { id: { in: versionIds } } })
    await prisma.quote.deleteMany({ where: { id: { in: quoteIds } } })
  }
  await prisma.kitItem.deleteMany({ where: { kitId } })
  await prisma.kit.delete({ where: { id: kitId } })
  await prisma.stockMovement.deleteMany({ where: { productId } })
  await prisma.product.delete({ where: { id: productId } })
  await prisma.client.delete({ where: { id: clientId } })
  await prisma.user.deleteMany({ where: { email: { startsWith: UNIQUE } } })
  await prisma.organization.deleteMany({ where: { name: { startsWith: `Org ${UNIQUE}` } } })
  await prisma.$disconnect()
})

// ─── POST /quotes ─────────────────────────────────────────────────────────────

describe('POST /quotes', () => {
  it('creates quote with product item (ADMIN)', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 2 }], { laborCost: 5000, discount: 1000 }))
    expect(res.status).toBe(201)
    expect(res.body.status).toBe('PENDING_REVIEW')
    expect(res.body.client.id).toBe(clientId)
    // subtotal = 12000*2 = 24000; total = 24000 + 5000 - 1000 = 28000
    expect(res.body.activeVersion.subtotal).toBe(29000)
    expect(res.body.activeVersion.total).toBe(28000)
    expect(res.body.activeVersion.version).toBe(1)
    expect(res.body.activeVersion.items).toHaveLength(1)
    createdQuoteIds.push(res.body.id)
  })

  it('creates quote with kit item (SALES)', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${salesToken}`)
      .send(quoteBody([{ kitId, quantity: 1 }]))
    expect(res.status).toBe(201)
    // subtotal = 25000*1 = 25000; total = 25000
    expect(res.body.activeVersion.subtotal).toBe(25000)
    expect(res.body.activeVersion.total).toBe(25000)
    createdQuoteIds.push(res.body.id)
  })

  it('returns 400 CLIENT_NOT_FOUND for unknown clientId', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { clientId: 'does-not-exist' }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('CLIENT_NOT_FOUND')
  })

  it('returns 400 INVALID_ITEM for unknown productId', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId: 'does-not-exist', quantity: 1 }]))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_ITEM')
  })

  it('returns 400 INVALID_DISCOUNT instead of persisting a negative total', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { discount: 12001 }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_DISCOUNT')
  })

  it('returns 400 VALIDATION_ERROR for a whitespace-only quote name', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { name: '   ' }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 400 VALIDATION_ERROR when items is empty', async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([]))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post('/quotes')
      .send(quoteBody([{ productId, quantity: 1 }]))
    expect(res.status).toBe(401)
  })
})

// ─── GET /quotes ──────────────────────────────────────────────────────────────

describe('GET /quotes', () => {
  it('returns 200 array for ADMIN', async () => {
    const res = await request(app)
      .get('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it('returns 200 array for SALES', async () => {
    const res = await request(app)
      .get('/quotes')
      .set('Authorization', `Bearer ${salesToken}`)
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it('returns 401 without token', async () => {
    const res = await request(app).get('/quotes')
    expect(res.status).toBe(401)
  })

  it('each item has client and activeVersion summary', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    createdQuoteIds.push(createRes.body.id)

    const res = await request(app)
      .get('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
    const found = res.body.find((q: { id: string }) => q.id === createRes.body.id)
    expect(found).toBeDefined()
    expect(found.client.id).toBe(clientId)
    expect(found.activeVersion.total).toBe(12000)
  })
})

// ─── GET /quotes/:id ──────────────────────────────────────────────────────────

describe('GET /quotes/:id', () => {
  let quoteId: string

  beforeAll(async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 3 }], { laborCost: 1000 }))
    quoteId = res.body.id
    createdQuoteIds.push(quoteId)
  })

  it('returns full quote with versions and items (ADMIN)', async () => {
    const res = await request(app)
      .get(`/quotes/${quoteId}`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    expect(res.body.id).toBe(quoteId)
    expect(res.body.client.id).toBe(clientId)
    expect(res.body.versions).toHaveLength(1)
    expect(res.body.versions[0].version).toBe(1)
    // subtotal = 12000*3 = 36000; total = 36000 + 1000 = 37000
    expect(res.body.versions[0].total).toBe(37000)
    expect(res.body.versions[0].items).toHaveLength(1)
    expect(res.body.sale).toBeNull()
  })

  it('includes basePrice on product items in active version', async () => {
    const res = await request(app)
      .get(`/quotes/${quoteId}`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    const items = res.body.activeVersion?.items ?? []
    const productItem = items.find((i: { product: unknown }) => i.product !== null)
    if (productItem) {
      expect(typeof productItem.product.basePrice).toBe('number')
    }
  })

  it('returns full quote for SALES', async () => {
    const res = await request(app)
      .get(`/quotes/${quoteId}`)
      .set('Authorization', `Bearer ${salesToken}`)
    expect(res.status).toBe(200)
    expect(res.body.id).toBe(quoteId)
  })

  it('returns 404 NOT_FOUND for unknown id', async () => {
    const res = await request(app)
      .get('/quotes/nonexistent-id')
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('NOT_FOUND')
  })

  it('returns 401 without token', async () => {
    const res = await request(app).get(`/quotes/${quoteId}`)
    expect(res.status).toBe(401)
  })
})

// ─── POST /quotes/:id/versions ────────────────────────────────────────────────

describe('POST /quotes/:id/versions', () => {
  let quoteId: string

  beforeAll(async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    quoteId = res.body.id
    createdQuoteIds.push(quoteId)
  })

  it('adds revision v2, updates activeVersionId (ADMIN)', async () => {
    const res = await request(app)
      .post(`/quotes/${quoteId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ productId, quantity: 2 }], laborCost: 3000 })
    expect(res.status).toBe(200)
    // v2: subtotal = 24000; total = 24000 + 3000 = 27000
    expect(res.body.activeVersion.version).toBe(2)
    expect(res.body.activeVersion.total).toBe(27000)
    expect(res.body.versions).toHaveLength(2)
    expect(res.body.versions[0].version).toBe(1)
    expect(res.body.versions[1].version).toBe(2)
  })

  it('adds revision v3 (SALES)', async () => {
    const res = await request(app)
      .post(`/quotes/${quoteId}/versions`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ items: [{ kitId, quantity: 1 }] })
    expect(res.status).toBe(200)
    expect(res.body.activeVersion.version).toBe(3)
    expect(res.body.versions).toHaveLength(3)
  })

  it('returns 400 INVALID_ITEM for unknown productId', async () => {
    const res = await request(app)
      .post(`/quotes/${quoteId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ productId: 'not-real', quantity: 1 }] })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_ITEM')
  })

  it('returns 404 NOT_FOUND for unknown quoteId', async () => {
    const res = await request(app)
      .post('/quotes/nonexistent/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ productId, quantity: 1 }] })
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('NOT_FOUND')
  })

  it('rejects a new version after a final decision', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const immutableQuoteId = createRes.body.id
    createdQuoteIds.push(immutableQuoteId)

    await prisma.quote.update({
      where: { id: immutableQuoteId },
      data: { status: 'ACCEPTED' },
    })

    const res = await request(app)
      .post(`/quotes/${immutableQuoteId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ productId, quantity: 1 }] })
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('QUOTE_IMMUTABLE')
  })

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post(`/quotes/${quoteId}/versions`)
      .send({ items: [{ productId, quantity: 1 }] })
    expect(res.status).toBe(401)
  })
})

// ─── PATCH /quotes/:id/status ─────────────────────────────────────────────────

describe('PATCH /quotes/:id/status', () => {
  let quoteId: string

  beforeAll(async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    quoteId = res.body.id
    createdQuoteIds.push(quoteId)
  })

  it('sets status to REJECTED (ADMIN)', async () => {
    const res = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REJECTED' })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('REJECTED')
  })

  it('sets status back to PENDING_REVIEW (ADMIN)', async () => {
    const res = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PENDING_REVIEW' })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PENDING_REVIEW')
  })

  it('returns 400 VALIDATION_ERROR for invalid status value ACCEPTED', async () => {
    const res = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACCEPTED' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
  })

  it('returns 404 NOT_FOUND for unknown quoteId', async () => {
    const res = await request(app)
      .patch('/quotes/nonexistent/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REJECTED' })
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('NOT_FOUND')
  })

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ status: 'REJECTED' })
    expect(res.status).toBe(403)
  })

  it('returns 401 without token', async () => {
    const res = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .send({ status: 'REJECTED' })
    expect(res.status).toBe(401)
  })
})

// ─── POST /quotes/:id/accept ──────────────────────────────────────────────────

describe('POST /quotes/:id/accept', () => {
  let lumpSumQuoteId: string
  let installmentsQuoteId: string

  beforeAll(async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/quotes')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(quoteBody([{ productId, quantity: 2 }], { laborCost: 1000 })),
      request(app)
        .post('/quotes')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(quoteBody([{ productId, quantity: 1 }])),
    ])
    lumpSumQuoteId = r1.body.id
    installmentsQuoteId = r2.body.id
    createdQuoteIds.push(lumpSumQuoteId, installmentsQuoteId)
  })

  it('accepts with LUMP_SUM — status ACCEPTED, sale created, no installments', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM', downPayment: 5000 })
    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    // subtotal = 12000*2 = 24000; total = 24000 + 1000 = 25000
    expect(res.body.quote.sale.total).toBe(25000)
    expect(res.body.quote.sale.paymentType).toBe('LUMP_SUM')
    expect(res.body.quote.sale.downPayment).toBe(5000)
    expect(res.body.quote.sale.installments).toHaveLength(0)
    expect(Array.isArray(res.body.stockWarnings)).toBe(true)
    const audit = await prisma.auditEvent.findFirst({ where: { entityType: 'Sale', entityId: res.body.quote.sale.id } })
    expect(audit).toEqual(expect.objectContaining({ action: 'SALE_CREATED', organizationId: testOrgId }))
    const work = await prisma.work.findUnique({ where: { saleId: res.body.quote.sale.id } })
    expect(work).toEqual(expect.objectContaining({ saleId: res.body.quote.sale.id, status: 'PLANNING' }))
  })

  it('accepts with INSTALLMENTS — status ACCEPTED, sale + installments created', async () => {
    const res = await request(app)
      .post(`/quotes/${installmentsQuoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        paymentType: 'INSTALLMENTS',
        downPayment: 0,
        installments: [
          { dueDate: '2026-05-01T00:00:00.000Z', amount: 6000 },
          { dueDate: '2026-06-01T00:00:00.000Z', amount: 6000 },
        ],
      })
    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.quote.sale.paymentType).toBe('INSTALLMENTS')
    expect(res.body.quote.sale.installments).toHaveLength(2)
    expect(res.body.quote.sale.installments[0].amount).toBe(6000)
    expect(res.body.quote.sale.installments[0].status).toBe('PENDING')
    expect(Array.isArray(res.body.stockWarnings)).toBe(true)
  })

  it('returns 400 ALREADY_ACCEPTED when quote is already accepted', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('ALREADY_ACCEPTED')
  })

  it('does not duplicate sale when authenticated acceptance requests race', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)

    const responses = await Promise.all([
      request(app)
        .post(`/quotes/${quoteId}/accept`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ paymentType: 'LUMP_SUM' }),
      request(app)
        .post(`/quotes/${quoteId}/accept`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ paymentType: 'LUMP_SUM' }),
    ])

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400])
    expect(await prisma.sale.count({ where: { quoteId } })).toBe(1)
    expect((await prisma.quote.findUnique({ where: { id: quoteId }, select: { status: true } }))?.status).toBe('ACCEPTED')
  })

  it('rejects authenticated acceptance for an expired quote', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { validUntil: '2020-01-01T00:00:00.000Z' }))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)

    const res = await request(app)
      .post(`/quotes/${quoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    expect(res.status).toBe(400)
    expect(res.body.code).toBe('QUOTE_EXPIRED')
    expect(await prisma.sale.findUnique({ where: { quoteId } })).toBeNull()
  })

  it('rejects authenticated acceptance for a cancelled quote', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)

    const cancelRes = await request(app)
      .patch(`/quotes/${quoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' })
    expect(cancelRes.status).toBe(200)

    const res = await request(app)
      .post(`/quotes/${quoteId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    expect(res.status).toBe(400)
    expect(res.body.code).toBe('QUOTE_CANCELLED')
    expect(await prisma.sale.findUnique({ where: { quoteId } })).toBeNull()
  })

  it('does not allow a new version after acceptance', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ productId, quantity: 1 }] })
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('QUOTE_IMMUTABLE')
  })

  it('does not allow editing name or clauses after acceptance', async () => {
    const nameRes = await request(app)
      .patch(`/quotes/${lumpSumQuoteId}/name`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Should remain immutable' })
    expect(nameRes.status).toBe(409)
    expect(nameRes.body.code).toBe('QUOTE_IMMUTABLE')

    const clausesRes = await request(app)
      .put(`/quotes/${lumpSumQuoteId}/clauses`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clauseIds: [], customClausesText: 'Should remain immutable' })
    expect(clausesRes.status).toBe(409)
    expect(clausesRes.body.code).toBe('QUOTE_IMMUTABLE')
  })

  it('returns 400 NO_ACTIVE_VERSION when activeVersionId is null', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const tempId = createRes.body.id
    createdQuoteIds.push(tempId)
    // Manually null out activeVersionId to simulate the edge case
    await prisma.quote.update({ where: { id: tempId }, data: { activeVersionId: null } })

    const res = await request(app)
      .post(`/quotes/${tempId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('NO_ACTIVE_VERSION')
  })

  it('returns 404 NOT_FOUND for unknown quoteId', async () => {
    const res = await request(app)
      .post('/quotes/nonexistent/accept')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('NOT_FOUND')
  })

  it('returns 403 for SALES', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/accept`)
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ paymentType: 'LUMP_SUM' })
    expect(res.status).toBe(403)
  })

  it('returns 401 without token', async () => {
    const res = await request(app)
      .post(`/quotes/${lumpSumQuoteId}/accept`)
      .send({ paymentType: 'LUMP_SUM' })
    expect(res.status).toBe(401)
  })

  it('deducts stockQty for direct product items when accepted', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} StockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 10,
        organizationId: testOrgId,
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId: localProduct.id, quantity: 3 }]))
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    const after = await prisma.product.findUnique({ where: { id: localProduct.id } })
    expect(after!.stockQty).toBe(7) // 10 - 3

    const movements = await prisma.stockMovement.findMany({ where: { productId: localProduct.id } })
    expect(movements).toHaveLength(1)
    expect(movements[0].type).toBe('OUTFLOW')
    expect(movements[0].quantity).toBe(3)
    expect(movements[0].reason).toContain(qId)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })

  it('deducts stockQty for kit items (kitItem.quantity × quoteItem.quantity) when accepted', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} KitStockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 20,
        organizationId: testOrgId,
      },
    })
    const localKit = await prisma.kit.create({
      data: {
        name: `${UNIQUE} LocalKit`,
        totalPrice: 30000,
        organizationId: testOrgId,
        items: { create: [{ productId: localProduct.id, quantity: 4 }] },
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ kitId: localKit.id, quantity: 2 }]))
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    // 4 (kitItem.quantity) × 2 (quoteItem.quantity) = 8 deducted; 20 - 8 = 12
    const after = await prisma.product.findUnique({ where: { id: localProduct.id } })
    expect(after!.stockQty).toBe(12)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.kitItem.deleteMany({ where: { kitId: localKit.id } })
    await prisma.kit.delete({ where: { id: localKit.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })

  it('returns stockWarnings when accepted and product stock goes negative', async () => {
    const localProduct = await prisma.product.create({
      data: {
        name: `${UNIQUE} LowStockProd`,
        basePrice: 10000,
        markupPercent: 0,
        finalPrice: 10000,
        stockQty: 1,
        minStock: 5,
        organizationId: testOrgId,
      },
    })

    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId: localProduct.id, quantity: 3 }]))
    const qId = createRes.body.id
    createdQuoteIds.push(qId)

    const res = await request(app)
      .post(`/quotes/${qId}/accept`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentType: 'LUMP_SUM' })

    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.stockWarnings).toHaveLength(1)
    expect(res.body.stockWarnings[0].productId).toBe(localProduct.id)
    expect(res.body.stockWarnings[0].stockQty).toBe(-2) // 1 - 3
    expect(res.body.stockWarnings[0].minStock).toBe(5)

    // cleanup
    await prisma.stockMovement.deleteMany({ where: { productId: localProduct.id } })
    await prisma.product.delete({ where: { id: localProduct.id } })
  })
})

// ─── POST /quotes/:id/share ───────────────────────────────────────────────────

describe('POST /:id/share', () => {
  let sharedQuoteId: string

  beforeAll(async () => {
    const res = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Sec', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 5,
        maxInstallments: 3,
        selectedClauseIds: [],
      })
    sharedQuoteId = res.body.id
    createdQuoteIds.push(sharedQuoteId)
  })

  it('returns 401 without token', async () => {
    const res = await request(app).post(`/quotes/${sharedQuoteId}/share`)
    expect(res.status).toBe(401)
  })

  it('generates publicToken on first call', async () => {
    const res = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res.status).toBe(200)
    expect(typeof res.body.publicToken).toBe('string')
    expect(res.body.publicToken.length).toBeGreaterThan(0)
  })

  it('returns the same publicToken on subsequent calls', async () => {
    const res1 = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const res2 = await request(app)
      .post(`/quotes/${sharedQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(res1.body.publicToken).toBe(res2.body.publicToken)
  })

  it('returns one active link when sharing concurrently', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)

    const responses = await Promise.all([
      request(app).post(`/quotes/${quoteId}/share`).set('Authorization', `Bearer ${adminToken}`),
      request(app).post(`/quotes/${quoteId}/share`).set('Authorization', `Bearer ${adminToken}`),
    ])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
    expect(responses[0].body.publicToken).toBe(responses[1].body.publicToken)
    expect(await prisma.quotePublicLink.count({ where: { quoteId, revokedAt: null } })).toBe(1)
  })
})

// ─── POST /quotes/:id/duplicate ─────────────────────────────────────────────

describe('POST /quotes/:id/duplicate', () => {
  it('preserves the source name while creating an independent quote', async () => {
    const source = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { name: 'Named source quote' }))
    const sourceId = source.body.id
    createdQuoteIds.push(sourceId)

    const duplicate = await request(app)
      .post(`/quotes/${sourceId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(duplicate.status).toBe(201)
    createdQuoteIds.push(duplicate.body.id)

    const copy = await request(app)
      .get(`/quotes/${duplicate.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(copy.status).toBe(200)
    expect(copy.body.name).toBe('Named source quote')
    expect(copy.body.id).not.toBe(sourceId)
    expect(copy.body.status).toBe('PENDING_REVIEW')
  })
})

// ─── Public quote routes ──────────────────────────────────────────────────────

describe('Public quote routes', () => {
  let publicToken: string
  let publicQuoteId: string
  let publicVersionId: string

  beforeAll(async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'S', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        cashDiscountPercent: 5,
        maxInstallments: 3,
        selectedClauseIds: [],
      })
    publicQuoteId = createRes.body.id
    createdQuoteIds.push(publicQuoteId)

    const shareRes = await request(app)
      .post(`/quotes/${publicQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    publicToken = shareRes.body.publicToken
    publicVersionId = shareRes.body.versionId
  })

  it('marks a shared quote as SENT and returns the frozen version', async () => {
    expect(publicToken).toEqual(expect.any(String))
    expect(publicVersionId).toEqual(expect.any(String))

    const quote = await prisma.quote.findUnique({ where: { id: publicQuoteId } })
    expect(quote?.status).toBe('SENT')
    const link = await prisma.quotePublicLink.findFirst({ where: { quoteId: publicQuoteId, revokedAt: null } })
    expect(link?.versionId).toBe(publicVersionId)
    expect(link?.tokenHash).toBeDefined()
    expect(link?.tokenHash).not.toBe(publicToken)
  })

  it('GET /public/quotes/:token returns quote without auth', async () => {
    const res = await request(app).get(`/public/quotes/${publicToken}`)
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('VIEWED')
    expect(res.body).not.toHaveProperty('id')
    expect(res.body.activeVersion).not.toHaveProperty('id')
    expect(res.body.activeVersion.items[0]).not.toHaveProperty('id')
    expect(res.body.activeVersion.items[0]).not.toHaveProperty('productId')
    expect(res.body.activeVersion.items[0].product).not.toHaveProperty('id')
    expect(res.body).not.toHaveProperty('publicToken')
    expect(res.body).not.toHaveProperty('organizationId')
    expect(res.headers['cache-control']).toContain('private')
    expect(res.headers['cache-control']).toContain('no-store')
    const link = await prisma.quotePublicLink.findFirst({ where: { quoteId: publicQuoteId, revokedAt: null } })
    expect(link?.firstViewedAt).toEqual(expect.any(Date))
    expect(link?.lastViewedAt).toEqual(expect.any(Date))
  })

  it('accepts a legacy publicToken on its first decision', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { name: 'Legacy public link' }))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const token = `legacy-${quoteId}`
    await prisma.quote.update({ where: { id: quoteId }, data: { publicToken: token } })

    const acceptRes = await request(app).post(`/public/quotes/${token}/accept`)

    expect(acceptRes.status).toBe(200)
    expect(acceptRes.body).toEqual(expect.objectContaining({ ok: true, status: 'CLIENT_ACCEPTED' }))
    expect((await prisma.quote.findUnique({ where: { id: quoteId }, select: { status: true } }))?.status).toBe('CLIENT_ACCEPTED')
    expect(await prisma.quotePublicLink.count({ where: { quoteId } })).toBe(1)
  })

  it('keeps the public snapshot stable when client and product records change', async () => {
    const originalClient = await prisma.client.findUnique({ where: { id: clientId }, select: { name: true } })
    const originalProduct = await prisma.product.findUnique({ where: { id: productId }, select: { name: true, unit: true } })
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }], { name: 'Snapshot quote' }))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app)
      .post(`/quotes/${quoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string

    try {
      const before = await request(app).get(`/public/quotes/${token}`)
      expect(before.status).toBe(200)
      expect(before.body.client.name).toBe(originalClient?.name)
      expect(before.body.activeVersion.items[0].product.name).toBe(originalProduct?.name)

      await prisma.client.update({ where: { id: clientId }, data: { name: 'Mutated client after share' } })
      await prisma.product.update({ where: { id: productId }, data: { name: 'Mutated product after share', unit: 'mutated' } })

      const after = await request(app).get(`/public/quotes/${token}`)
      expect(after.status).toBe(200)
      expect(after.body.client.name).toBe(originalClient?.name)
      expect(after.body.activeVersion.items[0].product).toEqual(expect.objectContaining({
        name: originalProduct?.name,
        unit: originalProduct?.unit,
      }))
    } finally {
      await prisma.client.update({ where: { id: clientId }, data: { name: originalClient!.name } })
      await prisma.product.update({ where: { id: productId }, data: { name: originalProduct!.name, unit: originalProduct!.unit } })
    }
  })

  it('records one public decision when two accept requests race', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app)
      .post(`/quotes/${quoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string
    const versionId = shareRes.body.versionId as string

    const responses = await Promise.all([
      request(app).post(`/public/quotes/${token}/accept`),
      request(app).post(`/public/quotes/${token}/accept`),
    ])

    expect(responses.every((response) => response.status === 200)).toBe(true)
    expect(await prisma.quoteDecision.count({ where: { quoteId, versionId } })).toBe(1)
    expect((await prisma.quote.findUnique({ where: { id: quoteId }, select: { status: true } }))?.status).toBe('CLIENT_ACCEPTED')
  })

  it('keeps cancellation and public acceptance mutually consistent when they race', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(quoteBody([{ productId, quantity: 1 }]))
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app)
      .post(`/quotes/${quoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string
    const versionId = shareRes.body.versionId as string

    const [acceptRes, cancelRes] = await Promise.all([
      request(app).post(`/public/quotes/${token}/accept`),
      request(app)
        .patch(`/quotes/${quoteId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'CANCELLED' }),
    ])

    const finalQuote = await prisma.quote.findUnique({ where: { id: quoteId }, select: { status: true } })
    const decision = await prisma.quoteDecision.findUnique({ where: { quoteId_versionId: { quoteId, versionId } } })
    if (finalQuote?.status === 'CANCELLED') {
      expect(acceptRes.status).toBe(409)
      expect(decision).toBeNull()
      expect(cancelRes.status).toBe(200)
    } else {
      expect(finalQuote?.status).toBe('CLIENT_ACCEPTED')
      expect(acceptRes.status).toBe(200)
      expect(cancelRes.status).toBe(409)
      expect(decision).toEqual(expect.objectContaining({ decision: 'ACCEPTED' }))
    }
  })

  it('GET /public/quotes/:token returns 404 for unknown token', async () => {
    const res = await request(app).get('/public/quotes/does-not-exist')
    expect(res.status).toBe(404)
  })

  it('POST /public/quotes/:token/accept sets status to CLIENT_ACCEPTED', async () => {
    const res = await request(app)
      .post(`/public/quotes/${publicToken}/accept`)
      .set('X-Forwarded-For', '203.0.113.10')
      .set('User-Agent', 'Cantrus Acceptance Test')
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const quote = await prisma.quote.findUnique({ where: { id: publicQuoteId } })
    expect(quote?.status).toBe('CLIENT_ACCEPTED')
    const decision = await prisma.quoteDecision.findUnique({ where: { quoteId_versionId: { quoteId: publicQuoteId, versionId: publicVersionId } } })
    expect(decision).toEqual(expect.objectContaining({ decision: 'ACCEPTED', source: 'PUBLIC_LINK', ipAddress: '203.0.113.10', userAgent: 'Cantrus Acceptance Test' }))
  })

  it('POST /public/quotes/:token/accept is idempotent when already accepted', async () => {
    const res = await request(app).post(`/public/quotes/${publicToken}/accept`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual(expect.objectContaining({ ok: true, status: 'CLIENT_ACCEPTED' }))
  })

  it('POST /public/quotes/:token/reject records a client refusal', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Recusa', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      })
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app)
      .post(`/quotes/${quoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string

    const res = await request(app)
      .post(`/public/quotes/${token}/reject`)
      .send({ reason: 'Precisamos revisar o escopo.' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual(expect.objectContaining({ ok: true, status: 'REJECTED' }))
    const quote = await prisma.quote.findUnique({ where: { id: quoteId } })
    expect(quote?.status).toBe('REJECTED')
    const version = await prisma.quote.findUnique({ where: { id: quoteId }, select: { activeVersionId: true } })
    const decision = await prisma.quoteDecision.findUnique({ where: { quoteId_versionId: { quoteId, versionId: version!.activeVersionId! } } })
    expect(decision).toEqual(expect.objectContaining({ decision: 'REJECTED', reason: 'Precisamos revisar o escopo.', source: 'PUBLIC_LINK' }))
  })

  it('rejects an invalid refusal reason without changing the quote', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientId, sections: [{ name: 'Motivo', laborCost: 0, items: [{ productId, quantity: 1 }] }], discount: 0, selectedClauseIds: [] })
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app).post(`/quotes/${quoteId}/share`).set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string

    const res = await request(app).post(`/public/quotes/${token}/reject`).send({ reason: 'x'.repeat(1001) })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID_REJECTION_REASON')
    expect((await prisma.quote.findUnique({ where: { id: quoteId }, select: { status: true } }))?.status).toBe('SENT')
  })

  it('blocks acceptance after expiry and cancellation', async () => {
    const expiredCreateRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Validade', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      })
    const expiredQuoteId = expiredCreateRes.body.id as string
    createdQuoteIds.push(expiredQuoteId)
    const shareRes = await request(app)
      .post(`/quotes/${expiredQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string

    await prisma.quote.update({
      where: { id: expiredQuoteId },
      data: { validUntil: new Date('2020-01-01T00:00:00.000Z') },
    })
    const expiredResponse = await request(app).post(`/public/quotes/${token}/accept`)
    expect(expiredResponse.status).toBe(409)
    expect(expiredResponse.body.code).toBe('QUOTE_EXPIRED')

    const cancelledCreateRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Cancelamento', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      })
    const cancelledQuoteId = cancelledCreateRes.body.id as string
    createdQuoteIds.push(cancelledQuoteId)
    const cancelledShareRes = await request(app)
      .post(`/quotes/${cancelledQuoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const cancelledToken = cancelledShareRes.body.publicToken as string
    const cancelRes = await request(app)
      .patch(`/quotes/${cancelledQuoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' })
    expect(cancelRes.status).toBe(200)

    const cancelledResponse = await request(app).post(`/public/quotes/${cancelledToken}/accept`)
    expect(cancelledResponse.status).toBe(409)
    expect(cancelledResponse.body.code).toBe('QUOTE_CANCELLED')
    const cancelledView = await request(app).get(`/public/quotes/${cancelledToken}`)
    expect(cancelledView.status).toBe(200)
    expect(cancelledView.body.status).toBe('CANCELLED')

    const reopenRes = await request(app)
      .patch(`/quotes/${cancelledQuoteId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PENDING_REVIEW' })
    expect(reopenRes.status).toBe(409)
  })

  it('revokes the public link when a new version is created', async () => {
    const createRes = await request(app)
      .post('/quotes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        sections: [{ name: 'Versão 1', laborCost: 0, items: [{ productId, quantity: 1 }] }],
        discount: 0,
        selectedClauseIds: [],
      })
    const quoteId = createRes.body.id as string
    createdQuoteIds.push(quoteId)
    const shareRes = await request(app)
      .post(`/quotes/${quoteId}/share`)
      .set('Authorization', `Bearer ${adminToken}`)
    const token = shareRes.body.publicToken as string
    const oldVersionId = shareRes.body.versionId as string

    const versionRes = await request(app)
      .post(`/quotes/${quoteId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sections: [{ name: 'Versão 2', laborCost: 0, items: [{ productId, quantity: 2 }] }],
        discount: 0,
      })

    expect(versionRes.status).toBe(200)
    expect(versionRes.body.activeVersion.id).not.toBe(oldVersionId)
    expect(versionRes.body.status).toBe('PENDING_REVIEW')
    expect((await request(app).get(`/public/quotes/${token}`)).status).toBe(404)
  })

  it('rate limits public reads and decisions independently by client IP', async () => {
    const readIp = '198.51.100.40'
    await prisma.rateLimitBucket.deleteMany({ where: { key: { in: [readIp, '198.51.100.41'] } } })
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const res = await request(app)
        .get('/public/quotes/rate-limit-read-token')
        .set('X-Forwarded-For', readIp)
      expect(res.status).toBe(404)
    }
    const readLimited = await request(app)
      .get('/public/quotes/rate-limit-read-token')
      .set('X-Forwarded-For', readIp)
    expect(readLimited.status).toBe(429)
    expect(readLimited.body.code).toBe('RATE_LIMITED')

    const decisionIp = '198.51.100.41'
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const res = await request(app)
        .post('/public/quotes/rate-limit-decision-token/accept')
        .set('X-Forwarded-For', decisionIp)
      expect(res.status).toBe(404)
    }
    const decisionLimited = await request(app)
      .post('/public/quotes/rate-limit-decision-token/accept')
      .set('X-Forwarded-For', decisionIp)
    expect(decisionLimited.status).toBe(429)
    expect(decisionLimited.body.code).toBe('RATE_LIMITED')
  }, 15000)
})
