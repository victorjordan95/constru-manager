import { prisma } from '../../lib/prisma'
import { getDRE, getFinanceSummary } from './finance.service'

jest.setTimeout(30000)

// Vendas e despesas recorrentes contam no mês de São Paulo (America/Sao_Paulo),
// como pagamentos e fluxo de caixa. 22h30 do dia 31/12 em Brasília já é 01/01
// em UTC; 00h30 do dia 01/01 em Brasília é 03h30 UTC do mesmo dia.
const UNIQUE = `business-month-${Date.now()}`
const LATE_DEC_31 = new Date('2026-12-31T22:30:00-03:00')
const EARLY_JAN_1 = new Date('2027-01-01T00:30:00-03:00')
const orgIds: string[] = []

async function org(label: string) {
  const id = (await prisma.organization.create({ data: { name: `${UNIQUE} ${label}` } })).id
  orgIds.push(id)
  return id
}

async function saleAt(organizationId: string, createdAt: Date, total: number, quoteNumber: number) {
  const client = await prisma.client.create({ data: { name: `${UNIQUE} cliente ${quoteNumber}`, taxId: `${UNIQUE}-${quoteNumber}`, organizationId } })
  const quote = await prisma.quote.create({ data: { clientId: client.id, organizationId, quoteNumber, status: 'ACCEPTED' } })
  await prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'LUMP_SUM', downPayment: 0, total, createdAt } })
}

async function recurringExpenseAt(organizationId: string, startsAt: Date) {
  return (await prisma.expense.create({ data: { name: `${UNIQUE} aluguel`, amount: 3000, dueDay: 5, organizationId, startsAt } })).id
}

const logMonths = async (expenseId: string) =>
  (await prisma.expenseLog.findMany({ where: { expenseId }, select: { month: true, year: true }, orderBy: [{ year: 'asc' }, { month: 'asc' }] }))

afterAll(async () => {
  await prisma.expenseLog.deleteMany({ where: { expense: { organizationId: { in: orgIds } } } })
  await prisma.expense.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: { in: orgIds } } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  await prisma.$disconnect()
})

describe('"Vendido" pelo mês de São Paulo', () => {
  it('venda às 22h30 BRT de 31/12 conta em dezembro e não em janeiro', async () => {
    const organizationId = await org('venda-31-12')
    await saleAt(organizationId, LATE_DEC_31, 10000, 810001)

    expect((await getFinanceSummary(12, 2026, organizationId)).metrics.sold).toBe(10000)
    expect((await getFinanceSummary(1, 2027, organizationId)).metrics.sold).toBe(0)
  })

  it('venda às 00h30 BRT de 01/01 conta em janeiro e não em dezembro', async () => {
    const organizationId = await org('venda-01-01')
    await saleAt(organizationId, EARLY_JAN_1, 7000, 810002)

    expect((await getFinanceSummary(12, 2026, organizationId)).metrics.sold).toBe(0)
    expect((await getFinanceSummary(1, 2027, organizationId)).metrics.sold).toBe(7000)
  })

  it('filtro de período (from/to) usa os mesmos dias de São Paulo', async () => {
    const organizationId = await org('venda-periodo')
    await saleAt(organizationId, LATE_DEC_31, 10000, 810003)
    await saleAt(organizationId, EARLY_JAN_1, 7000, 810004)

    const dec31 = await getFinanceSummary(12, 2026, organizationId, { from: new Date('2026-12-31T00:00:00.000Z'), to: new Date('2026-12-31T00:00:00.000Z') })
    const jan1 = await getFinanceSummary(1, 2027, organizationId, { from: new Date('2027-01-01T00:00:00.000Z'), to: new Date('2027-01-01T00:00:00.000Z') })
    expect(dec31.metrics.sold).toBe(10000)
    expect(jan1.metrics.sold).toBe(7000)
  })
})

describe('despesa recorrente começa no mês de São Paulo', () => {
  it('criada às 22h30 BRT de 31/12: tem lançamento em dezembro, não em novembro', async () => {
    const organizationId = await org('despesa-31-12')
    const expenseId = await recurringExpenseAt(organizationId, LATE_DEC_31)

    await getDRE(11, 2026, organizationId)
    await getDRE(12, 2026, organizationId)
    await getDRE(1, 2027, organizationId)

    expect(await logMonths(expenseId)).toEqual([{ month: 12, year: 2026 }, { month: 1, year: 2027 }])
    expect((await getDRE(12, 2026, organizationId)).despesaPrevista).toBe(3000)
  })

  it('criada às 00h30 BRT de 01/01: começa em janeiro, sem lançamento em dezembro', async () => {
    const organizationId = await org('despesa-01-01')
    const expenseId = await recurringExpenseAt(organizationId, EARLY_JAN_1)

    await getDRE(12, 2026, organizationId)
    await getDRE(1, 2027, organizationId)

    expect(await logMonths(expenseId)).toEqual([{ month: 1, year: 2027 }])
    expect((await getDRE(12, 2026, organizationId)).despesaPrevista).toBe(0)
  })

  it('valor antigo do backfill (dia 1 às 00:00 UTC) continua valendo como aquele mês', async () => {
    const organizationId = await org('despesa-backfill')
    const expenseId = await recurringExpenseAt(organizationId, new Date('2026-12-01T00:00:00.000Z'))

    await getDRE(11, 2026, organizationId)
    await getDRE(12, 2026, organizationId)

    expect(await logMonths(expenseId)).toEqual([{ month: 12, year: 2026 }])
  })
})
