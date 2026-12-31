// Local acceptance: real Cantrus API/DB/browser, simulated WhatsApp source.
const fs = require('node:fs')
const path = require('node:path')
const { createServer } = require('node:http')
const { createHmac } = require('node:crypto')
const { spawn } = require('node:child_process')
const { chromium, expect } = require('@playwright/test')
const QRCode = require('../client/node_modules/qrcode')
const root = path.resolve(__dirname, '..')
const evidenceDir = path.join(root, 'docs/audit-evidence/whatsapp')
fs.mkdirSync(evidenceDir, { recursive: true })
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5433/constru_whatsapp_test',
  NODE_ENV: 'test', CORS_ORIGIN: 'http://127.0.0.1:5184',
})
require('../server/node_modules/ts-node').register({ project: path.join(root, 'server/tsconfig.jest.json'), transpileOnly: true })
require('../server/jest.setup.ts')
const { prisma } = require('../server/src/lib/prisma')
const { env } = require('../server/src/config/env')
const { signAccessToken } = require('../server/src/features/auth/auth.service')
const app = require('../server/src/app').default
const jid = '5511999999999@s.whatsapp.net'
const secret = 'local-acceptance-whatsapp-secret-32-characters'
let apiServer, source, vite, browser, org, activePage, sourceMessages = [], rejectRecovery = false, sourceCalls = 0
let connection = { status: 'STOPPED', phone: null, qr: null, pairingCode: null }
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
const close = server => server && new Promise(resolve => server.close(() => resolve()))
async function waitFor(url) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return } catch {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error('Local frontend did not start')
}
async function main() {
  const fixtureQr = await QRCode.toDataURL('CANTRUS LOCAL TEST ONLY - NOT A WHATSAPP SESSION')
  const sourcePort = await listen(source = createServer((req, res) => {
    sourceCalls++
    if (req.headers.authorization !== 'Bearer local-source-api-key') { res.writeHead(401).end(); return }
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.endsWith('/connection')) {
      res.setHeader('Content-Type', 'application/json')
      if (req.method === 'POST') {
        let body = ''; req.on('data', chunk => { body += chunk })
        req.on('end', () => {
          const input = JSON.parse(body)
          connection = { status: 'QR', phone: null, qr: input.mode === 'qr' ? fixtureQr : null, pairingCode: input.mode === 'code' ? 'A1B2-C3D4' : null }
          res.end(JSON.stringify({ data: connection }))
        }); return
      }
      if (req.method === 'DELETE') connection = { status: 'LOGGED_OUT', phone: null, qr: null, pairingCode: null }
      res.end(JSON.stringify({ data: connection })); return
    }
    if (url.pathname.endsWith('/chats')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: [{ jid, name: 'Fornecedor de teste', isGroup: false }] })); return }
    if (url.pathname.includes('/media/')) { res.setHeader('Content-Type', 'application/octet-stream'); res.end('%PDF-1.4\n% Local test fixture only\n'); return }
    if (rejectRecovery) { res.writeHead(503).end(); return }
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ data: sourceMessages, nextCursor: null, until: url.searchParams.get('until') }))
  }))
  org = await prisma.organization.create({ data: { name: 'Empresa de demonstração WhatsApp', subscriptionStatus: 'active' } })
  const work = await prisma.work.create({ data: { name: 'Obra Jardim · demonstração', organizationId: org.id } })
  const cost = await prisma.workCost.create({ data: { workId: work.id, description: 'Materiais da fundação', category: 'MATERIAL', amount: 125000, requestKey: 'wa-e2e' } })
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org.id]: { baseUrl: 'http://127.0.0.1:' + sourcePort, sessionId: 'local-line', apiKey: 'local-source-api-key', webhookSecret: secret } })
  const apiPort = await listen(apiServer = createServer(app))
  const front = 'http://127.0.0.1:5184'
  const log = fs.openSync(path.join(evidenceDir, 'frontend.log'), 'w')
  vite = spawn(process.execPath, [path.join(root, 'client/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5184', '--strictPort'], {
    cwd: path.join(root, 'client'), env: { ...process.env, VITE_API_BASE_URL: 'http://127.0.0.1:' + apiPort, VITE_ROLLBAR_ACCESS_TOKEN: '' }, windowsHide: true, stdio: ['ignore', log, log],
  })
  await waitFor(front)
  browser = await chromium.launch({ headless: true })
  const makeContext = async (role, mobile = false) => {
    const user = await prisma.user.create({ data: { organizationId: org.id, email: 'wa-e2e-' + role + Date.now() + '@test.local', passwordHash: 'unused', role } })
    const identity = { userId: user.id, organizationId: org.id, role, subscriptionStatus: 'active' }
    const token = signAccessToken(identity)
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } })
    await context.addInitScript(value => localStorage.setItem('constru-auth', JSON.stringify({ state: value, version: 0 })), { accessToken: token, user: identity })
    return context
  }
  const adminContext = await makeContext('ADMIN')
  const page = await adminContext.newPage()
  activePage = page
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto(front + '/pending/whatsapp')
  await expect(page.getByRole('heading', { name: 'WhatsApp nas obras' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Habilitar acompanhamento', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Conectar WhatsApp', exact: true }).click()
  await expect(page.getByAltText('QR Code para conectar seu WhatsApp ao Cantrus')).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'connection-qr-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Conectar pelo número', exact: true }).click()
  await page.getByLabel('Número com DDI e DDD').fill('55 11 99999-9999')
  await page.getByRole('button', { name: 'Gerar código de conexão' }).click()
  await expect(page.getByLabel('Código de pareamento')).toHaveText('A1B2-C3D4')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'connection-code-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('A1B2-C3D4')
  connection = { status: 'CONNECTED', phone: '5511999999999', qr: null, pairingCode: null }
  await expect(page.getByText('Número 5511999999999 conectado.', { exact: false })).toBeVisible({ timeout: 10000 })
  await expect(page.getByLabel('Código de pareamento')).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('button', { name: 'Habilitar acompanhamento' }).click()
  await expect(page.getByRole('button', { name: 'Pausar acompanhamento' })).toBeVisible()
  await page.getByRole('button', { name: 'Buscar conversas' }).click()
  await page.getByLabel('Conversa', { exact: true }).selectOption(jid)
  await page.getByLabel('Obra', { exact: true }).selectOption(work.id)
  await page.getByLabel('Prazo para conferir retorno (horas)').fill('1')
  await page.getByRole('button', { name: 'Acompanhar conversa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Fornecedor de teste' })).toBeVisible()
  await prisma.whatsappChat.updateMany({ where: { integration: { organizationId: org.id } }, data: { startedAt: new Date(Date.now() - 86400000) } })
  await page.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'settings-desktop.png'), fullPage: true })
  const message = (keyId, extra = {}) => ({ id: 'remote-' + keyId, sessionId: 'local-line', keyId, chatJid: jid, timestamp: new Date().toISOString(), updatedAt: new Date().toISOString(), fromMe: false, type: 'DOCUMENT', text: 'Segue boleto dos materiais da fundação.', mediaName: 'boleto-materiais.pdf', hasMedia: true, status: 'DELIVERED', ...extra })
  const deliver = async data => {
    const body = JSON.stringify({ event: 'message.received', sessionId: 'local-line', data })
    const ts = Math.floor(Date.now() / 1000)
    const signature = 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex')
    const result = await fetch('http://127.0.0.1:' + apiPort + '/integrations/whatsapp/webhook/' + org.id, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-wa-signature': signature }, body })
    if (result.status !== 202) throw new Error('Webhook did not accept fixture: ' + result.status)
  }
  await deliver(message('bill'))
  await page.goto(front + '/pending?type=WHATSAPP_DOCUMENT')
  await page.getByRole('link', { name: 'Conferir documento' }).first().click()
  await expect(page.getByRole('heading', { name: 'Conferir mensagem' })).toBeVisible()
  await expect(page.getByText('Segue boleto dos materiais da fundação.', { exact: true })).toBeVisible()
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar documento' }).click()
  if (await (await downloaded).failure()) throw new Error('Document download failed')
  await page.getByLabel('Vincular a custo existente').selectOption(cost.id)
  await page.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'evidence-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Vincular e registrar conferência' }).click()
  await expect(page.getByText('Documento vinculado ao custo. Nenhum pagamento foi registrado.')).toBeVisible()
  expect((await prisma.workCost.findUniqueOrThrow({ where: { id: cost.id } })).status).toBe('COMMITTED')
  expect(await prisma.workCostPayment.count({ where: { workCostId: cost.id } })).toBe(0)
  await deliver(message('request', { type: 'TEXT', text: 'Pode confirmar a entrega?', mediaName: null, hasMedia: false, timestamp: new Date(Date.now() - 2 * 3600000).toISOString() }))
  const salesContext = await makeContext('SALES', true)
  const salesPage = await salesContext.newPage()
  await salesPage.goto(front + '/pending?type=WHATSAPP_REPLY')
  await salesPage.getByRole('link', { name: 'Conferir solicitação' }).first().click()
  await expect(salesPage.getByText('Pode confirmar a entrega?', { exact: true })).toBeVisible()
  await salesPage.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'request-mobile.png'), fullPage: true })
  expect(await salesPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await salesPage.getByRole('button', { name: 'Marcar como conferido' }).click()
  await expect(salesPage.getByText('Conferência registrada.', { exact: true }).first()).toBeVisible()
  const bill = await prisma.whatsappMessage.findFirstOrThrow({ where: { integration: { organizationId: org.id }, keyId: 'bill' } })
  await salesPage.goto(front + '/pending/whatsapp/' + bill.id)
  await expect(salesPage.getByRole('alert')).toContainText('Seu papel não permite')
  // Recovery creates a new signal without a webhook; failure remains visible.
  sourceMessages = [message('recovered', { text: 'Segue comprovante.', mediaName: 'comprovante.pdf', timestamp: new Date(Date.now() - 3600000).toISOString() })]
  await page.goto(front + '/pending/whatsapp')
  await page.getByRole('button', { name: 'Recuperar mensagens agora' }).click()
  await expect(page.getByText('Recuperação concluída. Confira o Radar.')).toBeVisible()
  expect(await prisma.whatsappMessage.count({ where: { integration: { organizationId: org.id }, keyId: 'recovered' } })).toBe(1)
  rejectRecovery = true
  await page.getByRole('button', { name: 'Recuperar mensagens agora' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível consultar a conexão' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'settings-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(pageErrors).toEqual([])
  // Exercise the production policy against local fixtures only.
  const ownerId = await page.evaluate(() => JSON.parse(localStorage.getItem('constru-auth')).state.user.userId)
  await prisma.user.update({ where: { id: ownerId }, data: { email: 'victorjordan95+admin@gmail.com' } })
  env.NODE_ENV = 'production'
  await page.goto(front + '/pending')
  await expect(page.getByRole('link', { name: 'Acompanhar WhatsApp' })).toBeVisible()
  await page.getByRole('link', { name: 'Acompanhar WhatsApp' }).click()
  await expect(page.getByRole('heading', { name: 'WhatsApp nas obras' })).toBeVisible()
  const deniedContext = await makeContext('ADMIN', true)
  const deniedPage = await deniedContext.newPage()
  await deniedPage.goto(front + '/pending')
  await expect(deniedPage.getByRole('heading', { name: 'Radar da Obra' })).toBeVisible()
  await expect(deniedPage.getByRole('link', { name: 'Acompanhar WhatsApp' })).toHaveCount(0)
  await expect(deniedPage.getByLabel('Tipo', { exact: true }).locator('option').filter({ hasText: 'WhatsApp' })).toHaveCount(0)
  for (const route of ['/pending/whatsapp', '/pending/whatsapp/' + bill.id]) {
    await deniedPage.goto(front + route)
    await expect(deniedPage).toHaveURL(url => url.pathname === '/pending')
    await expect(deniedPage.getByRole('heading', { name: 'Radar da Obra' })).toBeVisible()
  }
  await deniedPage.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'pilot-denied-mobile.png'), fullPage: true })
  await page.getByRole('button', { name: 'Desconectar WhatsApp', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Desconectar WhatsApp', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Conectar WhatsApp', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Habilitar acompanhamento', exact: true })).toHaveCount(0)
  expect(connection.status).toBe('LOGGED_OUT')
  expect((await prisma.whatsappIntegration.findUniqueOrThrow({ where: { organizationId: org.id } })).enabled).toBe(false)
  const report = { result: 'PASS', source: 'simulated local source; no real WhatsApp messages', checked: ['QR pairing before tracking', 'phone-code pairing on same mobile', 'pairing code not persisted and cleared after connection', 'configuration', 'chat binding', 'webhook to Radar', 'download', 'link to cost without payment', 'SALES request review', 'financial evidence denied to SALES', 'recovery without webhook', 'visible recovery failure', 'desktop/mobile overflow', 'production pilot owner menu and route allowed', 'other ADMIN menu and filters hidden', 'other ADMIN direct settings and evidence redirected', 'confirmed disconnect pauses tracking'], sourceCalls }
  fs.writeFileSync(path.join(evidenceDir, 'acceptance.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report))
}
main().catch(async error => {
  if (activePage) {
    await activePage.screenshot({ animations: 'disabled', path: path.join(evidenceDir, 'failure.png'), fullPage: true })
    fs.writeFileSync(path.join(evidenceDir, 'failure.txt'), await activePage.locator('body').innerText())
  }
  console.error(error); process.exitCode = 1
}).finally(async () => {
  await browser?.close()
  vite?.kill()
  await close(apiServer); await close(source)
  if (org) {
    await prisma.auditEvent.deleteMany({ where: { organizationId: org.id } })
    await prisma.whatsappIntegration.deleteMany({ where: { organizationId: org.id } })
    await prisma.work.deleteMany({ where: { organizationId: org.id } })
    await prisma.user.deleteMany({ where: { organizationId: org.id } })
    await prisma.organization.delete({ where: { id: org.id } })
  }
  await prisma.$disconnect()
})
