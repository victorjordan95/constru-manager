import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { stripe } from '../../lib/stripe'
import { hashPassword, signAccessToken } from '../auth/auth.service'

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

beforeEach(() => {
  retrieveMock.mockReset()
  retrieveMock.mockResolvedValue(subscription())
})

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
      trialEndsAt: new Date(Math.floor(trialEnd.getTime() / 1000) * 1000).toISOString(),
      firstChargeAt: new Date(Math.floor(trialEnd.getTime() / 1000) * 1000).toISOString(),
      daysLeft: 3,
      monthlyPrice: { amountCents: 14900, currency: 'BRL' },
      // inactive quote and inactive user do not count
      counts: { works: 2, quotes: 1, cashEntries: 3, users: 2 },
    })
    expect(retrieveMock).toHaveBeenCalledWith(`sub_${UNIQUE}_a`)
    // No personal data in the payload.
    expect(JSON.stringify(res.body)).not.toMatch(/@test\.local|Cliente|Obra|Org /)
  })

  it('any role of the organization can read it (SALES too)', async () => {
    const res = await get(a.salesToken)
    expect(res.status).toBe(200)
    expect(res.body.counts).toEqual({ works: 2, quotes: 1, cashEntries: 3, users: 2 })
  })

  it('is scoped by the token: other org ids in the query are ignored', async () => {
    const res = await get(a.adminToken, `/organizations/current/trial-summary?organizationId=${b.id}&orgId=${b.id}`)
    expect(res.status).toBe(200)
    expect(res.body.counts).toEqual({ works: 2, quotes: 1, cashEntries: 3, users: 2 })
    expect(retrieveMock).toHaveBeenCalledWith(`sub_${UNIQUE}_a`)
    expect(retrieveMock).not.toHaveBeenCalledWith(`sub_${UNIQUE}_b`)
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
    retrieveMock.mockResolvedValueOnce(subscription({ items: { data: [{ price: { unit_amount: 14900, currency: 'brl', recurring: { interval: 'year' } } }] } }))
    const res = await get(a.adminToken)
    expect(res.body).toMatchObject({ trialEndsAt: null, daysLeft: null, monthlyPrice: null })
  })

  it('account not in trial: no Stripe call, billing fields null', async () => {
    const res = await get(paying.adminToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      subscriptionStatus: 'active', trialEndsAt: null, firstChargeAt: null, daysLeft: null, monthlyPrice: null,
      counts: { works: 1, quotes: 0, cashEntries: 0, users: 2 },
    })
    expect(retrieveMock).not.toHaveBeenCalled()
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
