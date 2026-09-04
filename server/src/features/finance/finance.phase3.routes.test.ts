import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)

const UNIQUE = `p6-finance-${Date.now()}`
const ADMIN_EMAIL = `${UNIQUE}-admin@test.com`
const FINANCE_EMAIL = `${UNIQUE}-finance@test.com`
const OTHER_ADMIN_EMAIL = `${UNIQUE}-other@test.com`

let organizationId: string
let otherOrganizationId: string
let adminToken: string
let financeToken: string
let otherAdminToken: string
let installmentId: string
let saleId: string
let lumpSaleId: string
let overdueInstallmentId: string
let otherInstallmentId: string
let quoteIds: string[] = []
let saleIds: string[] = []
let clientIds: string[] = []

function auth(token: string) {
  return { Authorization: `Bearer ${token}` }
}

beforeAll(async () => {
  const [organization, otherOrganization] = await Promise.all([
    prisma.organization.create({ data: { name: `${UNIQUE} Org` } }),
    prisma.organization.create({ data: { name: `${UNIQUE} Other Org` } }),
  ])
  organizationId = organization.id
  otherOrganizationId = otherOrganization.id

  const passwordHash = await hashPassword('TestPass123!')
  await prisma.user.createMany({
    data: [
      { email: ADMIN_EMAIL, passwordHash, role: 'ADMIN', organizationId },
      { email: FINANCE_EMAIL, passwordHash, role: 'FINANCE', organizationId },
      { email: OTHER_ADMIN_EMAIL, passwordHash, role: 'ADMIN', organizationId: otherOrganizationId },
    ],
  })
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, FINANCE_EMAIL, OTHER_ADMIN_EMAIL] } },
    select: { id: true, email: true, role: true },
  })
  const byEmail = Object.fromEntries(users.map((user) => [user.email, user]))
  adminToken = signAccessToken({ userId: byEmail[ADMIN_EMAIL].id, role: byEmail[ADMIN_EMAIL].role, organizationId, subscriptionStatus: null })
  financeToken = signAccessToken({ userId: byEmail[FINANCE_EMAIL].id, role: byEmail[FINANCE_EMAIL].role, organizationId, subscriptionStatus: null })
  otherAdminToken = signAccessToken({ userId: byEmail[OTHER_ADMIN_EMAIL].id, role: byEmail[OTHER_ADMIN_EMAIL].role, organizationId: otherOrganizationId, subscriptionStatus: null })

  const [client, otherClient] = await Promise.all([
    prisma.client.create({ data: { name: `${UNIQUE} Client`, taxId: `${UNIQUE}-A`, organizationId } }),
    prisma.client.create({ data: { name: `${UNIQUE} Other Client`, taxId: `${UNIQUE}-B`, organizationId: otherOrganizationId } }),
  ])
  clientIds = [client.id, otherClient.id]

  const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
  const [quote, lumpQuote, otherQuote] = await Promise.all([
    prisma.quote.create({ data: { clientId: client.id, organizationId, quoteNumber: 610001, status: 'ACCEPTED' } }),
    prisma.quote.create({ data: { clientId: client.id, organizationId, quoteNumber: 610002, status: 'ACCEPTED' } }),
    prisma.quote.create({ data: { clientId: otherClient.id, organizationId: otherOrganizationId, quoteNumber: 620001, status: 'ACCEPTED' } }),
  ])
  quoteIds = [quote.id, lumpQuote.id, otherQuote.id]

  const [sale, lumpSale, otherSale] = await Promise.all([
    prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'INSTALLMENTS', downPayment: 0, total: 20000 } }),
    prisma.sale.create({ data: { quoteId: lumpQuote.id, paymentType: 'LUMP_SUM', downPayment: 0, total: 5000 } }),
    prisma.sale.create({ data: { quoteId: otherQuote.id, paymentType: 'LUMP_SUM', downPayment: 0, total: 9000 } }),
  ])
  saleIds = [sale.id, lumpSale.id, otherSale.id]
  saleId = sale.id
  lumpSaleId = lumpSale.id

  const [installment, overdueInstallment, otherInstallment] = await Promise.all([
    prisma.installment.create({ data: { saleId: sale.id, dueDate: futureDate, amount: 12000 } }),
    prisma.installment.create({ data: { saleId: sale.id, dueDate: new Date('2020-01-01T00:00:00.000Z'), amount: 8000 } }),
    prisma.installment.create({ data: { saleId: otherSale.id, dueDate: futureDate, amount: 9000 } }),
  ])
  installmentId = installment.id
  overdueInstallmentId = overdueInstallment.id
  otherInstallmentId = otherInstallment.id
})

