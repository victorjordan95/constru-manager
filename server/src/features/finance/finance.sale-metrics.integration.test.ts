import { prisma } from '../../lib/prisma'
import { businessDay } from '../../lib/business-date'
import { getInstallmentStatus, sumSaleMetrics } from './finance.service'

jest.setTimeout(60000)

// Regressão: as métricas de vendas do resumo agora são somadas no SQL.
// Este teste roda a implementação antiga (em memória, copiada abaixo) e a nova
// sobre os mesmos dados e exige valores idênticos em todas as combinações de filtro.
const UNIQUE = `salemetrics-${Date.now()}`
let organizationId: string
let otherOrgId: string
let clientA: string
let clientB: string

type Filters = { clientId?: string; status?: 'OPEN' | 'PAID' | 'OVERDUE' | 'ALL'; from?: Date; to?: Date }

const DAY = 24 * 60 * 60 * 1000
const today = businessDay(new Date())
const daysFromToday = (n: number) => new Date(today.getTime() + n * DAY)

// Cópia fiel do cálculo antigo de getFinanceSummary (antes deste PR).
async function legacyMetrics(orgId: string, filters: Filters, periodStart: Date, periodEnd: Date) {
  const now = new Date()
  const remaining = (amount: number, paid: number) => Math.max(amount - paid, 0)
  const [salesForMetrics, allInstallments, paymentsThisMonth] = await Promise.all([
    prisma.sale.findMany({
      where: { quote: { organizationId: orgId, ...(filters.clientId ? { clientId: filters.clientId } : {}) } },
      select: { id: true, total: true, paidAmount: true, createdAt: true, installments: { select: { amount: true, paidAmount: true, dueDate: true } } },
    }),
    prisma.installment.findMany({
      where: { sale: { quote: { organizationId: orgId, ...(filters.clientId ? { clientId: filters.clientId } : {}) } } },
      select: { saleId: true, amount: true, paidAmount: true, dueDate: true },
    }),
    prisma.salePayment.findMany({
      where: { organizationId: orgId, paidAt: { gte: periodStart, lt: periodEnd } },
      select: { saleId: true, amount: true },
    }),
  ])
  const salesInScope = salesForMetrics.filter((sale) => {
    if (!filters.from && !filters.to) return true
    return businessDay(sale.createdAt) >= periodStart && businessDay(sale.createdAt) < periodEnd
  })
  const filteredSales = salesInScope.filter((sale) => {
    if (!filters.status || filters.status === 'ALL') return true
    if (filters.status === 'PAID') return sale.paidAmount >= sale.total
    if (filters.status === 'OPEN') return sale.paidAmount < sale.total
    return sale.installments.some((i) => getInstallmentStatus(i.amount, i.paidAmount, i.dueDate, now) === 'OVERDUE')
  })
  const ids = new Set(filteredSales.map((s) => s.id))
  return {
    receivable: filteredSales.reduce((sum, s) => sum + remaining(s.total, s.paidAmount), 0),
    sold: filteredSales.filter((s) => businessDay(s.createdAt) >= periodStart && businessDay(s.createdAt) < periodEnd).reduce((sum, s) => sum + s.total, 0),
    overdue: allInstallments
      .filter((i) => {
        const status = getInstallmentStatus(i.amount, i.paidAmount, i.dueDate, now)
        const inPeriod = !filters.from && !filters.to ? true : i.dueDate >= periodStart && i.dueDate < periodEnd
        return ids.has(i.saleId) && inPeriod && status === 'OVERDUE'
      })
      .reduce((sum, i) => sum + remaining(i.amount, i.paidAmount), 0),
    paidThisMonth: paymentsThisMonth.filter((p) => ids.has(p.saleId)).reduce((sum, p) => sum + p.amount, 0),
  }
}

