import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { stripe } from '../../lib/stripe'
import { env } from '../../config/env'
jest.setTimeout(30000)
let organizationId: string
const customer = `cus_webhook_${Date.now()}`
const subscriptions = jest.spyOn(stripe.subscriptions, 'list')
beforeAll(async () => { organizationId = (await prisma.organization.create({ data: { name: 'Webhook regression', stripeCustomerId: customer, stripeSubscriptionId: 'sub_new', subscriptionStatus: 'active' } })).id })
afterAll(async () => { subscriptions.mockRestore(); await prisma.organization.delete({ where: { id: organizationId } }); await prisma.$disconnect() })
function event(type: string, object: object) {
  const payload = JSON.stringify({ id: `evt_${Date.now()}`, object: 'event', created: Math.floor(Date.now() / 1000), type, data: { object } })
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: env.STRIPE_WEBHOOK_SECRET })
  return request(app).post('/billing/webhook').set('Content-Type', 'application/json').set('stripe-signature', signature).send(payload)
}
test('late checkout and duplicate old cancellation reconcile current subscription instead of regressing access', async () => {
  subscriptions.mockResolvedValue({ data: [{ id: 'sub_new', created: 20, status: 'active' }, { id: 'sub_old', created: 10, status: 'canceled' }], has_more: false } as unknown as Awaited<ReturnType<typeof stripe.subscriptions.list>>)
  await event('checkout.session.completed', { customer, subscription: 'sub_old' }).expect(200)
  expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'active', stripeSubscriptionId: 'sub_new' })
  await event('customer.subscription.deleted', { id: 'sub_old', customer }).expect(200)
  await event('customer.subscription.deleted', { id: 'sub_old', customer }).expect(200)
  expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toMatchObject({ subscriptionStatus: 'active', stripeSubscriptionId: 'sub_new' })
})
test('invalid signature is rejected and Stripe outage does not overwrite subscription', async () => {
  await request(app).post('/billing/webhook').set('stripe-signature', 'invalid').send({}).expect(400)
  subscriptions.mockRejectedValue(new Error('Stripe unavailable'))
  await event('customer.subscription.updated', { id: 'sub_new', customer, status: 'canceled' }).expect(500)
  expect((await prisma.organization.findUnique({ where: { id: organizationId } }))!.subscriptionStatus).toBe('active')
})