afterAll(async () => {
  await prisma.cashTransaction.deleteMany({ where: { organizationId: { in: [organizationId, otherOrganizationId] } } })
  await prisma.salePayment.deleteMany({ where: { organizationId: { in: [organizationId, otherOrganizationId] } } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [organizationId, otherOrganizationId] } } })
  await prisma.installment.deleteMany({ where: { saleId: { in: saleIds } } })
  await prisma.sale.deleteMany({ where: { id: { in: saleIds } } })
  await prisma.quote.deleteMany({ where: { id: { in: quoteIds } } })
  await prisma.client.deleteMany({ where: { id: { in: clientIds } } })
  await prisma.user.deleteMany({ where: { email: { in: [ADMIN_EMAIL, FINANCE_EMAIL, OTHER_ADMIN_EMAIL] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [organizationId, otherOrganizationId] } } })
  await prisma.$disconnect()
})

describe('Fase 3 — recebimentos e trilha financeira', () => {
  it('requires an idempotency key for a new installment payment', async () => {
    const response = await request(app)
      .post(`/finance/installments/${installmentId}/payments`)
      .set(auth(financeToken))
      .send({ amount: 5000 })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED')
  })

  it('records a partial installment payment and its automatic cash entry', async () => {
    const response = await request(app)
      .post(`/finance/installments/${installmentId}/payments`)
      .set(auth(financeToken))
      .set('Idempotency-Key', `${UNIQUE}-partial-1`)
      .send({ amount: 5000, method: 'PIX', note: 'Primeira parte' })

    expect(response.status).toBe(201)
    expect(response.body.replayed).toBe(false)
    expect(response.body.payment.amount).toBe(5000)
    expect(response.body.installment).toEqual(expect.objectContaining({ amount: 12000, paidAmount: 5000, remainingAmount: 7000, status: 'PENDING' }))
    expect(response.body.sale).toEqual(expect.objectContaining({ id: saleId, total: 20000, paidAmount: 5000, remainingAmount: 15000 }))

    const cashEntries = await prisma.cashTransaction.findMany({ where: { salePaymentId: response.body.payment.id } })
    expect(cashEntries).toHaveLength(1)
    expect(cashEntries[0]).toEqual(expect.objectContaining({ organizationId, type: 'INCOME', amount: 5000, origin: 'SALE_PAYMENT' }))
  })

  it('replays the same idempotent payment without duplicating ledger entries', async () => {
    const response = await request(app)
      .post(`/finance/installments/${installmentId}/payments`)
      .set(auth(financeToken))
      .set('Idempotency-Key', `${UNIQUE}-partial-1`)
      .send({ amount: 5000, method: 'PIX', note: 'Primeira parte' })

    expect(response.status).toBe(200)
    expect(response.body.replayed).toBe(true)
    expect(await prisma.salePayment.count({ where: { organizationId, installmentId } })).toBe(1)
    expect(await prisma.cashTransaction.count({ where: { organizationId, salePayment: { installmentId } } })).toBe(1)
  })

  it('completes the installment, rejects overpayment, and keeps derived overdue status', async () => {
    const completeResponse = await request(app)
      .post(`/finance/installments/${installmentId}/payments`)
      .set(auth(adminToken))
      .set('Idempotency-Key', `${UNIQUE}-partial-2`)
      .send({ amount: 7000, paidAt: '2026-09-03T14:00:00.000Z', method: 'TRANSFER' })

    expect(completeResponse.status).toBe(201)
    expect(completeResponse.body.installment).toEqual(expect.objectContaining({ paidAmount: 12000, remainingAmount: 0, status: 'PAID' }))

    const overpaymentResponse = await request(app)
      .post(`/finance/installments/${overdueInstallmentId}/payments`)
      .set(auth(adminToken))
      .set('Idempotency-Key', `${UNIQUE}-overpayment`)
      .send({ amount: 8001 })
    expect(overpaymentResponse.status).toBe(400)
    expect(overpaymentResponse.body.code).toBe('PAYMENT_TOO_LARGE')

    const receivables = await request(app)
      .get('/finance/receivables?status=OVERDUE')
      .set(auth(financeToken))
    expect(receivables.status).toBe(200)
    expect(receivables.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: overdueInstallmentId, remainingAmount: 8000, status: 'OVERDUE' }),
    ]))
    expect(receivables.body.some((row: { id: string }) => row.id === installmentId)).toBe(false)
  })

  it('does not use a sale-level payment to bypass installment allocation', async () => {
    const response = await request(app)
      .post(`/finance/sales/${saleId}/payments`)
      .set(auth(financeToken))
      .set('Idempotency-Key', `${UNIQUE}-wrong-allocation`)
      .send({ amount: 1 })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('ALREADY_PAID')
  })

  it('serializes concurrent sale-level payments with one idempotent ledger row', async () => {
    const responses = await Promise.all([
      request(app)
        .post(`/finance/sales/${lumpSaleId}/payments`)
        .set(auth(financeToken))
        .set('Idempotency-Key', `${UNIQUE}-sale-payment`)
        .send({ amount: 2000, method: 'PIX' }),
      request(app)
        .post(`/finance/sales/${lumpSaleId}/payments`)
        .set(auth(financeToken))
        .set('Idempotency-Key', `${UNIQUE}-sale-payment`)
        .send({ amount: 2000, method: 'PIX' }),
    ])

    expect(responses.map((response) => response.status).sort()).toEqual([200, 201])
    expect(await prisma.salePayment.count({ where: { organizationId, saleId: lumpSaleId } })).toBe(1)
    expect(await prisma.cashTransaction.count({ where: { organizationId, salePayment: { saleId: lumpSaleId } } })).toBe(1)
  })

  it('prevents concurrent sale and installment payments from exceeding the sale total', async () => {
    const raceQuote = await prisma.quote.create({
      data: { clientId: clientIds[0], organizationId, quoteNumber: 610003, status: 'ACCEPTED' },
    })
    const raceSale = await prisma.sale.create({
      data: { quoteId: raceQuote.id, paymentType: 'INSTALLMENTS', downPayment: 0, total: 5000 },
    })
    const raceInstallment = await prisma.installment.create({
      data: { saleId: raceSale.id, dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), amount: 5000 },
    })

    const responses = await Promise.all([
      request(app)
        .post(`/finance/sales/${raceSale.id}/payments`)
        .set(auth(financeToken))
        .set('Idempotency-Key', `${UNIQUE}-race-sale`)
        .send({ amount: 5000 }),
      request(app)
        .post(`/finance/installments/${raceInstallment.id}/payments`)
        .set(auth(financeToken))
        .set('Idempotency-Key', `${UNIQUE}-race-installment`)
        .send({ amount: 5000 }),
    ])

    expect(responses.map((response) => response.status).sort()).toEqual([201, 400])
    expect(await prisma.salePayment.count({ where: { organizationId, saleId: raceSale.id } })).toBe(1)
    expect(await prisma.cashTransaction.count({ where: { organizationId, salePayment: { saleId: raceSale.id } } })).toBe(1)
    expect((await prisma.sale.findUnique({ where: { id: raceSale.id } }))?.paidAmount).toBe(5000)

    await prisma.installment.delete({ where: { id: raceInstallment.id } })
    await prisma.sale.delete({ where: { id: raceSale.id } })
    await prisma.quote.delete({ where: { id: raceQuote.id } })
  })

  it('keeps receivables and audit records tenant-scoped', async () => {
    const own = await request(app).get('/finance/receivables?status=ALL').set(auth(financeToken))
    expect(own.status).toBe(200)
    expect(own.body.some((row: { id: string }) => row.id === otherInstallmentId)).toBe(false)
    expect(own.body.some((row: { clientName: string }) => row.clientName.includes('Other Client'))).toBe(false)

    const other = await request(app).get('/finance/receivables?status=ALL').set(auth(otherAdminToken))
    expect(other.status).toBe(200)
    expect(other.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: otherInstallmentId })]))

    const named = await request(app)
      .get(`/finance/receivables?status=ALL&clientName=${encodeURIComponent(`${UNIQUE} Client`)}`)
      .set(auth(financeToken))
    expect(named.status).toBe(200)
    expect(named.body.length).toBeGreaterThan(0)
    expect(named.body.every((row: { clientName: string }) => row.clientName === `${UNIQUE} Client`)).toBe(true)

    const audit = await request(app).get('/finance/audit?limit=50').set(auth(financeToken))
    expect(audit.status).toBe(200)
    expect(audit.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'SALE_PAYMENT_RECORDED', entityType: 'SalePayment' }),
    ]))
    expect(audit.body.some((event: { metadata?: { otherOrganizationId?: string } }) => event.metadata?.otherOrganizationId)).toBe(false)
  })

  it('exposes reconciled summary metrics based on the ledger', async () => {
    const now = new Date()
    const response = await request(app)
      .get(`/finance/summary?month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}`)
      .set(auth(financeToken))

    expect(response.status).toBe(200)
    expect(response.body.metrics).toEqual(expect.objectContaining({
      sold: 25000,
      received: 14000,
      toReceive: 11000,
      receivable: 11000,
      overdue: 8000,
      expensesProjected: 0,
      expensesRealized: 0,
      estimatedProfit: 25000,
    }))
    expect(response.body.metrics.paidThisMonth).toBeGreaterThanOrEqual(7000)
  })

  it('does not include overdue balance when the summary is filtered to paid items', async () => {
    const now = new Date()
    const response = await request(app)
      .get(`/finance/summary?month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}&status=PAID`)
      .set(auth(financeToken))

    expect(response.status).toBe(200)
    expect(response.body.metrics.overdue).toBe(0)
  })

  it('projects recurring expenses across a multi-month summary range without duplicating logs', async () => {
    const now = new Date()
    const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const lastDayOfNextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0))
    const toDate = lastDayOfNextMonth.toISOString().slice(0, 10)
    const expense = await prisma.expense.create({
      data: { name: `${UNIQUE} Multi-month expense`, amount: 1234, dueDay: 10, organizationId },
    })

    try {
      const response = await request(app)
        .get(`/finance/summary?month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}&from=${firstMonth.toISOString().slice(0, 10)}&to=${toDate}`)
        .set(auth(financeToken))

      expect(response.status).toBe(200)
      expect(response.body.metrics.expensesProjected).toBe(2468)
      expect(response.body.expenseLogs.filter((log: { expenseName: string }) => log.expenseName === `${UNIQUE} Multi-month expense`)).toHaveLength(2)

      await request(app)
        .get(`/finance/summary?month=${now.getUTCMonth() + 1}&year=${now.getUTCFullYear()}&from=${firstMonth.toISOString().slice(0, 10)}&to=${toDate}`)
        .set(auth(financeToken))
      expect(await prisma.expenseLog.count({ where: { expenseId: expense.id } })).toBe(2)
    } finally {
      await prisma.expenseLog.deleteMany({ where: { expenseId: expense.id } })
      await prisma.expense.delete({ where: { id: expense.id } })
    }
  })
})
