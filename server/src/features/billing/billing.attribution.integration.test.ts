import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.mock('../../lib/stripe', () => {
  let sequence = 0
  return { stripe: {
    customers: { create: jest.fn(async () => ({ id: `cus_attr_${Date.now()}_${sequence++}` })), del: jest.fn() },
    checkout: { sessions: { create: jest.fn(async () => ({ url: 'https://checkout.test/session' })) } },
  } }
})

jest.setTimeout(60000)
const stamp = Date.now()
const source = `insta-${stamp}`
const emails = [`attr-a-${stamp}@test.local`, `attr-b-${stamp}@test.local`]

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { in: [...emails, `attr-super-${stamp}@test.local`] } } })
  await prisma.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } })
  await prisma.organization.deleteMany({ where: { id: { in: users.flatMap(user => user.organizationId ?? []) } } })
  await prisma.$disconnect()
})

it('saves the campaign tags, ignores broken ones and counts them in the funnel', async () => {
  const signup = (email: string, extra: Record<string, unknown>) => request(app).post('/auth/signup').send({ companyName: 'Obra Teste', email, password: 'TestPass123!', ...extra })
  expect((await signup(emails[0], { utmSource: source.toUpperCase(), utmMedium: 'bio', utmCampaign: 'dez' })).status).toBe(201)
  // A junk tag never blocks the signup.
  expect((await signup(emails[1], { utmSource: 'x'.repeat(500), utmMedium: ['a'] })).status).toBe(201)

  const saved = await prisma.user.findUniqueOrThrow({ where: { email: emails[0] }, include: { organization: true } })
  expect(saved.organization).toMatchObject({ signupSource: source, signupMedium: 'bio', signupCampaign: 'dez' })
  const junk = await prisma.user.findUniqueOrThrow({ where: { email: emails[1] }, include: { organization: true } })
  expect(junk.organization).toMatchObject({ signupSource: null, signupMedium: null })

  const owner = await prisma.user.create({ data: { email: `attr-super-${stamp}@test.local`, passwordHash: 'unused', role: 'SUPER_ADMIN' } })
  const superAdmin = { id: owner.id, role: 'SUPER_ADMIN' as const, organizationId: null }
  const funnel = (user: { id: string; role: 'SUPER_ADMIN' | 'ADMIN'; organizationId: string | null }, query = '') => request(app).get(`/organizations/funnel${query}`)
    .set('Authorization', `Bearer ${signAccessToken({ userId: user.id, role: user.role, organizationId: user.organizationId, subscriptionStatus: 'active' })}`)
  expect((await funnel({ id: saved.id, role: 'ADMIN', organizationId: saved.organizationId })).status).toBe(403)
  expect((await funnel(superAdmin, '?days=0')).status).toBe(400)
  const result = await funnel(superAdmin)
  expect(result.status).toBe(200)
  expect(result.body.sources).toContainEqual({ source, signups: 1, trialStarted: 0, firstWork: 0, firstQuote: 0, sentQuote: 0, secondUser: 0, paying: 0 })
})
