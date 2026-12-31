import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { signAccessToken } from '../auth/auth.service'

let org: string, admin: string, finance: string
const originalConnections = env.WHATSAPP_DASH_CONNECTIONS
const get = (path = '/connection', token = admin) => request(app).get('/integrations/whatsapp' + path).set('Authorization', 'Bearer ' + token)
const post = (body: object, token = admin) => request(app).post('/integrations/whatsapp/connection').set('Authorization', 'Bearer ' + token).send(body)
const remote = { status: 'QR', phone: null, qr: 'data:image/png;base64,aGVsbG8=', pairingCode: null }
let fetchMock: jest.SpyInstance

beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'WA connection fixture', subscriptionStatus: 'active' } })).id
  const tokens = []
  for (const role of ['ADMIN', 'FINANCE'] as const) {
    const user = await prisma.user.create({ data: { email: 'wa-connect-' + role + org + '@test.local', role, organizationId: org, passwordHash: 'unused' } })
    tokens.push(signAccessToken({ userId: user.id, role, organizationId: org, subscriptionStatus: 'active' }))
  }
  ;[admin, finance] = tokens
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org]: { baseUrl: 'http://127.0.0.1:3999', sessionId: 'configured-line', apiKey: 'private-api-key', webhookSecret: 'fixture-secret-at-least-32-characters' } })
})
beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ data: remote, secret: 'never-forward-me' }), { headers: { 'Content-Type': 'application/json' } })) })
afterEach(() => fetchMock.mockRestore())
afterAll(async () => {
  env.WHATSAPP_DASH_CONNECTIONS = originalConnections
  if (org) {
    await prisma.auditEvent.deleteMany({ where: { organizationId: org } })
    await prisma.whatsappIntegration.deleteMany({ where: { organizationId: org } })
    await prisma.user.deleteMany({ where: { organizationId: org } })
    await prisma.organization.delete({ where: { id: org } })
  }
  await prisma.$disconnect()
})

it('reads pairing before tracking is enabled, only as ADMIN, without credentials or public caching', async () => {
  expect((await get('/connection', finance)).status).toBe(403)
  expect(fetchMock).not.toHaveBeenCalled()
  const response = await get()
  expect(response.status).toBe(200)
  expect(response.headers['cache-control']).toBe('private, no-store')
  expect(response.body).toEqual(remote)
  expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:3999/api/v1/sessions/configured-line/connection')
  expect(JSON.stringify(response.body)).not.toMatch(/private-api-key|never-forward-me/)
})

it('starts QR or phone-code pairing on the configured line and rejects destination overrides or invalid phone', async () => {
  expect((await post({ mode: 'qr' }, finance)).status).toBe(403)
  for (const body of [{ mode: 'code', phone: '123' }, { mode: 'qr', sessionId: 'foreign' }, { mode: 'qr', baseUrl: 'http://attacker' }]) expect((await post(body)).status).toBe(400)
  expect(fetchMock).not.toHaveBeenCalled()
  expect((await post({ mode: 'qr' })).status).toBe(200)
  expect((await post({ mode: 'code', phone: '5511999999999' })).status).toBe(200)
  expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ mode: 'code', phone: '5511999999999' }) })
  expect((await get('/')).body.enabled).toBe(false)
})

it('rejects malformed source QR payloads and never forwards stale pairing material after connection', async () => {
  fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ data: { ...remote, qr: 'https://attacker.example/qr' } })))
  expect((await get()).status).toBe(502)
  fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ data: { ...remote, status: 'CONNECTED', phone: '5511999999999' } })))
  expect((await get()).body).toEqual({ status: 'CONNECTED', phone: '5511999999999', qr: null, pairingCode: null })
})

it('disconnects only through ADMIN, records the action and pauses tracking', async () => {
  await request(app).put('/integrations/whatsapp').set('Authorization', 'Bearer ' + admin).send({ enabled: true })
  expect((await request(app).delete('/integrations/whatsapp/connection').set('Authorization', 'Bearer ' + finance)).status).toBe(403)
  fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ data: { ...remote, status: 'LOGGED_OUT', qr: null } })))
  expect((await request(app).delete('/integrations/whatsapp/connection').set('Authorization', 'Bearer ' + admin)).status).toBe(200)
  expect((await get('/')).body.enabled).toBe(false)
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: 'WHATSAPP_DISCONNECTED' } })).toBe(1)
})

it('reports an unprovisioned company without contacting any source', async () => {
  const current = env.WHATSAPP_DASH_CONNECTIONS
  env.WHATSAPP_DASH_CONNECTIONS = '{}'
  try {
    expect((await get()).status).toBe(503)
    expect((await post({ mode: 'qr' })).body.code).toBe('WHATSAPP_NOT_CONFIGURED')
    expect(fetchMock).not.toHaveBeenCalled()
  } finally { env.WHATSAPP_DASH_CONNECTIONS = current }
})

it('does not expose pairing material or act on a replaced line until bindings are reviewed', async () => {
  const integration = await prisma.whatsappIntegration.findUniqueOrThrow({ where: { organizationId: org } })
  await prisma.whatsappIntegration.update({ where: { id: integration.id }, data: { connectionKey: 'replaced-line' } })
  try {
    expect((await get()).status).toBe(409)
    expect((await post({ mode: 'qr' })).status).toBe(409)
    expect((await request(app).delete('/integrations/whatsapp/connection').set('Authorization', 'Bearer ' + admin)).status).toBe(409)
    expect(fetchMock).not.toHaveBeenCalled()
  } finally { await prisma.whatsappIntegration.update({ where: { id: integration.id }, data: { connectionKey: integration.connectionKey } }) }
})
