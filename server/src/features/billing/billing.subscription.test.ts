import express from 'express'
import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { stripe } from '../../lib/stripe'
import { env } from '../../config/env'
import { hashPassword, signAccessToken } from '../auth/auth.service'
import { authenticate } from '../../middlewares/authenticate'
import { requireActiveSubscription } from '../../middlewares/requireActiveSubscription'
import { isAbandonedSubscription, MAX_SUBSCRIPTION_PAGES, pickCurrentSubscription } from './billing.controller'

jest.setTimeout(30000)

// Stripe is always mocked here: no request leaves the machine and nothing is charged.
const UNIQUE = `subfix-${Date.now()}`
const orgIds: string[] = []
type Sub = { id: string; created: number; status: string }

async function makeAdmin(tag: string, org: { stripeCustomerId?: string | null; stripeSubscriptionId?: string | null; subscriptionStatus?: string | null }, tokenStatus: string | null = null, role: 'ADMIN' | 'SALES' = 'ADMIN') {
  const organization = await prisma.organization.create({ data: { name: `${UNIQUE} ${tag}`, ...org } })
  orgIds.push(organization.id)
  const user = await prisma.user.create({
    data: { email: `${UNIQUE}-${tag}@test.com`, passwordHash: await hashPassword('TestPass123!'), role, organizationId: organization.id },
  })
  const token = signAccessToken({ userId: user.id, role, organizationId: organization.id, subscriptionStatus: tokenStatus })
  return { organizationId: organization.id, token }
}
const listResult = <T>(data: T[]) => ({ data, has_more: false }) as never

afterEach(() => jest.restoreAllMocks())
afterAll(async () => {
  await prisma.user.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  await prisma.$disconnect()
})

describe('subscription status comes from the organization, not from the token', () => {
  // The real app skips the subscription gate in tests, so mount the same chain.
  const gated = express().get('/gated', authenticate, requireActiveSubscription, (_req, res) => { res.json({ ok: true }) })

  it('a customer who paid after logging in is not blocked by the stale token', async () => {
    const { token } = await makeAdmin('paid-late', { subscriptionStatus: 'trialing' }, null)
    const res = await request(gated).get('/gated').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
  })

  it('a canceled subscription blocks even when the token still says active', async () => {
    const { token } = await makeAdmin('canceled', { subscriptionStatus: 'canceled' }, 'active')
    const res = await request(gated).get('/gated').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(402)
    expect(res.body.code).toBe('SUBSCRIPTION_REQUIRED')
  })
})

describe('webhook keeps the paying subscription', () => {
  it('picks a live subscription over a newer abandoned one', () => {
    const subs: Sub[] = [
      { id: 'sub_retry', created: 30, status: 'incomplete' },
      { id: 'sub_paid', created: 20, status: 'active' },
      { id: 'sub_old', created: 10, status: 'canceled' },
    ]
    expect(pickCurrentSubscription(subs)?.id).toBe('sub_paid')
    expect(pickCurrentSubscription([{ id: 'a', created: 1, status: 'past_due' }, { id: 'b', created: 2, status: 'incomplete_expired' }])?.id).toBe('a')
    expect(pickCurrentSubscription([{ id: 'a', created: 1, status: 'canceled' }, { id: 'b', created: 2, status: 'canceled' }])?.id).toBe('b')
    expect(pickCurrentSubscription([])).toBeUndefined()
  })

  it('only a checkout that never paid and never had a trial counts as abandoned', () => {
    expect(isAbandonedSubscription({ status: 'incomplete', trial_start: null })).toBe(true)
    expect(isAbandonedSubscription({ status: 'incomplete_expired' })).toBe(true)
    expect(isAbandonedSubscription({ status: 'incomplete_expired', trial_start: 10 })).toBe(false)
    for (const status of ['canceled', 'active', 'trialing', 'past_due', 'unpaid', 'paused']) {
      expect(isAbandonedSubscription({ status, trial_start: null })).toBe(false)
    }
  })

  it('an incomplete subscription created later does not lock out the active one', async () => {
    const customer = `cus_${UNIQUE}_wh`
    const { organizationId } = await makeAdmin('webhook', { stripeCustomerId: customer, stripeSubscriptionId: 'sub_paid_wh', subscriptionStatus: 'active' })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([
      { id: 'sub_retry_wh', created: 30, status: 'incomplete' },
      { id: 'sub_paid_wh', created: 20, status: 'active' },
    ]))
    const payload = JSON.stringify({ id: `evt_${UNIQUE}`, object: 'event', created: 1, type: 'customer.subscription.created', data: { object: { id: 'sub_retry_wh', customer } } })
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: env.STRIPE_WEBHOOK_SECRET })
    await request(app).post('/billing/webhook').set('Content-Type', 'application/json').set('stripe-signature', signature).send(payload).expect(200)
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'active', stripeSubscriptionId: 'sub_paid_wh' })
  })
})

