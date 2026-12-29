import { readFileSync } from 'fs'
import { join } from 'path'
import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { hardDeleteQuote } from '../quotes/quotes.service'
import { businessDay } from '../../lib/business-date'

// Future dates derived from today (São Paulo), so the test never expires on the calendar.
const businessDaysFromToday = (days: number) => new Date(businessDay().getTime() + days * 86_400_000).toISOString().slice(0, 10)

jest.setTimeout(30000)
let org: string, other: string, work: string, sale: string, stage: string
let admin: string, finance: string, sales: string, stranger: string
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
beforeAll(async () => {
  await prisma.rateLimitBucket.deleteMany({ where: { bucket: { in: ['public-read', 'public-decision'] } } })
  org = (await prisma.organization.create({ data: { name: 'Commercial integration' } })).id
  other = (await prisma.organization.create({ data: { name: 'Other commercial' } })).id
  const tokens = []
  for (const [role, organizationId] of [['ADMIN', org], ['FINANCE', org], ['SALES', org], ['ADMIN', other]] as const) {
    const user = await prisma.user.create({ data: { email: `${role}-${organizationId}@commercial.test`, passwordHash: 'unused', role, organizationId } })
    tokens.push(signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null }))
  }
  ;[admin, finance, sales, stranger] = tokens
  const client = await prisma.client.create({ data: { name: 'Commercial client', organizationId: org, taxId: org } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 999, status: 'ACCEPTED' } })
  sale = (await prisma.sale.create({ data: { quoteId: quote.id, total: 100000, paymentType: 'LUMP_SUM' } })).id
  work = (await prisma.work.create({ data: { organizationId: org, saleId: sale, name: 'Reforma teste', plannedEndAt: new Date('2027-01-01') } })).id
  stage = (await prisma.workStage.create({ data: { workId: work, name: 'Pintura', order: 0 } })).id
})
afterAll(async () => {
  const organizationIds = [org, other]
  await prisma.cashTransaction.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: { in: organizationIds } } } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: { in: organizationIds } } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: organizationIds } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})

test('cost forecast groups budgets and commitments without double counting; payment and cancellation are idempotent', async () => {
  const budget = await request(app).post(`/works/${work}/budget`).set(auth(admin)).send({ lines: [{ description: 'Pintura', amount: 30000, stageId: stage }], requestKey: 'budget-1' })
  expect(budget.status).toBe(201)
  const input = { description: 'Tinta', category: 'Material', amount: 10000, stageId: stage, requestKey: 'cost-1' }
  const cost = await request(app).post(`/works/${work}/costs`).set(auth(sales)).send(input)
  expect(cost.status).toBe(201)
  expect((await request(app).post(`/works/${work}/costs`).set(auth(sales)).send(input)).body.id).toBe(cost.body.id)
  expect((await request(app).post(`/works/${work}/costs/${cost.body.id}/pay`).set(auth(sales)).send({})).status).toBe(403)
  const payments = await Promise.all([1, 2].map(() => request(app).post(`/works/${work}/costs/${cost.body.id}/pay`).set(auth(finance)).send({})))
  expect(payments.map(r => r.status)).toEqual([200, 200])
  expect(await prisma.cashTransaction.count({ where: { organizationId: org, origin: 'WORK_COST' } })).toBe(1)
  const summary = await request(app).get(`/works/${work}/costs`).set(auth(finance))
  expect(summary.body.summary).toMatchObject({ revenue: 100000, budget: 30000, paid: 10000, committed: 0, forecast: 30000, margin: 70000 })
  // A paid cost cannot be cancelled silently: the cash book keeps the outflow until it is reversed.
  const blocked = await request(app).post(`/works/${work}/costs/${cost.body.id}/cancel`).set(auth(finance)).send({})
  expect(blocked.status).toBe(409)
  expect(blocked.body.code).toBe('COST_HAS_PAYMENTS')
  expect(await prisma.cashTransaction.count({ where: { organizationId: org, origin: 'WORK_COST' } })).toBe(1)
  const paymentId = summary.body.costs.find((row: { id: string }) => row.id === cost.body.id).payments[0].id
  await request(app).delete(`/works/${work}/costs/${cost.body.id}/payments/${paymentId}`).set(auth(finance)).expect(200)
  await request(app).post(`/works/${work}/costs/${cost.body.id}/cancel`).set(auth(finance)).send({}).expect(200)
  expect(await prisma.cashTransaction.count({ where: { organizationId: org, origin: 'WORK_COST' } })).toBe(0)
})

