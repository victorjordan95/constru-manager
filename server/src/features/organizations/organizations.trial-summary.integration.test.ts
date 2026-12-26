import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { stripe } from '../../lib/stripe'
import { hashPassword, signAccessToken } from '../auth/auth.service'
import { clearTrialSummaryCache, trialSummaryConfig } from './organizations.trial-summary'
import { getTrialBilling } from '../billing/trial-billing'
import { TRIAL_SUMMARY_LIMIT } from './organizations.routes'

// Simulated Stripe: no real call ever leaves the test.
jest.mock('../../lib/stripe', () => ({ stripe: { subscriptions: { retrieve: jest.fn() } } }))
const retrieveMock = stripe.subscriptions.retrieve as unknown as jest.Mock

jest.setTimeout(60000)
const UNIQUE = `trial-summary-${Date.now()}`
const DAY = 86400000
let trialEnd: Date
const subscription = (overrides: Record<string, unknown> = {}) => ({
  status: 'trialing',
  trial_end: Math.floor(trialEnd.getTime() / 1000),
  items: { data: [{ price: { unit_amount: 14900, currency: 'brl', recurring: { interval: 'month' } } }] },
  ...overrides,
})

const orgIds: string[] = []
async function setupOrg(label: string, status: string, data: { works?: number; quotes?: number; inactiveQuotes?: number; cash?: number; inactiveUsers?: number } = {}) {
  const org = await prisma.organization.create({
    data: { name: `Org ${UNIQUE} ${label}`, subscriptionStatus: status, stripeCustomerId: `cus_${UNIQUE}_${label}`, stripeSubscriptionId: `sub_${UNIQUE}_${label}` },
  })
  orgIds.push(org.id)
  const pw = await hashPassword('TestPass123!')
  const admin = await prisma.user.create({ data: { email: `${UNIQUE}-${label}-admin@test.local`, passwordHash: pw, role: 'ADMIN', organizationId: org.id } })
  const sales = await prisma.user.create({ data: { email: `${UNIQUE}-${label}-sales@test.local`, passwordHash: pw, role: 'SALES', organizationId: org.id } })
  for (let i = 0; i < (data.inactiveUsers ?? 0); i++) {
    await prisma.user.create({ data: { email: `${UNIQUE}-${label}-off${i}@test.local`, passwordHash: pw, role: 'SALES', organizationId: org.id, isActive: false } })
  }
  for (let i = 0; i < (data.works ?? 0); i++) await prisma.work.create({ data: { organizationId: org.id, name: `Obra ${i}` } })
  const totalQuotes = (data.quotes ?? 0) + (data.inactiveQuotes ?? 0)
  if (totalQuotes) {
    const client = await prisma.client.create({ data: { organizationId: org.id, name: 'Cliente' } })
    for (let i = 0; i < totalQuotes; i++) {
      await prisma.quote.create({ data: { organizationId: org.id, clientId: client.id, quoteNumber: 700 + i, isActive: i < (data.quotes ?? 0) } })
    }
  }
  for (let i = 0; i < (data.cash ?? 0); i++) {
    await prisma.cashTransaction.create({ data: { organizationId: org.id, type: 'INCOME', amount: 1000 + i, date: new Date(), origin: 'MANUAL' } })
  }
  const token = (userId: string, role: 'ADMIN' | 'SALES') => signAccessToken({ userId, role, organizationId: org.id, subscriptionStatus: status })
  return { id: org.id, adminToken: token(admin.id, 'ADMIN'), salesToken: token(sales.id, 'SALES') }
}

let a: Awaited<ReturnType<typeof setupOrg>>
let b: Awaited<ReturnType<typeof setupOrg>>
let paying: Awaited<ReturnType<typeof setupOrg>>

beforeAll(async () => {
  // 2.5 days ahead: "3 dias restantes" (rounded up, like the D5 subject).
  trialEnd = new Date(Date.now() + 2.5 * DAY)
  a = await setupOrg('a', 'trialing', { works: 2, quotes: 1, inactiveQuotes: 1, cash: 3, inactiveUsers: 1 })
  b = await setupOrg('b', 'trialing', { works: 5, quotes: 4, cash: 6 })
  paying = await setupOrg('pay', 'active', { works: 1 })
})

const defaults = { ...trialSummaryConfig }
beforeEach(async () => {
  retrieveMock.mockReset()
  retrieveMock.mockResolvedValue(subscription())
  clearTrialSummaryCache()
  Object.assign(trialSummaryConfig, defaults)
  await prisma.rateLimitBucket.deleteMany({ where: { bucket: 'trial-summary' } })
})
afterEach(() => jest.restoreAllMocks())

