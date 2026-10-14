import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { signAccessToken } from '../auth/auth.service'
import { connectionKey } from './whatsapp.config'

let org: string, owner: string, other: string, messageId: string
const previousEnv = env.NODE_ENV
const previousConnections = env.WHATSAPP_DASH_CONNECTIONS
const get = (path: string, token: string) => request(app).get(path).set('Authorization', 'Bearer ' + token)

beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Private WhatsApp pilot', subscriptionStatus: 'active' } })).id
  const tokens = []
  for (const email of ['victorjordan95+admin@gmail.com', 'other-pilot-admin@test.local']) {
    const user = await prisma.user.create({ data: { email, organizationId: org, role: 'ADMIN', passwordHash: 'unused' } })
    tokens.push(signAccessToken({ userId: user.id, organizationId: org, role: 'ADMIN', subscriptionStatus: 'active' }))
  }
  ;[owner, other] = tokens
  const work = await prisma.work.create({ data: { organizationId: org, name: 'Pilot work' } })
  const connection = { baseUrl: 'http://127.0.0.1:3999', sessionId: 'pilot', apiKey: 'pilot-source', webhookSecret: 'pilot-secret-at-least-32-characters' }
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org]: connection })
  const integration = await prisma.whatsappIntegration.create({ data: { organizationId: org, connectionKey: connectionKey(connection), enabled: true } })
  const chat = await prisma.whatsappChat.create({ data: { integrationId: integration.id, workId: work.id, chatJid: '5511999999999@s.whatsapp.net', name: 'Pilot supplier' } })
  messageId = (await prisma.whatsappMessage.create({ data: { integrationId: integration.id, chatId: chat.id, keyId: 'pilot-bill', remoteId: 'pilot-bill', sentAt: new Date(), fromMe: false, hasMedia: true, type: 'DOCUMENT', remoteStatus: 'DELIVERED', kind: 'BILL', text: 'Private pilot bill', mediaName: 'boleto.pdf' } })).id
  env.NODE_ENV = 'production'
})

afterAll(async () => {
  env.NODE_ENV = previousEnv
  env.WHATSAPP_DASH_CONNECTIONS = previousConnections
  if (org) {
    await prisma.whatsappIntegration.deleteMany({ where: { organizationId: org } })
    await prisma.work.deleteMany({ where: { organizationId: org } })
    await prisma.user.deleteMany({ where: { organizationId: org } })
    await prisma.organization.deleteMany({ where: { id: org } })
  }
  await prisma.$disconnect()
})

it('allows only the named production account, even when another user is ADMIN in the same organization', async () => {
  expect((await get('/integrations/whatsapp/access', owner)).body).toEqual({ allowed: true })
  expect((await get('/integrations/whatsapp/access', other)).body).toEqual({ allowed: false })
  expect((await get('/integrations/whatsapp', owner)).status).toBe(200)
  for (const path of ['', '/connection', '/bindings', '/messages/' + messageId, '/messages/' + messageId + '/media', '/messages/' + messageId + '/costs']) {
    expect((await get('/integrations/whatsapp' + path, other)).status).toBe(403)
  }
  for (const method of ['put', 'post', 'patch', 'delete'] as const) {
    const path = method === 'patch' ? '/messages/' + messageId : method === 'delete' ? '/bindings/missing' : method === 'post' ? '/sync' : ''
    expect((await request(app)[method]('/integrations/whatsapp' + path).set('Authorization', 'Bearer ' + other).send({ enabled: true })).status).toBe(403)
  }
})

it('hides WhatsApp items, filters, totals and direct item state from other accounts while preserving Radar', async () => {
  const allowed = await get('/pending', owner)
  expect(allowed.status).toBe(200)
  expect(allowed.body.items.map((item: { id: string }) => item.id)).toContain('WHATSAPP_DOCUMENT:' + messageId)
  const denied = await get('/pending', other)
  expect(denied.status).toBe(200)
  expect(denied.body.total).toBe(0)
  expect(denied.body.availableTypes).not.toContain('WHATSAPP_DOCUMENT')
  expect(JSON.stringify(denied.body)).not.toContain('Private pilot bill')
  expect(denied.body.summary.byType).not.toHaveProperty('WHATSAPP_DOCUMENT')
  for (const type of ['WHATSAPP_DOCUMENT', 'WHATSAPP_REPLY']) {
    expect((await get('/pending?type=' + type, other)).status).toBe(403)
    expect((await get('/pending/items/' + type + '/' + messageId, other)).status).toBe(403)
  }
})
