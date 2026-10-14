import { createServer, type Server } from 'node:http'
import { AddressInfo } from 'node:net'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { connectionKey } from './whatsapp.config'
import { syncOrganization } from './whatsapp.sync'

jest.setTimeout(60000)
let source: Server, org: string, integrationId: string, chatId: string
let failSecondPage = true, badSession = false, calls = 0
const jid = '5511777777777@s.whatsapp.net'
const key = 'source-api-key-test-only'
const sourceUpdatedAt = new Date(Date.now() - 1000).toISOString()
const message = (id: string) => ({ id: 'remote-' + id, sessionId: badSession ? 'wrong-line' : 'line', keyId: id, chatJid: jid, timestamp: new Date(Date.now() - 86400000).toISOString(), updatedAt: sourceUpdatedAt, fromMe: false, type: 'DOCUMENT', text: 'Segue boleto', mediaName: 'boleto.pdf', hasMedia: true, status: 'DELIVERED' })
beforeAll(async () => {
  source = createServer((req, res) => {
    calls++
    const url = new URL(req.url!, 'http://localhost')
    if (req.headers.authorization !== 'Bearer ' + key || url.pathname !== '/api/v1/sessions/line/sync' || url.searchParams.get('chatJid') !== jid) { res.writeHead(403).end(); return }
    if (url.searchParams.get('after') === 'second-page' && failSecondPage) { res.writeHead(503).end(); return }
    res.setHeader('Content-Type', 'application/json')
    const second = url.searchParams.get('after') === 'second-page'
    res.end(JSON.stringify({ data: [message(second ? 'b' : 'a')], nextCursor: second ? null : 'second-page', until: url.searchParams.get('until') }))
  })
  await new Promise<void>(resolve => source.listen(0, '127.0.0.1', resolve))
  org = (await prisma.organization.create({ data: { name: 'WA recovery', subscriptionStatus: 'active' } })).id
  const connection = { baseUrl: 'http://127.0.0.1:' + (source.address() as AddressInfo).port, sessionId: 'line', apiKey: key, webhookSecret: 'source-webhook-secret-test-at-least-32' }
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org]: connection })
  const integration = await prisma.whatsappIntegration.create({ data: { organizationId: org, connectionKey: connectionKey(connection), enabled: true } })
  integrationId = integration.id
  const work = await prisma.work.create({ data: { organizationId: org, name: 'Obra recovery' } })
  const chat = await prisma.whatsappChat.create({ data: { integrationId, chatJid: jid, name: 'Fornecedor', workId: work.id, startedAt: new Date(Date.now() - 3 * 86400000) } })
  chatId = chat.id
})
afterAll(async () => {
  env.WHATSAPP_DASH_CONNECTIONS = '{}'
  if (source) await new Promise<void>(resolve => source.close(() => resolve()))
  await prisma.whatsappIntegration.deleteMany({ where: { organizationId: org } })
  await prisma.work.deleteMany({ where: { organizationId: org } })
  await prisma.organization.deleteMany({ where: { id: org } })
  await prisma.$disconnect()
})
it('mantém o watermark e a página persistida após falha, retoma sem duplicar e inclui mensagens antigas', async () => {
  await expect(syncOrganization(org)).rejects.toMatchObject({ code: 'WHATSAPP_SOURCE_UNAVAILABLE' })
  expect(await prisma.whatsappMessage.count({ where: { integrationId } })).toBe(1)
  const failed = await prisma.whatsappChat.findUniqueOrThrow({ where: { id: chatId } })
  expect(failed.syncedAt).toBeNull()
  expect((await prisma.whatsappIntegration.findUniqueOrThrow({ where: { id: integrationId } })).leaseUntil).toBeNull()
  failSecondPage = false
  await expect(syncOrganization(org)).resolves.toMatchObject({ busy: false, imported: 2 })
  expect(await prisma.whatsappMessage.count({ where: { integrationId } })).toBe(2)
  expect((await prisma.whatsappChat.findUniqueOrThrow({ where: { id: chatId } })).syncedAt).not.toBeNull()
  expect((await prisma.whatsappIntegration.findUniqueOrThrow({ where: { id: integrationId } })).lastError).toBeNull()
})
it('não avança o watermark quando a origem retorna outra sessão', async () => {
  const before = await prisma.whatsappChat.findUniqueOrThrow({ where: { id: chatId } })
  badSession = true
  await expect(syncOrganization(org)).rejects.toMatchObject({ code: 'WHATSAPP_SYNC_CONTRACT' })
  expect((await prisma.whatsappChat.findUniqueOrThrow({ where: { id: chatId } })).syncedAt).toEqual(before.syncedAt)
  badSession = false
})
it('o lease persistente impede sincronizações simultâneas', async () => {
  await prisma.whatsappIntegration.update({ where: { id: integrationId }, data: { leaseUntil: new Date(Date.now() + 60000) } })
  const before = calls
  expect(await syncOrganization(org)).toEqual({ busy: true, imported: 0 })
  expect(calls).toBe(before)
})