test('tenant boundaries and atomic import reject invalid references and conflicting replays', async () => {
  await request(app).get(`/works/${work}/costs`).set(auth(stranger)).expect(404)
  await request(app).post(`/works/${work}/costs`).set(auth(admin)).send({ description: 'Invalid', category: 'Material', amount: 100, stageId: 'foreign-stage', requestKey: 'bad' }).expect(400)
  await request(app).post(`/works/${work}/budget`).set(auth(finance)).send({ lines: [], requestKey: 'bad' }).expect(403)
  const count = await prisma.workBudgetLine.count({ where: { workId: work } })
  await request(app).post(`/works/${work}/budget`).set(auth(admin)).send({ lines: [{ description: 'Valid', amount: 100 }, { description: 'Invalid', amount: 100, stageId: 'missing' }], requestKey: 'atomic' }).expect(400)
  expect(await prisma.workBudgetLine.count({ where: { workId: work } })).toBe(count)
  await request(app).post(`/works/${work}/budget`).set(auth(admin)).send({ lines: [{ description: 'Changed', amount: 100 }], requestKey: 'budget-1' }).expect(409)
})

test('public change-order acceptance is atomic, immutable and preserves the original receivable', async () => {
  const created = await request(app).post(`/works/${work}/change-orders`).set(auth(sales)).send({ title: 'Pintura extra', scope: 'Pintar Ã¡rea externa', amount: 20000, additionalDays: 3, dueDate: businessDaysFromToday(60), validUntil: businessDaysFromToday(30) })
  expect(created.status).toBe(201)
  const id = created.body.id
  await request(app).post(`/works/${work}/change-orders/${id}/share`).set(auth(stranger)).expect(404)
  const shared = await request(app).post(`/works/${work}/change-orders/${id}/share`).set(auth(sales)).send({})
  expect(shared.status).toBe(200)
  const token = shared.body.token
  const publicView = await request(app).get(`/public/change-orders/${token}`).expect(200)
  expect(publicView.body.snapshot.title).toBe('Pintura extra')
  expect(publicView.body.tokenHash).toBeUndefined()
  await request(app).post(`/public/change-orders/${token}/decision`).send({ decision: 'ACCEPTED', name: 'Cliente', consent: false }).expect(400)
  const accepted = await Promise.all([1, 2].map(() => request(app).post(`/public/change-orders/${token}/decision`).send({ decision: 'ACCEPTED', name: 'Cliente', consent: true })))
  expect(accepted.map(r => r.status)).toEqual([200, 200])
  expect(await prisma.sale.findUnique({ where: { id: sale } })).toMatchObject({ total: 120000, downPayment: 100000 })
  expect(await prisma.installment.count({ where: { saleId: sale } })).toBe(1)
  expect((await prisma.work.findUnique({ where: { id: work } }))!.plannedEndAt!.toISOString()).toBe('2027-01-04T00:00:00.000Z')
  await request(app).post(`/public/change-orders/${token}/decision`).send({ decision: 'REJECTED', name: 'Cliente', consent: true }).expect(409)
  await request(app).post(`/works/${work}/change-orders/${id}/cancel`).set(auth(admin)).expect(409)
})

