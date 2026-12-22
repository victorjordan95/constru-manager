import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { sendEmail } from '../../lib/email'
import { stripe } from '../../lib/stripe'
import { sendTrialEmails, startTrialEmailsJob, unsubscribeUrl } from './trial-emails.service'

// Simulated provider: no real e-mail ever leaves the test.
jest.mock('../../lib/email', () => ({ sendEmail: jest.fn(), sendPasswordResetEmail: jest.fn() }))
const sendMock = sendEmail as jest.MockedFunction<typeof sendEmail>
// Simulated Stripe: the D5 reads trial end and price from the subscription.
jest.mock('../../lib/stripe', () => ({ stripe: { subscriptions: { retrieve: jest.fn() } } }))
const retrieveMock = stripe.subscriptions.retrieve as unknown as jest.Mock
const TRIAL_END = Math.floor(new Date('2019-06-22T15:00:00Z').getTime() / 1000)
const trialingSub = { status: 'trialing', trial_end: TRIAL_END, items: { data: [{ price: { unit_amount: 14900, currency: 'brl', recurring: { interval: 'month' } } }] } }

// Organizations "created" in June 2019: the e-mail windows are relative to NOW,
// so rows other tests create with now() never qualify.
jest.setTimeout(60000)
const stamp = Date.now()
const NOW = new Date('2019-06-20T12:00:00Z')
const H = 3600000
const ago = (hours: number) => new Date(NOW.getTime() - hours * H)
const orgIds: string[] = []

async function org(name: string, hours: number, opts: { status?: string | null; customer?: boolean; works?: number; quotes?: number; inactiveQuotes?: number; optOut?: boolean; active?: boolean } = {}) {
  const created = await prisma.organization.create({
    data: {
      name,
      createdAt: ago(hours),
      isActive: opts.active ?? true,
      subscriptionStatus: opts.status === undefined ? 'trialing' : opts.status,
      stripeCustomerId: opts.customer === false ? null : `cus_trial_${stamp}_${orgIds.length}`,
      stripeSubscriptionId: opts.customer === false ? null : `sub_trial_${stamp}_${orgIds.length}`,
      trialEmailsOptOutAt: opts.optOut ? ago(1) : null,
    },
  })
  orgIds.push(created.id)
  await prisma.user.create({ data: { email: `trial-${stamp}-${orgIds.length}@test.local`, passwordHash: 'unused', role: 'ADMIN', organizationId: created.id } })
  for (let i = 0; i < (opts.works ?? 0); i++) await prisma.work.create({ data: { organizationId: created.id, name: `Obra ${i}` } })
  const totalQuotes = (opts.quotes ?? 0) + (opts.inactiveQuotes ?? 0)
  if (totalQuotes) {
    const client = await prisma.client.create({ data: { organizationId: created.id, name: 'Cliente' } })
    for (let i = 0; i < totalQuotes; i++) {
      await prisma.quote.create({ data: { organizationId: created.id, clientId: client.id, quoteNumber: 400 + i, isActive: i < (opts.quotes ?? 0) } })
    }
  }
  return created.id
}

const recipientsOf = (orgId: string) => `trial-${stamp}-${orgIds.indexOf(orgId) + 1}@test.local`
const sentTo = () => sendMock.mock.calls.map(([e]) => e.to).sort()
const sentSubjects = () => sendMock.mock.calls.map(([e]) => e.subject)

async function cleanup() {
  await prisma.trialEmail.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.work.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  orgIds.length = 0
}

beforeEach(async () => {
  await cleanup()
  sendMock.mockReset().mockResolvedValue(undefined)
  retrieveMock.mockReset().mockResolvedValue(trialingSub)
  process.env.TRIAL_EMAILS_ENABLED = 'true'
})

afterAll(async () => {
  delete process.env.TRIAL_EMAILS_ENABLED
  await cleanup()
  await prisma.$disconnect()
})

