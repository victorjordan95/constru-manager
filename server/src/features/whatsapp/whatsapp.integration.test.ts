import request from 'supertest'
import { createHmac } from 'node:crypto'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(60000)
let org: string, other: string, work: string, otherWork: string, admin: string, sales: string, finance: string, foreign: string
const secret = 'test-whatsapp-webhook-secret-at-least-32'
const jid = '5511999999999@s.whatsapp.net'
const headers = (token = admin) => ({ Authorization: 'Bearer ' + token })
let binding: string
const payload = (keyId: string, extra = {}) => ({ id: 'remote-' + keyId, sessionId: 'line-1', chatJid: jid, keyId, timestamp: new Date().toISOString(), fromMe: false, type: 'DOCUMENT', text: 'Segue boleto', mediaName: 'boleto.pdf', hasMedia: true, status: 'DELIVERED', ...extra })
async function deliver(data: ReturnType<typeof payload>, options: { sessionId?: string; signature?: string } = {}) {
  const body = JSON.stringify({ id: 'event-' + data.keyId, event: data.fromMe ? 'message.sent' : 'message.received', sessionId: options.sessionId ?? 'line-1', timestamp: new Date().toISOString(), data })
  const ts = Math.floor(Date.now() / 1000)
  const signature = options.signature ?? 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex')
  return request(app).post('/integrations/whatsapp/webhook/' + org).set('Content-Type', 'application/json').set('x-wa-signature', signature).send(body)
}
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'WA pilot', subscriptionStatus: 'active' } })).id
  other = (await prisma.organization.create({ data: { name: 'WA foreign', subscriptionStatus: 'active' } })).id
  work = (await prisma.work.create({ data: { organizationId: org, name: 'Obra Jardim' } })).id
  otherWork = (await prisma.work.create({ data: { organizationId: other, name: 'Other work' } })).id
  const tokens: string[] = []
  for (const [role, organizationId] of [['ADMIN', org], ['SALES', org], ['FINANCE', org], ['ADMIN', other]] as const) {
    const user = await prisma.user.create({ data: { email: 'wa-' + role + organizationId + '@test.local', role, organizationId, passwordHash: 'unused' } })
    tokens.push(signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: 'active' }))
  }
  ;[admin, sales, finance, foreign] = tokens
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org]: { baseUrl: 'http://127.0.0.1:3999', sessionId: 'line-1', apiKey: 'never-expose-me', webhookSecret: secret } })
})
afterAll(async () => {
  env.WHATSAPP_DASH_CONNECTIONS = '{}'
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.whatsappIntegration.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.work.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})
it('configura só por ADMIN, não expõe segredos e rejeita vínculo cruzado', async () => {
  expect((await request(app).put('/integrations/whatsapp').set(headers(sales)).send({ enabled: true })).status).toBe(403)
  const status = await request(app).put('/integrations/whatsapp').set(headers()).send({ enabled: true })
  expect(status.status).toBe(200)
  expect(JSON.stringify(status.body)).not.toContain('never-expose-me')
  expect((await request(app).post('/integrations/whatsapp/bindings').set(headers()).send({ chatJid: jid, name: 'Fornecedor', workId: otherWork })).status).toBe(404)
  const bound = await request(app).post('/integrations/whatsapp/bindings').set(headers()).send({ chatJid: jid, name: 'Fornecedor', workId: work, followUpHours: 1 })
  expect(bound.status).toBe(201); binding = bound.body.id
  await prisma.whatsappChat.update({ where: { id: binding }, data: { startedAt: new Date(Date.now() - 7 * 86400000) } })
})
it('rejeita assinatura inválida e sessão divergente, sem armazenar conversas não escolhidas', async () => {
  expect((await deliver(payload('bad'), { signature: 'invalid' })).status).toBe(401)
  expect((await deliver(payload('bad-session'), { sessionId: 'line-other' })).status).toBe(403)
  expect((await deliver(payload('unbound', { chatJid: '5511888888888@s.whatsapp.net' }))).status).toBe(202)
  expect(await prisma.whatsappMessage.count({ where: { integration: { organizationId: org } } })).toBe(0)
})
it('persiste antes do ACK, deduplica e inclui documentos no Radar apenas financeiro', async () => {
  const data = payload('bill')
  expect((await deliver(data)).status).toBe(202)
  expect((await deliver(data)).status).toBe(202)
  expect(await prisma.whatsappMessage.count({ where: { integration: { organizationId: org } } })).toBe(1)
  const radar = await request(app).get('/pending?type=WHATSAPP_DOCUMENT').set(headers(finance))
  expect(radar.status).toBe(200); expect(radar.body.total).toBe(1)
  expect(radar.body.items[0].title).toContain('boleto')
  expect((await request(app).get('/pending?type=WHATSAPP_DOCUMENT').set(headers(sales))).status).toBe(403)
  expect((await request(app).get('/pending').set(headers(foreign))).body.total).toBe(0)
})
it('confere evidência com permissões, vínculo validado e sem dar baixa no custo', async () => {
  const signal = await prisma.whatsappMessage.findFirstOrThrow({ where: { keyId: 'bill', integration: { organizationId: org } } })
  const path = '/integrations/whatsapp/messages/' + signal.id
  expect((await request(app).get(path).set(headers(sales))).status).toBe(403)
  expect((await request(app).get(path).set(headers(foreign))).status).toBe(404)
  expect((await request(app).get(path).set(headers(finance))).body.text).toBe('Segue boleto')
  const wrong = await prisma.workCost.create({ data: { workId: otherWork, description: 'Wrong', category: 'MATERIAL', amount: 100, requestKey: 'wrong' } })
  expect((await request(app).patch(path).set(headers()).send({ action: 'LINK', costId: wrong.id })).status).toBe(404)
  const cost = await prisma.workCost.create({ data: { workId: work, description: 'Cimento', category: 'MATERIAL', amount: 100, requestKey: 'right' } })
  expect((await request(app).patch(path).set(headers(finance)).send({ action: 'LINK', costId: cost.id })).status).toBe(200)
  expect((await prisma.workCost.findUniqueOrThrow({ where: { id: cost.id } })).status).toBe('COMMITTED')
  expect(await prisma.workCostPayment.count({ where: { workCostId: cost.id } })).toBe(0)
  await deliver(payload('bill'))
  expect((await prisma.whatsappMessage.findUniqueOrThrow({ where: { id: signal.id } })).reviewStatus).toBe('REVIEWED')
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: 'WHATSAPP_LINK' } })).toBe(1)
})
it('avalia prazo sem mensagem nova e considera envios posteriores sem dar baixa financeira', async () => {
  await deliver(payload('request', { type: 'TEXT', text: 'Pode confirmar a entrega?', hasMedia: false, mediaName: null, timestamp: new Date(Date.now() - 2 * 3600000).toISOString() }))
  const radar = await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(sales))
  expect(radar.status).toBe(200); expect(radar.body.total).toBe(1)
  expect((await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(finance))).status).toBe(403)
  await deliver(payload('pending-outbound', { type: 'TEXT', text: 'Enviando', hasMedia: false, mediaName: null, fromMe: true, status: 'PENDING' }))
  expect((await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(sales))).body.total).toBe(1)
  await deliver(payload('outbound', { type: 'TEXT', text: 'Vou verificar', hasMedia: false, mediaName: null, fromMe: true }))
  expect((await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(sales))).body.total).toBe(0)
})
it('adiamento e exclusão retiram o sinal sem tratar leitura como conferência', async () => {
  await deliver(payload('proof', { text: 'Segue comprovante', mediaName: 'comprovante.pdf', updatedAt: new Date().toISOString() }))
  const signal = await prisma.whatsappMessage.findFirstOrThrow({ where: { keyId: 'proof', integration: { organizationId: org } } })
  const path = '/integrations/whatsapp/messages/' + signal.id
  expect((await request(app).patch(path).set(headers()).send({ action: 'SNOOZE', until: new Date(Date.now() + 3600000).toISOString() })).status).toBe(200)
  expect((await request(app).get('/pending?type=WHATSAPP_DOCUMENT').set(headers())).body.total).toBe(0)
  await deliver(payload('proof', { status: 'DELETED', text: null, mediaName: null, updatedAt: new Date(Date.now() + 1000).toISOString() }))
  expect((await prisma.whatsappMessage.findUniqueOrThrow({ where: { id: signal.id } })).kind).toBeNull()
  expect((await request(app).get(path + '/media').set(headers())).status).toBe(404)
})
it('exclusão do último envio reabre o sinal temporal e evento antigo não o esconde novamente', async () => {
  const updatedAt = new Date(Date.now() + 2000).toISOString()
  await deliver(payload('outbound', { type: 'TEXT', text: null, hasMedia: false, mediaName: null, fromMe: true, status: 'DELETED', updatedAt }))
  expect((await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(sales))).body.total).toBe(1)
  await deliver(payload('outbound', { type: 'TEXT', text: 'stale send', hasMedia: false, mediaName: null, fromMe: true, status: 'SENT', updatedAt: new Date(Date.now() - 2000).toISOString() }))
  expect((await request(app).get('/pending?type=WHATSAPP_REPLY').set(headers(sales))).body.total).toBe(1)
})
it('desativar documentos financeiros impede nova captura e acesso direto aos anteriores', async () => {
  const message = await prisma.whatsappMessage.findFirstOrThrow({ where: { keyId: 'bill', integration: { organizationId: org } } })
  expect((await request(app).post('/integrations/whatsapp/bindings').set(headers()).send({ chatJid: jid, name: 'Fornecedor', workId: work, followUpHours: 1, financialDocuments: false })).status).toBe(201)
  expect((await request(app).get('/integrations/whatsapp/messages/' + message.id).set(headers())).status).toBe(404)
  await deliver(payload('financial-disabled'))
  expect(await prisma.whatsappMessage.count({ where: { keyId: 'financial-disabled' } })).toBe(0)
})
it('desabilitar a conversa torna a origem indisponível, sem comprovar resolução', async () => {
  const signal = await prisma.whatsappMessage.findFirstOrThrow({ where: { keyId: 'bill', integration: { organizationId: org } } })
  expect((await request(app).delete('/integrations/whatsapp/bindings/' + binding).set(headers())).status).toBe(204)
  expect((await request(app).get('/pending/items/WHATSAPP_DOCUMENT/' + signal.id).set(headers())).status).toBe(404)
  await deliver(payload('disabled'))
  expect(await prisma.whatsappMessage.count({ where: { keyId: 'disabled' } })).toBe(0)
})
