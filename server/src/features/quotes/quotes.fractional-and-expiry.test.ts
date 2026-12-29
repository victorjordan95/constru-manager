import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'
import { businessDay } from '../../lib/business-date'

const UNIQUE = `frac-expiry-${Date.now()}`

let adminToken: string
let orgId: string
let clientId: string
const quoteIds: string[] = []
const productIds: string[] = []
const kitIds: string[] = []

async function product(name: string, finalPrice: number, stockQty = 0) {
  const created = await prisma.product.create({
    data: { name: `${UNIQUE} ${name}`, basePrice: finalPrice, markupPercent: 0, finalPrice, stockQty, organizationId: orgId },
  })
  productIds.push(created.id)
  return created
}

async function createQuote(items: Array<{ productId?: string; kitId?: string; quantity: number }>, extra: Record<string, unknown> = {}) {
  const res = await request(app)
    .post('/quotes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ clientId, sections: [{ name: 'S', laborCost: 0, items }], discount: 0, ...extra })
  if (res.body?.id) quoteIds.push(res.body.id)
  return res
}

function accept(quoteId: string) {
  return request(app).post(`/quotes/${quoteId}/accept`).set('Authorization', `Bearer ${adminToken}`).send({ paymentType: 'LUMP_SUM' })
}

async function shareAndClientAccept(quoteId: string) {
  const share = await request(app).post(`/quotes/${quoteId}/share`).set('Authorization', `Bearer ${adminToken}`)
  expect(share.status).toBe(200)
  const decision = await request(app).post(`/public/quotes/${share.body.publicToken}/accept`).set('X-Forwarded-For', '203.0.113.77')
  expect(decision.status).toBe(200)
  return share.body as { publicToken: string; versionId: string }
}

// "Hoje" pela data de negócio do app (America/Sao_Paulo), não pela data UTC:
// entre 21h e 24h em Brasília a data UTC já é amanhã e "ontem" viraria "hoje".
const daysFromToday = (days: number) => {
  const d = businessDay()
  d.setUTCDate(d.getUTCDate() + days)
  return d
}

// Último instante às 22h30 de Brasília (01h30 UTC) que já passou. No passado
// para o token emitido no beforeAll continuar válido com o relógio simulado.
const lastSaoPaulo2230 = () => {
  const now = new Date()
  const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 1, 30))
  if (at > now) at.setUTCDate(at.getUTCDate() - 1)
  return at
}

// Só o Date é simulado: timers reais para o Prisma e o supertest.
const fakeClockAt = (now: Date) =>
  jest.useFakeTimers({
    now,
    doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance'],
  })

beforeAll(async () => {
  await prisma.rateLimitBucket.deleteMany()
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
    const sales = await prisma.sale.findMany({ where: { quoteId: { in: quoteIds } }, select: { id: true } })
    const saleIds = sales.map((s) => s.id)
    await prisma.work.deleteMany({ where: { saleId: { in: saleIds } } })
    await prisma.installment.deleteMany({ where: { saleId: { in: saleIds } } })
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } })
    const versionIds = (await prisma.quoteVersion.findMany({ where: { quoteId: { in: quoteIds } }, select: { id: true } })).map((v) => v.id)
    await prisma.quoteItem.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteSection.deleteMany({ where: { quoteVersionId: { in: versionIds } } })
    await prisma.quoteDecision.deleteMany({ where: { quoteId: { in: quoteIds } } })
    await prisma.quotePublicLink.deleteMany({ where: { quoteId: { in: quoteIds } } })
    await prisma.quoteVersion.deleteMany({ where: { id: { in: versionIds } } })
    await prisma.quote.deleteMany({ where: { id: { in: quoteIds } } })
    await prisma.kitItem.deleteMany({ where: { kitId: { in: kitIds } } })
    await prisma.kit.deleteMany({ where: { id: { in: kitIds } } })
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