test('detailed cost accepts two partial payments and mirrors each payment in cash book', async () => {
  const created = await request(app).post(`/works/${work}/costs`).set(auth(admin)).send({
    description: 'Assentamento de piso',
    category: 'Serviço',
    amount: 15000,
    supplierName: 'Pisos Silva',
    quantity: 10.5,
    unit: 'm²',
    unitAmount: 1429,
    incurredAt: '2026-09-03',
    requestKey: 'cost-partial-1',
  })
  expect(created.status).toBe(201)
  expect(created.body).toMatchObject({ supplierName: 'Pisos Silva', quantity: '10.5', unit: 'm²', unitAmount: 1429 })

  const first = await request(app).post(`/works/${work}/costs/${created.body.id}/payments`).set(auth(finance)).send({ amount: 5000, paidAt: '2026-09-04', requestKey: 'partial-1' })
  expect(first.status).toBe(201)
  const second = await request(app).post(`/works/${work}/costs/${created.body.id}/payments`).set(auth(finance)).send({ amount: 10000, paidAt: '2026-09-05', requestKey: 'partial-2' })
  expect(second.status).toBe(201)
  expect((await request(app).post(`/works/${work}/costs/${created.body.id}/payments`).set(auth(finance)).send({ amount: 10000, paidAt: '2026-09-05', requestKey: 'partial-2' })).body.id).toBe(second.body.id)
  await request(app).post(`/works/${work}/costs/${created.body.id}/payments`).set(auth(finance)).send({ amount: 1, requestKey: 'partial-over' }).expect(409)

  const costs = await request(app).get(`/works/${work}/costs`).set(auth(finance)).expect(200)
  const cost = costs.body.costs.find((row: { id: string }) => row.id === created.body.id)
  expect(cost).toMatchObject({ status: 'PAID', paidAmount: 15000, remainingAmount: 0 })
  expect(cost.payments).toHaveLength(2)
  expect(await prisma.cashTransaction.count({ where: { organizationId: org, workCostId: created.body.id } })).toBe(2)

  await request(app).delete(`/works/${work}/costs/${created.body.id}/payments/${first.body.id}`).set(auth(finance)).expect(200)
  const afterRefund = await request(app).get(`/works/${work}/costs`).set(auth(finance)).expect(200)
  expect(afterRefund.body.costs.find((row: { id: string }) => row.id === created.body.id)).toMatchObject({ status: 'COMMITTED', paidAmount: 10000, remainingAmount: 5000 })
})