afterAll(async () => {
  await prisma.cashTransaction.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.work.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.authSession.deleteMany({ where: { user: { organizationId: { in: orgIds } } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  await prisma.$disconnect()
})

const get = (token?: string, path = '/organizations/current/trial-summary') => {
  const req = request(app).get(path)
  return token ? req.set('Authorization', `Bearer ${token}`) : req
}

describe('GET /organizations/current/trial-summary', () => {
  it('returns Stripe billing and only numbers for the logged-in organization', async () => {
    const res = await get(a.adminToken)
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body).toEqual({
      subscriptionStatus: 'trialing',
      canViewBilling: true,
      trialEndsAt: new Date(Math.floor(trialEnd.getTime() / 1000) * 1000).toISOString(),
      firstChargeAt: new Date(Math.floor(trialEnd.getTime() / 1000) * 1000).toISOString(),
      daysLeft: 3,
      monthlyPrice: { amountCents: 14900, currency: 'BRL' },
      // inactive quote and inactive user do not count
      counts: { works: 2, quotes: 1, cashEntries: 3, users: 2 },
    })
    expect(retrieveMock).toHaveBeenCalledWith(`sub_${UNIQUE}_a`, {}, { timeout: 4000, maxNetworkRetries: 0 })
    // No personal data in the payload.
    expect(JSON.stringify(res.body)).not.toMatch(/@test\.local|Cliente|Obra|Org /)
  })

  it('roles without subscription access (SALES, FINANCE) get counts only: billing null, Stripe not called', async () => {
    const pw = await hashPassword('TestPass123!')
    const finance = await prisma.user.create({ data: { email: `${UNIQUE}-a-finance@test.local`, passwordHash: pw, role: 'FINANCE', organizationId: a.id } })
    try {
      const financeToken = signAccessToken({ userId: finance.id, role: 'FINANCE', organizationId: a.id, subscriptionStatus: 'trialing' })
      for (const token of [a.salesToken, financeToken]) {
        const res = await get(token)
        expect(res.status).toBe(200)
        expect(res.body).toEqual({
          subscriptionStatus: 'trialing',
          canViewBilling: false,
          trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null,
          counts: { works: 2, quotes: 1, cashEntries: 3, users: 3 },
        })
      }
      expect(retrieveMock).not.toHaveBeenCalled()
    } finally {
      await prisma.user.delete({ where: { id: finance.id } })
    }
  })

  it('ADMIN sees billing; SALES right after still gets null (cache never leaks it)', async () => {
    const admin = await get(a.adminToken)
    expect(admin.body).toMatchObject({ canViewBilling: true, monthlyPrice: { amountCents: 14900, currency: 'BRL' } })
    expect(admin.body.firstChargeAt).not.toBeNull()
    const sales = await get(a.salesToken)
    expect(sales.body).toMatchObject({ canViewBilling: false, trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null })
    expect(sales.body.counts).toEqual(admin.body.counts)
    expect(retrieveMock).toHaveBeenCalledTimes(1)
  })

  it('is scoped by the token: other org ids in the query are ignored', async () => {
    const res = await get(a.adminToken, `/organizations/current/trial-summary?organizationId=${b.id}&orgId=${b.id}`)
    expect(res.status).toBe(200)
    expect(res.body.counts).toEqual({ works: 2, quotes: 1, cashEntries: 3, users: 2 })
    expect(retrieveMock.mock.calls.map((c) => c[0])).toEqual([`sub_${UNIQUE}_a`])
    const other = await get(b.adminToken)
    expect(other.body.counts).toEqual({ works: 5, quotes: 4, cashEntries: 6, users: 2 })
  })

  it('Stripe failure: billing fields null, counts normal, log without ids', async () => {
    retrieveMock.mockRejectedValueOnce(Object.assign(new Error(`boom sub_${UNIQUE}_a ${a.id}`), { code: 'resource_missing' }))
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get(a.adminToken)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ subscriptionStatus: 'trialing', trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null })
    expect(res.body.counts).toEqual({ works: 2, quotes: 1, cashEntries: 3, users: 2 })
    expect(spy).toHaveBeenCalledWith('[trial-summary] billing lookup failed | resource_missing')
    expect(JSON.stringify(spy.mock.calls)).not.toContain(a.id)
    spy.mockRestore()
  })

  it('Stripe subscription not in trial or without a monthly price: billing fields null', async () => {
    retrieveMock.mockResolvedValueOnce(subscription({ status: 'active' }))
    expect((await get(a.adminToken)).body.monthlyPrice).toBeNull()
    clearTrialSummaryCache()
    retrieveMock.mockResolvedValueOnce(subscription({ items: { data: [{ price: { unit_amount: 14900, currency: 'brl', recurring: { interval: 'year' } } }] } }))
    const res = await get(a.adminToken)
    expect(res.body).toMatchObject({ trialEndsAt: null, daysLeft: null, monthlyPrice: null })
  })

  it('account not in trial: no Stripe call, billing fields null', async () => {
    const res = await get(paying.adminToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      subscriptionStatus: 'active', canViewBilling: true, trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null,
      counts: { works: 1, quotes: 0, cashEntries: 0, users: 2 },
    })
    expect(retrieveMock).not.toHaveBeenCalled()
  })

  it('cache hit: a second read does not call Stripe again', async () => {
    const first = await get(a.adminToken)
    const second = await get(a.adminToken)
    expect(second.body).toEqual(first.body)
    expect(second.body.monthlyPrice).toEqual({ amountCents: 14900, currency: 'BRL' })
    expect(retrieveMock).toHaveBeenCalledTimes(1)
  })

  it('cache expires after the TTL and Stripe is read again', async () => {
    await get(a.adminToken)
    const realNow = Date.now()
    jest.spyOn(Date, 'now').mockReturnValue(realNow + trialSummaryConfig.ttlMs - 1000)
    await get(a.adminToken)
    expect(retrieveMock).toHaveBeenCalledTimes(1)
    jest.spyOn(Date, 'now').mockReturnValue(realNow + trialSummaryConfig.ttlMs + 1000)
    await get(a.adminToken)
    expect(retrieveMock).toHaveBeenCalledTimes(2)
  })

  it('a Stripe failure is cached as null only for a few seconds', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    retrieveMock.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'api_error' }))
    const realNow = Date.now()
    expect((await get(a.adminToken)).body.monthlyPrice).toBeNull()
    expect((await get(a.adminToken)).body.monthlyPrice).toBeNull()
    expect(retrieveMock).toHaveBeenCalledTimes(1)
    jest.spyOn(Date, 'now').mockReturnValue(realNow + trialSummaryConfig.failureTtlMs + 1000)
    expect((await get(a.adminToken)).body.monthlyPrice).toEqual({ amountCents: 14900, currency: 'BRL' })
    expect(retrieveMock).toHaveBeenCalledTimes(2)
  })

  it('cache is isolated per organization', async () => {
    const otherEnd = Math.floor((Date.now() + 6.5 * DAY) / 1000)
    retrieveMock.mockImplementation(async (id: string) =>
      id === `sub_${UNIQUE}_b` ? subscription({ trial_end: otherEnd, items: { data: [{ price: { unit_amount: 19900, currency: 'brl', recurring: { interval: 'month' } } }] } }) : subscription())
    const resA = await get(a.adminToken)
    const resB = await get(b.adminToken)
    const resA2 = await get(a.adminToken)
    expect(resA.body.monthlyPrice.amountCents).toBe(14900)
    expect(resB.body).toMatchObject({ daysLeft: 7, monthlyPrice: { amountCents: 19900, currency: 'BRL' } })
    expect(resA2.body).toEqual(resA.body)
    expect(retrieveMock.mock.calls.map((c) => c[0]).sort()).toEqual([`sub_${UNIQUE}_a`, `sub_${UNIQUE}_b`])
  })

  it('concurrent reads share one Stripe call', async () => {
    const results = await Promise.all([get(a.adminToken), get(a.adminToken), get(a.adminToken)])
    expect(results.map((r) => r.status)).toEqual([200, 200, 200])
    expect(retrieveMock).toHaveBeenCalledTimes(1)
  })

  it('slow Stripe: short deadline without retries, billing fields null, rest normal', async () => {
    trialSummaryConfig.timeoutMs = 50
    retrieveMock.mockImplementationOnce(() => new Promise(() => {}))
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const started = Date.now()
    const res = await get(a.adminToken)
    expect(Date.now() - started).toBeLessThan(3000)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null })
    expect(res.body.counts).toEqual({ works: 2, quotes: 1, cashEntries: 3, users: 2 })
    expect(retrieveMock).toHaveBeenCalledWith(`sub_${UNIQUE}_a`, {}, { timeout: 50, maxNetworkRetries: 0 })
    expect(spy).toHaveBeenCalledWith('[trial-summary] billing lookup failed | TIMEOUT')
  })

  it('the e-mail job read keeps the SDK defaults (no options passed)', async () => {
    await getTrialBilling('sub_job')
    expect(retrieveMock).toHaveBeenCalledWith('sub_job')
    expect(retrieveMock.mock.calls[0]).toHaveLength(1)
  })

  it('rate limit per user: over the limit gets 429, another user is not affected', async () => {
    for (let i = 0; i < TRIAL_SUMMARY_LIMIT; i++) expect((await get(b.adminToken)).status).toBe(200)
    const blocked = await get(b.adminToken)
    expect(blocked.status).toBe(429)
    expect(blocked.body).toEqual({ error: 'Too many requests', code: 'RATE_LIMITED' })
    expect((await get(b.salesToken)).status).toBe(200)
    // Cached: the burst made a single Stripe read.
    expect(retrieveMock).toHaveBeenCalledTimes(1)
  })

  it('requires authentication', async () => {
    expect((await get()).status).toBe(401)
    expect(retrieveMock).not.toHaveBeenCalled()
  })

  it('user without organization gets 400', async () => {
    const pw = await hashPassword('TestPass123!')
    const superAdmin = await prisma.user.create({ data: { email: `${UNIQUE}-super@test.local`, passwordHash: pw, role: 'SUPER_ADMIN', organizationId: null } })
    try {
      const token = signAccessToken({ userId: superAdmin.id, role: 'SUPER_ADMIN', organizationId: null, subscriptionStatus: null })
      expect((await get(token)).status).toBe(400)
    } finally {
      await prisma.user.delete({ where: { id: superAdmin.id } })
    }
  })
})