async function makeSale(orgId: string, clientId: string, n: number, opts: {
  total: number; paid: number; createdAt: Date; installments?: Array<{ dueInDays: number; amount: number; paid: number }>; payments?: Array<{ amount: number; paidAt: Date }>
}) {
  const quote = await prisma.quote.create({ data: { clientId, organizationId: orgId, quoteNumber: 820000 + n, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({
    data: {
      quoteId: quote.id,
      paymentType: opts.installments?.length ? 'INSTALLMENTS' : 'LUMP_SUM',
      total: opts.total,
      paidAmount: opts.paid,
      createdAt: opts.createdAt,
      installments: opts.installments?.length
        ? { create: opts.installments.map((i) => ({ dueDate: daysFromToday(i.dueInDays), amount: i.amount, paidAmount: i.paid })) }
        : undefined,
    },
  })
  for (const p of opts.payments ?? []) {
    await prisma.salePayment.create({ data: { organizationId: orgId, saleId: sale.id, amount: p.amount, paidAt: p.paidAt } })
  }
}

beforeAll(async () => {
  organizationId = (await prisma.organization.create({ data: { name: `${UNIQUE} Org` } })).id
  otherOrgId = (await prisma.organization.create({ data: { name: `${UNIQUE} Other` } })).id
  clientA = (await prisma.client.create({ data: { name: `${UNIQUE} A`, taxId: `${UNIQUE}-A`, organizationId } })).id
  clientB = (await prisma.client.create({ data: { name: `${UNIQUE} B`, taxId: `${UNIQUE}-B`, organizationId } })).id
  const otherClient = (await prisma.client.create({ data: { name: `${UNIQUE} X`, taxId: `${UNIQUE}-X`, organizationId: otherOrgId } })).id

  // Mistura: quitada, aberta sem parcela, parcelada com atraso (inclusive vencendo hoje e ontem),
  // parcial, de meses diferentes, e pagamentos dentro e fora do período.
  await makeSale(organizationId, clientA, 1, { total: 10000, paid: 10000, createdAt: daysFromToday(-2), payments: [{ amount: 10000, paidAt: daysFromToday(-1) }] })
  await makeSale(organizationId, clientA, 2, { total: 5000, paid: 0, createdAt: daysFromToday(-40) })
  await makeSale(organizationId, clientB, 3, {
    total: 9000, paid: 2500, createdAt: daysFromToday(-35),
    installments: [
      { dueInDays: -30, amount: 3000, paid: 2500 },
      { dueInDays: -1, amount: 3000, paid: 0 },
      { dueInDays: 0, amount: 3000, paid: 0 },
    ],
    payments: [{ amount: 2500, paidAt: daysFromToday(-30) }],
  })
  await makeSale(organizationId, clientB, 4, {
    total: 7000, paid: 7000, createdAt: daysFromToday(-3),
    installments: [{ dueInDays: -2, amount: 3500, paid: 3500 }, { dueInDays: 25, amount: 3500, paid: 3500 }],
    payments: [{ amount: 3500, paidAt: daysFromToday(-2) }, { amount: 3500, paidAt: daysFromToday(0) }],
  })
  await makeSale(organizationId, clientA, 5, {
    total: 12345, paid: 345, createdAt: daysFromToday(-1),
    installments: [{ dueInDays: -5, amount: 6000, paid: 345 }, { dueInDays: 30, amount: 6345, paid: 0 }],
    payments: [{ amount: 345, paidAt: daysFromToday(-1) }],
  })
  // Outra organização: não pode entrar em nenhuma soma.
  await makeSale(otherOrgId, otherClient, 6, {
    total: 99999, paid: 0, createdAt: daysFromToday(-1),
    installments: [{ dueInDays: -3, amount: 99999, paid: 0 }],
    payments: [{ amount: 1, paidAt: daysFromToday(-1) }],
  })
})

afterAll(async () => {
  for (const orgId of [organizationId, otherOrgId]) {
    await prisma.salePayment.deleteMany({ where: { organizationId: orgId } })
    await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: orgId } } } })
    await prisma.sale.deleteMany({ where: { quote: { organizationId: orgId } } })
    await prisma.quote.deleteMany({ where: { organizationId: orgId } })
    await prisma.client.deleteMany({ where: { organizationId: orgId } })
    await prisma.organization.delete({ where: { id: orgId } })
  }
  await prisma.$disconnect()
})

describe('sumSaleMetrics (SQL) == cálculo antigo em memória', () => {
  const statuses: Filters['status'][] = [undefined, 'ALL', 'OPEN', 'PAID', 'OVERDUE']
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1))
  const periods: Array<{ label: string; from?: Date; to?: Date }> = [
    { label: 'mês atual sem from/to' },
    { label: 'from/to últimos 10 dias', from: daysFromToday(-10), to: daysFromToday(0) },
    { label: 'from/to 60 dias atrás até daqui 60', from: daysFromToday(-60), to: daysFromToday(60) },
    { label: 'só from', from: daysFromToday(-31) },
  ]

  for (const period of periods) {
    for (const status of statuses) {
      for (const client of ['todos', 'A', 'B'] as const) {
        it(`${period.label} | status=${status ?? 'nenhum'} | cliente=${client}`, async () => {
          const clientId = client === 'todos' ? undefined : client === 'A' ? clientA : clientB
          const periodStart = period.from ?? monthStart
          const periodEnd = period.to ? new Date(period.to.getTime() + DAY) : monthEnd
          const filters: Filters = { clientId, status, from: period.from, to: period.to }

          const legacy = await legacyMetrics(organizationId, filters, periodStart, periodEnd)
          const current = await sumSaleMetrics(organizationId, {
            clientId,
            status,
            explicitPeriod: Boolean(period.from || period.to),
            periodStart,
            periodEnd,
            today: businessDay(new Date()),
          })
          expect(current).toEqual(legacy)
        })
      }
    }
  }

  it('os dados de teste exercitam valores não nulos', async () => {
    const all = await legacyMetrics(organizationId, { from: daysFromToday(-60), to: daysFromToday(60) }, daysFromToday(-60), daysFromToday(61))
    expect(all.sold).toBeGreaterThan(0)
    expect(all.receivable).toBeGreaterThan(0)
    expect(all.overdue).toBeGreaterThan(0)
    expect(all.paidThisMonth).toBeGreaterThan(0)
  })
})