test('versions the cost budget and only creates an immutable closing snapshot after reconciliation', async () => {
  const closingWork = await prisma.work.create({ data: { organizationId: org, name: 'Obra para fechamento', status: 'COMPLETED' } })
  const receipt = await prisma.workFile.create({ data: { organizationId: org, workId: closingWork.id, originalName: 'nota.pdf', storagePublicId: 'test/nota', storageResourceType: 'raw', mimeType: 'application/pdf', sizeBytes: 100, category: 'RECEIPT' } })

  await request(app).post(`/works/${closingWork.id}/budget`).set(auth(admin)).send({ lines: [{ description: 'Base', amount: 20000 }], requestKey: 'closing-budget-base' }).expect(201)
  const base = await request(app).post(`/works/${closingWork.id}/budget/revisions`).set(auth(admin)).send({ note: 'Orçamento inicial', requestKey: 'revision-base' })
  expect(base.status).toBe(201)
  expect(base.body).toMatchObject({ version: 1, total: 20000, note: 'Orçamento inicial' })
  await request(app).post(`/works/${closingWork.id}/budget`).set(auth(admin)).send({ lines: [{ description: 'Acréscimo', amount: 5000 }], requestKey: 'closing-budget-extra' }).expect(201)
  const revised = await request(app).post(`/works/${closingWork.id}/budget/revisions`).set(auth(sales)).send({ note: 'Escopo ampliado', requestKey: 'revision-extra' })
  expect(revised.body).toMatchObject({ version: 2, total: 25000 })

  const cost = await request(app).post(`/works/${closingWork.id}/costs`).set(auth(admin)).send({ description: 'Execução', category: 'Serviço', amount: 15000, requestKey: 'closing-cost' })
  const pending = await request(app).get(`/works/${closingWork.id}/closing-check`).set(auth(finance)).expect(200)
  expect(pending.body.blockers.map((item: { code: string }) => item.code)).toEqual(['PENDING_PAYMENT', 'MISSING_RECEIPT'])
  await request(app).post(`/works/${closingWork.id}/costs/${cost.body.id}/pay`).set(auth(finance)).send({}).expect(200)
  await prisma.workCost.update({ where: { id: cost.body.id }, data: { receiptFileId: receipt.id } })

  const closure = await request(app).post(`/works/${closingWork.id}/financial-closures`).set(auth(finance)).send({ requestKey: 'closure-1' })
  expect(closure.status).toBe(201)
  expect(closure.body.snapshot).toMatchObject({ baselineBudget: 20000, currentBudget: 25000, summary: { paid: 15000, committed: 0 } })
  const afterClosing = { lines: [{ description: 'Após fechamento', amount: 1000 }], requestKey: 'after-closing' }
  const locked = await request(app).post(`/works/${closingWork.id}/budget`).set(auth(admin)).send(afterClosing)
  expect(locked.status).toBe(409)
  expect(locked.body.code).toBe('WORK_FINANCIALLY_CLOSED')
  await request(app).post(`/works/${closingWork.id}/costs/${cost.body.id}/cancel`).set(auth(finance)).send({}).expect(409)
  await request(app).post(`/works/${closingWork.id}/financial-closures`).set(auth(finance)).send({ requestKey: 'closure-2' }).expect(409)
  await request(app).post(`/works/${closingWork.id}/financial-closures/reopen`).set(auth(sales)).expect(403)

  const reopened = await request(app).post(`/works/${closingWork.id}/financial-closures/reopen`).set(auth(finance))
  expect(reopened.status).toBe(200)
  expect(reopened.body.reopenedAt).toEqual(expect.any(String))
  await request(app).post(`/works/${closingWork.id}/financial-closures/reopen`).set(auth(finance)).expect(409)
  expect(await prisma.auditEvent.count({ where: { entityId: closingWork.id, action: 'WORK_FINANCIAL_CLOSURE_REOPENED' } })).toBe(1)
  await request(app).post(`/works/${closingWork.id}/budget`).set(auth(admin)).send(afterClosing).expect(201)

  const closures = await request(app).get(`/works/${closingWork.id}/financial-closures`).set(auth(finance)).expect(200)
  expect(closures.body[0].snapshot.currentBudget).toBe(25000)
  const second = await request(app).post(`/works/${closingWork.id}/financial-closures`).set(auth(finance)).send({ requestKey: 'closure-2' })
  expect(second.status).toBe(201)
  expect(second.body.snapshot.currentBudget).toBe(26000)
})

test('links an independent work to an accepted sale without creating a duplicate work', async () => {
  const client = await prisma.client.create({ data: { name: 'Cliente posterior', organizationId: org, taxId: `later-${org}` } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 1001, status: 'ACCEPTED' } })
  const availableSale = await prisma.sale.create({ data: { quoteId: quote.id, total: 45000, paymentType: 'LUMP_SUM' } })
  const automaticWork = await prisma.work.create({ data: { organizationId: org, saleId: availableSale.id, clientId: client.id, name: 'Obra criada no aceite' } })
  const independent = await prisma.work.create({ data: { organizationId: org, name: 'Obra iniciada sem orçamento' } })

  const options = await request(app).get('/works/linkable-sales').set(auth(sales)).expect(200)
  expect(options.body).toContainEqual(expect.objectContaining({ id: availableSale.id, quoteNumber: 1001, clientName: 'Cliente posterior' }))
  const linked = await request(app).post(`/works/${independent.id}/link-sale`).set(auth(sales)).send({ saleId: availableSale.id })
  expect(linked.status).toBe(200)
  expect(linked.body).toMatchObject({ saleId: availableSale.id, clientId: client.id })
  expect(await prisma.work.count({ where: { saleId: availableSale.id } })).toBe(1)
  expect(await prisma.work.findUnique({ where: { id: automaticWork.id } })).toBeNull()
  await request(app).post(`/works/${independent.id}/link-sale`).set(auth(sales)).send({ saleId: sale }).expect(409)

  const foreignQuote = await prisma.quote.create({ data: { organizationId: other, clientId: (await prisma.client.create({ data: { name: 'Foreign', organizationId: other, taxId: `foreign-${other}` } })).id, quoteNumber: 1002, status: 'ACCEPTED' } })
  const foreignSale = await prisma.sale.create({ data: { quoteId: foreignQuote.id, total: 1000, paymentType: 'LUMP_SUM' } })
  const another = await prisma.work.create({ data: { organizationId: org, name: 'Outra independente' } })
  await request(app).post(`/works/${another.id}/link-sale`).set(auth(admin)).send({ saleId: foreignSale.id }).expect(404)
})