describe('POST /billing/checkout finishes an abandoned signup', () => {
  const checkout = (token: string) => request(app).post('/billing/checkout').set('Authorization', `Bearer ${token}`)

  it('creates a new checkout with the same plan and trial and expires the old open one', async () => {
    const customer = `cus_${UNIQUE}_resume`
    const { token } = await makeAdmin('resume', { stripeCustomerId: customer })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([]))
    jest.spyOn(stripe.checkout.sessions, 'list').mockResolvedValue(listResult([{ id: 'cs_old' }]))
    const expire = jest.spyOn(stripe.checkout.sessions, 'expire').mockResolvedValue({} as never)
    const create = jest.spyOn(stripe.checkout.sessions, 'create').mockResolvedValue({ url: 'https://checkout.stripe.com/new' } as never)

    const res = await checkout(token)
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ checkoutUrl: 'https://checkout.stripe.com/new' })
    expect(expire).toHaveBeenCalledWith('cs_old')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'subscription',
      customer,
      line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
      subscription_data: { trial_period_days: 7 },
      cancel_url: `${env.FRONTEND_URL}/subscription-required`,
    }))
  })

  it('creates the Stripe customer when signup stopped before it', async () => {
    const { organizationId, token } = await makeAdmin('nocustomer', {})
    const customers = jest.spyOn(stripe.customers, 'create').mockResolvedValue({ id: `cus_${UNIQUE}_created` } as never)
    jest.spyOn(stripe.checkout.sessions, 'create').mockResolvedValue({ url: 'https://checkout.stripe.com/c' } as never)
    const res = await checkout(token)
    expect(res.status).toBe(201)
    expect(customers).toHaveBeenCalledWith({ email: `${UNIQUE}-nocustomer@test.com`, metadata: { organizationId } })
    expect((await prisma.organization.findUnique({ where: { id: organizationId } }))?.stripeCustomerId).toBe(`cus_${UNIQUE}_created`)
  })

  it('a checkout paid a moment ago (webhook late) is saved instead of opening another', async () => {
    const customer = `cus_${UNIQUE}_late`
    const { organizationId, token } = await makeAdmin('late', { stripeCustomerId: customer })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([{ id: `sub_${UNIQUE}_late`, created: 5, status: 'trialing' }]))
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(create).not.toHaveBeenCalled()
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'trialing', stripeSubscriptionId: `sub_${UNIQUE}_late` })
  })

  it('an active subscription not saved yet (webhook late) goes to the portal', async () => {
    const customer = `cus_${UNIQUE}_active`
    const { organizationId, token } = await makeAdmin('active', { stripeCustomerId: customer })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([{ id: `sub_${UNIQUE}_active`, created: 5, status: 'active', trial_start: 1 }]))
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(create).not.toHaveBeenCalled()
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'active', stripeSubscriptionId: `sub_${UNIQUE}_active` })
  })

  it('a canceled trial with the webhook still late does not get a second free trial', async () => {
    const customer = `cus_${UNIQUE}_trialused`
    const { organizationId, token } = await makeAdmin('trialused', { stripeCustomerId: customer })
    const list = jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([
      { id: `sub_${UNIQUE}_retry`, created: 30, status: 'incomplete_expired', trial_start: null },
      { id: `sub_${UNIQUE}_trial`, created: 20, status: 'canceled', trial_start: 10, trial_end: 15 },
    ]))
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(create).not.toHaveBeenCalled()
    // The used trial is recorded, so later attempts stop before asking Stripe again.
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'canceled', stripeSubscriptionId: `sub_${UNIQUE}_trial` })
    list.mockClear()
    expect((await checkout(token)).status).toBe(409)
    expect(list).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it('a used trial on the second page, behind more than 100 abandoned checkouts, is still found', async () => {
    const customer = `cus_${UNIQUE}_paged`
    const { organizationId, token } = await makeAdmin('paged', { stripeCustomerId: customer })
    const abandoned = Array.from({ length: 150 }, (_, i) => ({ id: `sub_${UNIQUE}_ab${i}`, created: 1000 - i, status: i % 2 ? 'incomplete' : 'incomplete_expired', trial_start: null }))
    const history = [...abandoned, { id: `sub_${UNIQUE}_oldtrial`, created: 1, status: 'canceled', trial_start: 1 }]
    const list = jest.spyOn(stripe.subscriptions, 'list').mockImplementation(((params: { starting_after?: string; limit: number }) => {
      const from = params.starting_after ? history.findIndex((s) => s.id === params.starting_after) + 1 : 0
      const data = history.slice(from, from + params.limit)
      return Promise.resolve({ data, has_more: from + params.limit < history.length })
    }) as never)
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(create).not.toHaveBeenCalled()
    expect(list).toHaveBeenCalledTimes(2)
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ customer, starting_after: `sub_${UNIQUE}_ab99` }))
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'canceled', stripeSubscriptionId: `sub_${UNIQUE}_oldtrial` })
  })

  it('history longer than the safety cap fails closed: no new trial', async () => {
    const { organizationId, token } = await makeAdmin('capped', { stripeCustomerId: `cus_${UNIQUE}_capped` })
    let n = 0
    const list = jest.spyOn(stripe.subscriptions, 'list').mockImplementation((() => Promise.resolve({
      data: Array.from({ length: 100 }, () => ({ id: `sub_${UNIQUE}_cap${n++}`, created: 1, status: 'incomplete_expired', trial_start: null })),
      has_more: true,
    })) as never)
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(list).toHaveBeenCalledTimes(MAX_SUBSCRIPTION_PAGES)
    expect(create).not.toHaveBeenCalled()
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: null, stripeSubscriptionId: null })
  })

  it('an expired subscription that had a trial also counts as already subscribed', async () => {
    const { token } = await makeAdmin('expiredtrial', { stripeCustomerId: `cus_${UNIQUE}_expiredtrial` })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([{ id: `sub_${UNIQUE}_expiredtrial`, created: 20, status: 'incomplete_expired', trial_start: 10 }]))
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    expect((await checkout(token)).status).toBe(409)
    expect(create).not.toHaveBeenCalled()
  })

  it('an abandoned checkout that never became a real subscription can start again', async () => {
    const customer = `cus_${UNIQUE}_abandoned`
    const { organizationId, token } = await makeAdmin('abandoned', { stripeCustomerId: customer })
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([
      { id: `sub_${UNIQUE}_inc`, created: 20, status: 'incomplete', trial_start: null },
      { id: `sub_${UNIQUE}_incexp`, created: 10, status: 'incomplete_expired', trial_start: null },
    ]))
    jest.spyOn(stripe.checkout.sessions, 'list').mockResolvedValue(listResult([{ id: 'cs_abandoned' }]))
    const expire = jest.spyOn(stripe.checkout.sessions, 'expire').mockResolvedValue({} as never)
    const create = jest.spyOn(stripe.checkout.sessions, 'create').mockResolvedValue({ url: 'https://checkout.stripe.com/again' } as never)
    const res = await checkout(token)
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ checkoutUrl: 'https://checkout.stripe.com/again' })
    expect(expire).toHaveBeenCalledWith('cs_abandoned')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ customer, subscription_data: { trial_period_days: 7 } }))
    expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: null, stripeSubscriptionId: null })
  })

  it('an organization that already subscribed uses the portal, never a second trial', async () => {
    const { token } = await makeAdmin('had-sub', { stripeCustomerId: `cus_${UNIQUE}_had`, stripeSubscriptionId: `sub_${UNIQUE}_had`, subscriptionStatus: 'canceled' })
    const create = jest.spyOn(stripe.checkout.sessions, 'create')
    const res = await checkout(token)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('SUBSCRIPTION_EXISTS')
    expect(create).not.toHaveBeenCalled()
  })

  it('concurrent clicks leave a single open checkout', async () => {
    const customer = `cus_${UNIQUE}_race`
    const { token } = await makeAdmin('race', { stripeCustomerId: customer })
    const open = new Set<string>()
    let seq = 0
    jest.spyOn(stripe.subscriptions, 'list').mockResolvedValue(listResult([]))
    jest.spyOn(stripe.checkout.sessions, 'list').mockImplementation((() => Promise.resolve(listResult([...open].map((id) => ({ id }))))) as never)
    jest.spyOn(stripe.checkout.sessions, 'expire').mockImplementation(async (id: string) => { open.delete(id); return {} as never })
    jest.spyOn(stripe.checkout.sessions, 'create').mockImplementation(async () => {
      const id = `cs_${++seq}`
      open.add(id)
      return { id, url: `https://checkout.stripe.com/${id}` } as never
    })
    const results = await Promise.all([checkout(token), checkout(token), checkout(token)])
    expect(results.map((r) => r.status)).toEqual([201, 201, 201])
    expect(open.size).toBe(1)
  })

  it('only ADMIN can open the checkout', async () => {
    const { token } = await makeAdmin('sales', {}, null, 'SALES')
    expect((await checkout(token)).status).toBe(403)
  })

  it('signup with an email already in use still answers EMAIL_TAKEN (no password check there)', async () => {
    await makeAdmin('taken', {})
    const res = await request(app).post('/auth/signup').send({ companyName: 'Acme', email: `${UNIQUE}-taken@test.com`, password: 'OutraSenha123' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('EMAIL_TAKEN')
  })
})
