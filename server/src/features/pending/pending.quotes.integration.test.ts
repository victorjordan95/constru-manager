import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(60000)
let org: string, other: string, quoteId: string
const tokens: Record<string, string> = {}
const stamp = Date.now()
const get = (path: string, token = tokens.admin) => request(app).get(path).set('Authorization', `Bearer ${token}`)
const followUp = (id: string, token = tokens.admin) => request(app).post(`/quotes/${id}/follow-up`).set('Authorization', `Bearer ${token}`)

beforeAll(async () => {
  const subscriptionStatus = 'active'
  org = (await prisma.organization.create({ data: { name: 'Quote radar', subscriptionStatus } })).id
  other = (await prisma.organization.create({ data: { name: 'Quote radar other', subscriptionStatus } })).id
  for (const [name, role, organizationId] of [['admin', 'ADMIN', org], ['sales', 'SALES', org], ['finance', 'FINANCE', org], ['foreign', 'ADMIN', other]] as const) {
    const user = await prisma.user.create({ data: { email: `quote-radar-${name}-${stamp}@test.local`, passwordHash: 'unused', role, organizationId } })
    tokens[name] = signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus })
  }
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Cliente parado' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 1, status: 'SENT' } })
  quoteId = quote.id
  const version = await prisma.quoteVersion.create({ data: { quoteId, version: 1, subtotal: 9000, total: 9000, discount: 0 } })
  await prisma.quote.update({ where: { id: quoteId }, data: { activeVersionId: version.id } })
  await prisma.quotePublicLink.create({ data: { quoteId, versionId: version.id, tokenHash: `quote-radar-${stamp}`, sentAt: new Date(Date.now() - 5 * 86400000) } })
})
afterAll(async () => {
  const ids = [org, other].filter(Boolean)
  await prisma.quote.updateMany({ where: { organizationId: { in: ids } }, data: { activeVersionId: null } })
  await prisma.quotePublicLink.deleteMany({ where: { quote: { organizationId: { in: ids } } } })
  await prisma.quoteVersion.deleteMany({ where: { quote: { organizationId: { in: ids } } } })
  await prisma.quote.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.client.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: ids } } })
  await prisma.organization.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect()
})

it('shows the stalled quote to admin and sales only, and hides it after a reminder', async () => {
  const path = `/pending/items/QUOTE_FOLLOWUP/${quoteId}`
  const list = await get('/pending?type=QUOTE_FOLLOWUP', tokens.sales)
  expect(list.status).toBe(200)
  expect(list.body.items).toEqual([expect.objectContaining({ id: `QUOTE_FOLLOWUP:${quoteId}`, amountCents: 9000 })])
  expect(list.body.radar.missions[0].headline).toBe('Retome o orçamento de Cliente parado')
  expect((await get('/pending', tokens.finance)).body.availableTypes).not.toContain('QUOTE_FOLLOWUP')
  expect((await get(path, tokens.finance)).status).toBe(403)
  expect((await get(path, tokens.foreign)).status).toBe(404)
  expect((await get(path)).body.state).toBe('OPEN')

  expect((await followUp(quoteId, tokens.finance)).status).toBe(403)
  expect((await followUp(quoteId, tokens.foreign)).status).toBe(404)
  expect((await followUp(quoteId, tokens.sales)).status).toBe(200)
  expect((await get('/pending?type=QUOTE_FOLLOWUP')).body.total).toBe(0)
  expect((await get(path)).body).toEqual({ state: 'RESOLVED', item: null })
  expect((await get(`/quotes/${quoteId}`)).body).toMatchObject({ lastFollowUpAt: expect.any(String), publicLinks: [expect.objectContaining({ sentAt: expect.any(String) })] })

  await prisma.quote.update({ where: { id: quoteId }, data: { status: 'REJECTED' } })
  expect((await followUp(quoteId)).status).toBe(409)
  expect((await get(path)).body.state).toBe('RESOLVED')
})

it('keeps a quote without a recorded link on the radar after it is edited', async () => {
  const client = await prisma.quote.findUniqueOrThrow({ where: { id: quoteId }, select: { clientId: true } })
  const legacy = await prisma.quote.create({ data: { organizationId: org, clientId: client.clientId, quoteNumber: 2, status: 'SENT', createdAt: new Date(Date.now() - 10 * 86400000) } })
  await prisma.quote.update({ where: { id: legacy.id }, data: { updatedAt: new Date() } })
  const state = await get(`/pending/items/QUOTE_FOLLOWUP/${legacy.id}`)
  expect(state.body).toMatchObject({ state: 'OPEN', item: { description: expect.stringContaining('Enviado há 10 dias') } })
})
