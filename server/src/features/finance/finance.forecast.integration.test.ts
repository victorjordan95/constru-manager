import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { hashPassword, signAccessToken } from '../auth/auth.service'
import { forecastExpenseAmount } from './finance.service'
import { businessDay } from '../../lib/business-date'

jest.setTimeout(30000)

// Regression: the estimated profit and the DRE "previsto" column must reflect
// the plan for the period. Paying a bill or receiving an installment only moves
// money to "realizado"; it must not change what was forecast.
const UNIQUE = `forecast-${Date.now()}`
let organizationId: string
let token: string
let installmentId: string
let expenseId: string

const auth = () => ({ Authorization: `Bearer ${token}` })
// Mês corrente pela data de negócio do app (America/Sao_Paulo), não pelo mês UTC:
// entre 21h e 24h em Brasília, no último dia do mês, o mês UTC já é o próximo.
// Datas gravadas pelos testes ficam ao meio-dia (UTC) do dia de negócio, que é o
// mesmo dia em São Paulo e em UTC; assim não dependem do relógio do banco.
const businessToday = businessDay()
const businessMonth = businessToday.getUTCMonth() + 1
const businessYear = businessToday.getUTCFullYear()
const businessNoon = new Date(businessToday.getTime() + 12 * 60 * 60 * 1000)
const month = businessMonth
const year = businessYear
const summary = () => request(app).get(`/finance/summary?month=${month}&year=${year}`).set(auth())
const dre = () => request(app).get(`/finance/dre?month=${month}&year=${year}`).set(auth())

beforeAll(async () => {
  organizationId = (await prisma.organization.create({ data: { name: `${UNIQUE} Org` } })).id
  const user = await prisma.user.create({
    data: { email: `${UNIQUE}@test.com`, passwordHash: await hashPassword('TestPass123!'), role: 'FINANCE', organizationId },
  })
  token = signAccessToken({ userId: user.id, role: 'FINANCE', organizationId, subscriptionStatus: 'active' })

  const client = await prisma.client.create({ data: { name: `${UNIQUE} Client`, taxId: `${UNIQUE}-A`, organizationId } })
  const quote = await prisma.quote.create({ data: { clientId: client.id, organizationId, quoteNumber: 710001, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, paymentType: 'INSTALLMENTS', downPayment: 0, total: 10000, createdAt: businessNoon } })
  installmentId = (await prisma.installment.create({ data: { saleId: sale.id, dueDate: businessToday, amount: 10000 } })).id
  expenseId = (await prisma.expense.create({ data: { name: `${UNIQUE} Aluguel`, amount: 3000, dueDay: 1, organizationId, startsAt: businessNoon } })).id
})

afterAll(async () => {
  await prisma.cashTransaction.deleteMany({ where: { organizationId } })
  await prisma.salePayment.deleteMany({ where: { organizationId } })
  await prisma.auditEvent.deleteMany({ where: { organizationId } })
  await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId } } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId } } })
  await prisma.quote.deleteMany({ where: { organizationId } })
  await prisma.client.deleteMany({ where: { organizationId } })
  await prisma.expenseLog.deleteMany({ where: { expenseId } })
  await prisma.expense.deleteMany({ where: { organizationId } })
  await prisma.user.deleteMany({ where: { organizationId } })
  await prisma.organization.delete({ where: { id: organizationId } })
  await prisma.$disconnect()
})

describe('forecast does not move when bills are paid', () => {
  it('estimated profit and DRE previsto stay the same after paying the expense and receiving the installment', async () => {
    const before = await summary()
    expect(before.status).toBe(200)
    expect(before.body.metrics).toMatchObject({ sold: 10000, expensesProjected: 3000, estimatedProfit: 7000 })
    expect(before.body.projected.outgoing).toBe(3000)

    const dreBefore = await dre()
    expect(dreBefore.status).toBe(200)
    expect(dreBefore.body).toMatchObject({ receitaPrevista: 10000, despesaPrevista: 3000, resultadoPrevisto: 7000 })

    const log = await prisma.expenseLog.findFirstOrThrow({ where: { expenseId, month, year } })
    expect((await request(app).patch(`/finance/expense-logs/${log.id}/pay`).set(auth())).status).toBe(200)
    expect((await request(app).patch(`/finance/installments/${installmentId}/pay`).set(auth())).status).toBe(200)

    const after = await summary()
    expect(after.body.metrics).toMatchObject({ sold: 10000, expensesProjected: 3000, estimatedProfit: 7000, expensesRealized: 3000 })
    // "Previsto sair" in the cash flow is what is still to pay: it does drop.
    expect(after.body.projected.outgoing).toBe(0)

    const dreAfter = await dre()
    expect(dreAfter.body).toMatchObject({
      receitaPrevista: 10000,
      despesaPrevista: 3000,
      resultadoPrevisto: 7000,
      receitaRealizada: 10000,
      despesaRealizada: 3000,
      resultadoRealizado: 7000,
    })
    expect(dreAfter.body.expensesByCategory).toEqual([{ category: null, previsto: 3000, realizado: 3000 }])
  })
})

describe('forecastExpenseAmount', () => {
  it('uses the paid amount for paid logs and the live amount for pending ones', () => {
    expect(forecastExpenseAmount({ status: 'PAID', amount: 2500, expense: { amount: 3000 } })).toBe(2500)
    expect(forecastExpenseAmount({ status: 'PAID', amount: null, expense: { amount: 3000 } })).toBe(3000)
    expect(forecastExpenseAmount({ status: 'PENDING', amount: null, expense: { amount: 3000 } })).toBe(3000)
  })
})
