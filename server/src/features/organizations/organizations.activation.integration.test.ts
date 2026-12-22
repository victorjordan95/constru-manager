import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { activationByWeek } from './organizations.activation'
import { signupFunnel } from './organizations.service'

// Cohorts in March 2020 (no daylight saving in Brazil), far from the rows other
// tests create with now().
jest.setTimeout(60000)
const stamp = Date.now()
const source = `ativ-${stamp}`
const NOW = new Date('2020-03-20T15:00:00Z')
const SP = (iso: string) => new Date(`${iso}-03:00`)
const H = 3600000
const orgIds: string[] = []
const emails: string[] = []

async function org(name: string, createdAt: Date, opts: { status?: string | null; customer?: boolean } = {}) {
  const created = await prisma.organization.create({
    data: {
      name,
      createdAt,
      signupSource: source,
      subscriptionStatus: opts.status ?? null,
      stripeCustomerId: opts.customer === false ? null : `cus_ativ_${stamp}_${orgIds.length}`,
    },
  })
  orgIds.push(created.id)
  return created.id
}

async function user(organizationId: string, createdAt: Date) {
  const email = `ativ-${stamp}-${emails.length}@test.local`
  emails.push(email)
  return prisma.user.create({ data: { email, passwordHash: 'unused', role: 'ADMIN', organizationId, createdAt } })
}

async function work(organizationId: string, createdAt: Date) {
  await prisma.work.create({ data: { organizationId, name: 'Obra sigilosa', createdAt } })
}

async function sentQuote(organizationId: string, sentAt: Date) {
  const client = await prisma.client.create({ data: { organizationId, name: 'Cliente Sigiloso' } })
  const quote = await prisma.quote.create({ data: { organizationId, clientId: client.id, quoteNumber: 400, status: 'SENT' } })
  const version = await prisma.quoteVersion.create({ data: { quoteId: quote.id, version: 1, subtotal: 100, total: 100 } })
  await prisma.quotePublicLink.create({ data: { quoteId: quote.id, versionId: version.id, tokenHash: `hash-${stamp}-${quote.id}`, sentAt } })
}

beforeAll(async () => {
  const a = await org('Construtora Alfa', SP('2020-03-02T12:00:00'), { status: 'active' })
  await user(a, SP('2020-03-02T12:00:00'))
  await user(a, SP('2020-03-04T10:00:00'))
  await work(a, new Date(SP('2020-03-02T12:00:00').getTime() + 2 * H))
  await sentQuote(a, new Date(SP('2020-03-02T12:00:00').getTime() + 5 * H))

  const b = await org('Reformas Beta', SP('2020-03-03T09:00:00'), { status: 'trialing' })
  await user(b, SP('2020-03-03T09:00:00'))
  await work(b, new Date(SP('2020-03-03T09:00:00').getTime() + 6 * H))

  const c = await org('Obras Gama', SP('2020-03-04T09:00:00'), { status: 'incomplete' })
  await user(c, SP('2020-03-04T09:00:00'))

  const t = await org('Teste Cortex Obras', SP('2020-03-03T10:00:00'), { status: 'active' })
  await work(t, SP('2020-03-03T11:00:00'))

  await org('Criada pelo admin', SP('2020-03-03T10:00:00'), { customer: false })
  await org('Delta Engenharia', SP('2020-03-17T10:00:00'))
})

afterAll(async () => {
  const quotes = await prisma.quote.findMany({ where: { organizationId: { in: orgIds } }, select: { id: true } })
  const quoteIds = quotes.map(q => q.id)
  await prisma.quotePublicLink.deleteMany({ where: { quoteId: { in: quoteIds } } })
  await prisma.quoteVersion.deleteMany({ where: { quoteId: { in: quoteIds } } })
  await prisma.quote.deleteMany({ where: { id: { in: quoteIds } } })
  await prisma.work.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: orgIds } } })
  await prisma.user.deleteMany({ where: { email: { in: [...emails, `ativ-super-${stamp}@test.local`] } } })
  await prisma.organization.deleteMany({ where: { id: { in: orgIds } } })
  await prisma.$disconnect()
})

describe('activationByWeek (fixed cohorts)', () => {
  let result: Awaited<ReturnType<typeof activationByWeek>>
  beforeAll(async () => { result = await activationByWeek(3, NOW) })

  it('lists every week of the period, including the empty one', () => {
    expect(result.cohorts.map(c => c.week)).toEqual(['2020-03-02', '2020-03-09', '2020-03-16'])
    expect(result.cohorts[1]).toMatchObject({ signups: 0, firstWork: 0, medianHoursToFirstWork: null })
  })

  it('builds the week funnel without admin-created and test organizations', () => {
    expect(result.cohorts[0]).toEqual({
      week: '2020-03-02',
      signups: 3,
      firstWork: 2,
      sentQuote: 1,
      secondUser: 1,
      paying: 1,
      trialComplete: true,
      medianHoursToFirstWork: 4,
      medianHoursToFirstSentQuote: 5,
    })
    expect(result.cohorts[2]).toMatchObject({ signups: 1, trialComplete: false })
    expect(result.excluded).toEqual({ testAccounts: 1 })
  })

  it('lists what is not measured instead of reporting zero', () => {
    expect(Object.keys(result.notMeasured)).toEqual(expect.arrayContaining(['quoteSentWithoutLink', 'inviteSent']))
  })

  it('returns no name, e-mail, id or customer', () => {
    const json = JSON.stringify(result)
    expect(json).not.toMatch(/Alfa|Beta|Gama|Teste Cortex|sigilos|@|cus_ativ/)
    for (const id of orgIds) expect(json).not.toContain(id)
  })
})

describe('signup funnel by source gains the activation steps', () => {
  it('counts first work and second user per source and skips test organizations', async () => {
    const funnel = await signupFunnel(30, NOW)
    expect(funnel.sources).toContainEqual({
      source, signups: 4, trialStarted: 2, firstWork: 2, firstQuote: 1, sentQuote: 1, secondUser: 1, paying: 1,
    })
  })
})

describe('GET /organizations/activation', () => {
  const token = (id: string, role: 'SUPER_ADMIN' | 'ADMIN', organizationId: string | null) =>
    `Bearer ${signAccessToken({ userId: id, role, organizationId, subscriptionStatus: 'active' })}`

  it('is SUPER_ADMIN only and validates weeks', async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: emails[0] } })
    expect((await request(app).get('/organizations/activation')).status).toBe(401)
    expect((await request(app).get('/organizations/activation').set('Authorization', token(admin.id, 'ADMIN', admin.organizationId))).status).toBe(403)

    const owner = await prisma.user.create({ data: { email: `ativ-super-${stamp}@test.local`, passwordHash: 'unused', role: 'SUPER_ADMIN' } })
    const auth = token(owner.id, 'SUPER_ADMIN', null)
    for (const weeks of ['0', '27', 'abc']) {
      expect((await request(app).get('/organizations/activation').query({ weeks }).set('Authorization', auth)).status).toBe(400)
    }
    const res = await request(app).get('/organizations/activation').set('Authorization', auth)
    expect(res.status).toBe(200)
    expect(res.body.cohorts).toHaveLength(8)
  })
})