test('quote deletion restores the recorded stock outflow and preserves work financial evidence', async () => {
  const currentSale = await prisma.sale.findUniqueOrThrow({ where: { id: sale }, include: { quote: true } })
  await expect(hardDeleteQuote(currentSale.quoteId, org)).rejects.toMatchObject({ code: 'WORK_HAS_RECORDS' })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: currentSale.quote.clientId, quoteNumber: 1000, status: 'ACCEPTED' } })
  const product = await prisma.product.create({ data: { organizationId: org, name: 'Original stock', basePrice: 100, markupPercent: 0, finalPrice: 100, stockQty: 0 } })
  await prisma.stockMovement.create({ data: { productId: product.id, type: 'OUTFLOW', quantity: 5, reason: `Aprovação do orçamento ${quote.id}`, quoteId: quote.id } })
  await expect(hardDeleteQuote(quote.id, org)).resolves.toBe(true)
  expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stockQty).toBe(5)
  await prisma.stockMovement.deleteMany({ where: { productId: product.id } })
  await prisma.product.delete({ where: { id: product.id } })
})

test('legacy outflows (no quoteId) are linked by the migration backfill and restored on quote deletion', async () => {
  const currentSale = await prisma.sale.findUniqueOrThrow({ where: { id: sale }, include: { quote: true } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: currentSale.quote.clientId, quoteNumber: 1001, status: 'ACCEPTED' } })
  const product = await prisma.product.create({ data: { organizationId: org, name: 'Legacy stock', basePrice: 100, markupPercent: 0, finalPrice: 100, stockQty: 0 } })
  // Linha gravada pelo código antigo: só o texto do reason identifica o orçamento.
  const legacy = await prisma.stockMovement.create({ data: { productId: product.id, type: 'OUTFLOW', quantity: 3, reason: `Aprovação do orçamento ${quote.id}` } })
  const unrelated = await prisma.stockMovement.create({ data: { productId: product.id, type: 'INFLOW', quantity: 1, reason: `Aprovação do orçamento ${quote.id}` } })

  const migration = readFileSync(join(__dirname, '../../prisma/migrations/20261228130000_stock_movement_quote_id/migration.sql'), 'utf8')
  const backfill = migration.slice(migration.indexOf('UPDATE "StockMovement"'))
  await prisma.$executeRawUnsafe(backfill)
  await prisma.$executeRawUnsafe(backfill) // idempotente

  expect((await prisma.stockMovement.findUniqueOrThrow({ where: { id: legacy.id } })).quoteId).toBe(quote.id)
  expect((await prisma.stockMovement.findUniqueOrThrow({ where: { id: unrelated.id } })).quoteId).toBeNull()
  await expect(hardDeleteQuote(quote.id, org)).resolves.toBe(true)
  expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stockQty).toBe(3)
  await prisma.stockMovement.deleteMany({ where: { productId: product.id } })
  await prisma.product.delete({ where: { id: product.id } })
})