describe('sendTrialEmails', () => {
  it('flag off (default or "false") sends nothing and marks nothing', async () => {
    const id = await org('Construtora Alfa', 30)
    delete process.env.TRIAL_EMAILS_ENABLED
    expect(await sendTrialEmails({ now: NOW })).toEqual({ enabled: false, sent: 0, failed: 0 })
    process.env.TRIAL_EMAILS_ENABLED = 'false'
    await sendTrialEmails({ now: NOW })
    expect(sendMock).not.toHaveBeenCalled()
    expect(await prisma.trialEmail.count({ where: { organizationId: id } })).toBe(0)
  })

  it('D1 goes only to self-signups in trial, a day old, with no work yet', async () => {
    const target = await org('Construtora Alfa', 30)
    await org('Já tem obra', 30, { works: 1 })
    await org('Muito nova', 20)
    await org('Sem cadastro próprio', 30, { customer: false })
    await org('Teste Cortex Obras', 30)
    await org('Descadastrada', 30, { optOut: true })
    await org('Desativada', 30, { active: false })
    await org('Já pagando', 30, { status: 'active' })

    expect(await sendTrialEmails({ now: NOW })).toEqual({ enabled: true, sent: 1, failed: 0 })
    expect(sentTo()).toEqual([recipientsOf(target)])
    expect(sentSubjects()).toEqual(['Crie sua primeira obra em 2 minutos'])
    const [email] = sendMock.mock.calls[0]
    expect(email.html).toContain('http://localhost:5173/works')
    expect(email.text).toContain(unsubscribeUrl(target))
    expect(email.headers).toEqual({ 'List-Unsubscribe': `<${unsubscribeUrl(target)}>` })
  })

  it('D5 summarizes the account and states first charge date, amount and how to cancel, from Stripe', async () => {
    const id = await org('Reformas Beta', 5 * 24 + 2, { works: 2, quotes: 1, inactiveQuotes: 1 })
    await sendTrialEmails({ now: NOW })
    expect(retrieveMock).toHaveBeenCalledWith(`sub_trial_${stamp}_${orgIds.indexOf(id)}`)
    expect(sentSubjects()).toEqual(['Seu teste do Cantrus acaba em 2 dias'])
    const { text, html } = sendMock.mock.calls[0][0]
    expect(text).toContain('registrou 2 obra(s) e 1 orçamento(s)')
    expect(text).toContain('a primeira cobrança de R$ 149,00/mês será em 22/06/2019, no cartão informado no cadastro')
    expect(text).toContain('Configurações > Assinatura > Gerenciar assinatura')
    expect(html).toContain('http://localhost:5173/settings')
  })

  it('D5 waits when Stripe has no trial data or is unreachable (nothing sent, nothing marked)', async () => {
    const id = await org('Reformas Beta', 5 * 24 + 2)
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    retrieveMock.mockResolvedValueOnce({ ...trialingSub, trial_end: null })
    await sendTrialEmails({ now: NOW })
    retrieveMock.mockResolvedValueOnce({ ...trialingSub, status: 'active' })
    await sendTrialEmails({ now: NOW })
    retrieveMock.mockRejectedValueOnce(Object.assign(new Error(`network ${id}`), { code: 'ECONNRESET' }))
    await sendTrialEmails({ now: NOW })
    expect(sendMock).not.toHaveBeenCalled()
    expect(await prisma.trialEmail.count({ where: { organizationId: id } })).toBe(0)
    expect(JSON.stringify(spy.mock.calls)).not.toContain(id)
    // Next run with Stripe back: the D5 goes.
    await sendTrialEmails({ now: NOW })
    expect(sentSubjects()).toEqual(['Seu teste do Cantrus acaba em 2 dias'])
    spy.mockRestore()
  })

  it('D7 goes when the trial ended without payment, not to paying or abandoned checkouts', async () => {
    const target = await org('Gama Engenharia', 7 * 24 + 5, { status: 'canceled' })
    await org('Pagou', 7 * 24 + 5, { status: 'active' })
    await org('Checkout abandonado', 7 * 24 + 5, { status: 'incomplete_expired' })
    await sendTrialEmails({ now: NOW })
    expect(sentTo()).toEqual([recipientsOf(target)])
    expect(sentSubjects()).toEqual(['Seu teste do Cantrus acabou'])
    expect(sendMock.mock.calls[0][0].html).toContain('http://localhost:5173/subscription-required')
  })

  it('never resends: each kind goes once across runs and days', async () => {
    const id = await org('Construtora Alfa', 30)
    await sendTrialEmails({ now: NOW })
    await sendTrialEmails({ now: new Date(NOW.getTime() + H) })
    await sendTrialEmails({ now: new Date(NOW.getTime() + 24 * H) })
    expect(sentSubjects()).toEqual(['Crie sua primeira obra em 2 minutos'])
    // Four days later the same account is due for D5, once.
    await sendTrialEmails({ now: new Date(NOW.getTime() + 4 * 24 * H) })
    await sendTrialEmails({ now: new Date(NOW.getTime() + 4 * 24 * H + H) })
    expect(sentSubjects()).toEqual(['Crie sua primeira obra em 2 minutos', 'Seu teste do Cantrus acaba em 2 dias'])
    expect(await prisma.trialEmail.count({ where: { organizationId: id } })).toBe(2)
  })

  it('runs at the same time send one e-mail', async () => {
    await org('Construtora Alfa', 30)
    await Promise.all([sendTrialEmails({ now: NOW }), sendTrialEmails({ now: NOW }), sendTrialEmails({ now: NOW })])
    expect(sendMock).toHaveBeenCalledTimes(1)
  })

  it('a failed send is marked and not retried', async () => {
    const id = await org('Construtora Alfa', 30)
    sendMock.mockRejectedValueOnce(Object.assign(new Error(`smtp down for ${recipientsOf(id)} ${id}`), { code: 'EENVELOPE' }))
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(await sendTrialEmails({ now: NOW })).toEqual({ enabled: true, sent: 0, failed: 1 })
    await sendTrialEmails({ now: new Date(NOW.getTime() + H) })
    expect(sendMock).toHaveBeenCalledTimes(1)
    expect(await prisma.trialEmail.findFirst({ where: { organizationId: id } })).toMatchObject({ kind: 'D1', failed: true })
    // The log carries only the kind and an error code: no organization id, no address.
    expect(spy).toHaveBeenCalledWith('[trial-emails] D1 send failed | EENVELOPE')
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(new RegExp(`${id}|@test\\.local`))
    spy.mockRestore()
  })

  it('respects unsubscribe: after the link is used nothing else goes out', async () => {
    const id = await org('Construtora Alfa', 30)
    const params = new URL(unsubscribeUrl(id)).searchParams
    const res = await request(app).post('/public/trial-emails/unsubscribe').send({ o: params.get('o'), t: params.get('t') })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ unsubscribed: true })
    await sendTrialEmails({ now: NOW })
    await sendTrialEmails({ now: new Date(NOW.getTime() + 4 * 24 * H) })
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('unsubscribe between selection and claim: no claim, no e-mail', async () => {
    const id = await org('Construtora Alfa', 30)
    const order: string[] = []
    const result = await sendTrialEmails({
      now: NOW,
      hooks: {
        afterSelect: async (orgId) => {
          order.push('selected')
          const params = new URL(unsubscribeUrl(orgId)).searchParams
          const res = await request(app).post('/public/trial-emails/unsubscribe').send({ o: params.get('o'), t: params.get('t') })
          expect(res.status).toBe(200)
          order.push('unsubscribed')
        },
        afterClaim: async () => { order.push('claimed') },
      },
    })
    expect(order).toEqual(['selected', 'unsubscribed'])
    expect(result).toEqual({ enabled: true, sent: 0, failed: 0 })
    expect(sendMock).not.toHaveBeenCalled()
    expect(await prisma.trialEmail.count({ where: { organizationId: id } })).toBe(0)
  })

  it('account changes between claim and send: claim released, no e-mail', async () => {
    const optedOut = await org('Construtora Alfa', 30)
    const canceled = await org('Construtora Beta', 30)
    const withWork = await org('Construtora Gama', 30)
    const result = await sendTrialEmails({
      now: NOW,
      hooks: {
        afterClaim: async (orgId) => {
          if (orgId === optedOut) await prisma.organization.update({ where: { id: orgId }, data: { trialEmailsOptOutAt: NOW } })
          if (orgId === canceled) await prisma.organization.update({ where: { id: orgId }, data: { subscriptionStatus: 'canceled' } })
          if (orgId === withWork) await prisma.work.create({ data: { organizationId: orgId, name: 'Obra nova' } })
        },
      },
    })
    expect(result).toEqual({ enabled: true, sent: 0, failed: 0 })
    expect(sendMock).not.toHaveBeenCalled()
    expect(await prisma.trialEmail.count({ where: { organizationId: { in: [optedOut, canceled, withWork] } } })).toBe(0)
  })
})

describe('POST /public/trial-emails/unsubscribe', () => {
  it('rejects a forged or missing token without touching the account', async () => {
    const id = await org('Construtora Alfa', 30)
    const other = await org('Outra', 30)
    const otherToken = new URL(unsubscribeUrl(other)).searchParams.get('t')
    for (const body of [{}, { o: id }, { o: id, t: 'x' }, { o: id, t: otherToken }, { o: { $ne: 1 }, t: 'x' }]) {
      const res = await request(app).post('/public/trial-emails/unsubscribe').send(body)
      expect(res.status).toBe(400)
    }
    expect((await prisma.organization.findUnique({ where: { id } }))?.trialEmailsOptOutAt).toBeNull()
  })
})

describe('startTrialEmailsJob', () => {
  it('with the flag off schedules nothing', () => {
    delete process.env.TRIAL_EMAILS_ENABLED
    const spy = jest.spyOn(global, 'setInterval')
    startTrialEmailsJob()()
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