describe('fractional quantities', () => {
  it('creates a quote with 12.5 m² and returns the quantity as a JSON number', async () => {
    const tile = await product('Piso m2', 12000)
    const res = await createQuote([{ productId: tile.id, quantity: 12.5 }])

    expect(res.status).toBe(201)
    const item = res.body.activeVersion.sections[0].items[0]
    expect(item.quantity).toBe(12.5)
    expect(item.lineTotal).toBe(150000)
    expect(res.body.activeVersion.total).toBe(150000)

    const read = await request(app).get(`/quotes/${res.body.id}`).set('Authorization', `Bearer ${adminToken}`)
    expect(read.body.activeVersion.sections[0].items[0].quantity).toBe(12.5)
  })

  it('rounds each line once, half up, instead of carrying float error', async () => {
    const cheap = await product('Rejunte kg', 100)
    const res = await createQuote([{ productId: cheap.id, quantity: 0.285 }])

    expect(res.status).toBe(201)
    expect(res.body.activeVersion.sections[0].items[0].lineTotal).toBe(29)
    expect(res.body.activeVersion.total).toBe(29)
  })

  it('rejects more than 3 decimals or a zero quantity', async () => {
    const tile = await product('Piso invalido', 1000)
    expect((await createQuote([{ productId: tile.id, quantity: 1.2345 }])).status).toBe(400)
    expect((await createQuote([{ productId: tile.id, quantity: 0 }])).status).toBe(400)
  })

  it('keeps fractional quantities in a new version', async () => {
    const tile = await product('Piso versao', 2000)
    const created = await createQuote([{ productId: tile.id, quantity: 1 }])
    const res = await request(app)
      .post(`/quotes/${created.body.id}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sections: [{ name: 'S', laborCost: 0, items: [{ productId: tile.id, quantity: 3.75 }] }], discount: 0 })

    expect(res.status).toBe(200)
    expect(res.body.activeVersion.sections[0].items[0].quantity).toBe(3.75)
    expect(res.body.activeVersion.total).toBe(7500)
  })

  it('stores fractional kit items and prices them once per line', async () => {
    const cable = await product('Cabo m', 333)
    const res = await request(app)
      .post('/kits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${UNIQUE} Kit cabo`, items: [{ productId: cable.id, quantity: 0.285 }] })

    expect(res.status).toBe(201)
    kitIds.push(res.body.id)
    expect(res.body.items[0].quantity).toBe(0.285)
    expect(res.body.totalPrice).toBe(95) // 94.905 -> 95
  })

  it('deducts fractional stock for products and kit x item, and records the movement', async () => {
    const tile = await product('Piso estoque', 1000, 20)
    const sand = await product('Areia m3', 500, 10)
    const kit = await request(app)
      .post('/kits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${UNIQUE} Kit areia`, items: [{ productId: sand.id, quantity: 1.5 }] })
    kitIds.push(kit.body.id)

    const quote = await createQuote([
      { productId: tile.id, quantity: 2.5 },
      { kitId: kit.body.id, quantity: 2.333 },
    ])
    const res = await accept(quote.body.id)

    expect(res.status).toBe(200)
    expect((await prisma.product.findUnique({ where: { id: tile.id } }))!.stockQty).toBe(17.5)
    // 1.5 x 2.333 = 3.4995, rounded half up to 3.5
    expect((await prisma.product.findUnique({ where: { id: sand.id } }))!.stockQty).toBe(6.5)
    const movement = await prisma.stockMovement.findFirst({ where: { productId: tile.id } })
    expect(movement!.quantity).toBe(2.5)
  })

  it('shows the fractional quantity on the public quote as a number', async () => {
    const tile = await product('Piso publico', 1000)
    const quote = await createQuote([{ productId: tile.id, quantity: 12.5 }])
    const share = await request(app).post(`/quotes/${quote.body.id}/share`).set('Authorization', `Bearer ${adminToken}`)
    const res = await request(app).get(`/public/quotes/${share.body.publicToken}`).set('X-Forwarded-For', '203.0.113.78')

    expect(res.status).toBe(200)
    expect(JSON.stringify(res.body)).toContain('"quantity":12.5')
  })

  it('accepts a fractional stock level on a product', async () => {
    const tile = await product('Piso ajuste', 1000)
    const res = await request(app)
      .put(`/products/${tile.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stockQty: 7.5 })

    expect(res.status).toBe(200)
    expect(res.body.stockQty).toBe(7.5)
  })
})

describe('client acceptance and validity', () => {
  it('converts a quote the client accepted in time even after it expires', async () => {
    const tile = await product('Piso aceite', 1000)
    const quote = await createQuote([{ productId: tile.id, quantity: 1 }], { validUntil: daysFromToday(5).toISOString() })
    await shareAndClientAccept(quote.body.id)
    // Time passes: the client accepted 5 days ago and the validity ended 3 days ago.
    await prisma.quoteDecision.updateMany({ where: { quoteId: quote.body.id }, data: { decidedAt: daysFromToday(-5) } })
    await prisma.quote.update({ where: { id: quote.body.id }, data: { validUntil: daysFromToday(-3) } })

    const res = await accept(quote.body.id)

    expect(res.status).toBe(200)
    expect(res.body.quote.status).toBe('ACCEPTED')
    expect(res.body.quote.sale.total).toBe(1000)
    expect(await prisma.sale.count({ where: { quoteId: quote.body.id } })).toBe(1)
  })

  describe('às 22h30 em Brasília (data UTC já é amanhã)', () => {
    beforeEach(() => fakeClockAt(lastSaoPaulo2230()))
    afterEach(() => jest.useRealTimers())

    it('o helper usa a data de São Paulo, não a UTC', () => {
      const now = new Date()
      const utcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const spDay = new Date(`${now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })}T00:00:00.000Z`)

      expect(spDay.getTime()).toBe(utcDay.getTime() - 24 * 60 * 60 * 1000)
      expect(daysFromToday(0)).toEqual(spDay)
      expect(daysFromToday(-1).getTime()).toBe(spDay.getTime() - 24 * 60 * 60 * 1000)
    })

    it('keeps blocking an expired quote nobody accepted', async () => {
      const tile = await product('Piso vencido 22h', 1000)
      const quote = await createQuote([{ productId: tile.id, quantity: 1 }], { validUntil: daysFromToday(-1).toISOString() })

      const res = await accept(quote.body.id)

      expect(res.status).toBe(400)
      expect(res.body.code).toBe('QUOTE_EXPIRED')
    })
  })

  it('keeps blocking an expired quote nobody accepted', async () => {
    const tile = await product('Piso vencido', 1000)
    const quote = await createQuote([{ productId: tile.id, quantity: 1 }], { validUntil: daysFromToday(-1).toISOString() })

    const res = await accept(quote.body.id)

    expect(res.status).toBe(400)
    expect(res.body.code).toBe('QUOTE_EXPIRED')
  })

  it('does not let an acceptance of an older version unlock the active one', async () => {
    const tile = await product('Piso versao antiga', 1000)
    const quote = await createQuote([{ productId: tile.id, quantity: 1 }], { validUntil: daysFromToday(5).toISOString() })
    const { versionId: acceptedVersionId } = await shareAndClientAccept(quote.body.id)
    await prisma.quoteDecision.updateMany({ where: { quoteId: quote.body.id }, data: { decidedAt: daysFromToday(-5) } })
    const newer = await prisma.quoteVersion.create({
      data: { quoteId: quote.body.id, version: 99, subtotal: 2000, laborCost: 0, discount: 0, total: 2000 },
    })
    await prisma.quote.update({
      where: { id: quote.body.id },
      data: { activeVersionId: newer.id, validUntil: daysFromToday(-3) },
    })
    expect(acceptedVersionId).not.toBe(newer.id)

    const res = await accept(quote.body.id)

    expect(res.status).toBe(400)
    expect(res.body.code).toBe('QUOTE_EXPIRED')
    expect(await prisma.sale.count({ where: { quoteId: quote.body.id } })).toBe(0)
  })

  it('does not mark a client-accepted quote as EXPIRED when the public link is read later', async () => {
    const tile = await product('Piso leitura', 1000)
    const quote = await createQuote([{ productId: tile.id, quantity: 1 }], { validUntil: daysFromToday(5).toISOString() })
    const { publicToken } = await shareAndClientAccept(quote.body.id)
    await prisma.quote.update({ where: { id: quote.body.id }, data: { validUntil: daysFromToday(-3) } })

    await request(app).get(`/public/quotes/${publicToken}`).set('X-Forwarded-For', '203.0.113.79')

    expect((await prisma.quote.findUnique({ where: { id: quote.body.id } }))!.status).toBe('CLIENT_ACCEPTED')
  })
})
