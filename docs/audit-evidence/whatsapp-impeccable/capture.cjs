// Visual capture harness: real local API/DB, simulated WhatsApp source. Usage: node wa-visual.cjs <outDir>
const fs = require('node:fs')
const path = require('node:path')
const { createServer } = require('node:http')
const { createHmac } = require('node:crypto')
const { spawn } = require('node:child_process')
const { createRequire } = require('node:module')
const root = path.resolve(__dirname, '../../..')
const rq = createRequire(path.join(root, 'e2e', 'x.cjs'))
const { chromium, expect } = rq('@playwright/test')
const out = path.resolve(process.argv[2] || 'shots')
fs.mkdirSync(out, { recursive: true })
const FRONT_PORT = 5186
Object.assign(process.env, { DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5433/constru_whatsapp_test', NODE_ENV: 'test', CORS_ORIGIN: 'http://127.0.0.1:' + FRONT_PORT })
process.chdir(root)
rq('../server/node_modules/ts-node').register({ project: path.join(root, 'server/tsconfig.jest.json'), transpileOnly: true })
rq('../server/jest.setup.ts')
const { prisma } = rq('../server/src/lib/prisma')
const { env } = rq('../server/src/config/env')
const { signAccessToken } = rq('../server/src/features/auth/auth.service')
const app = rq('../server/src/app').default
const jid = '5511999999999@s.whatsapp.net', groupJid = '120363000000000000@g.us'
const secret = 'local-visual-whatsapp-secret-32-characters-x'
let apiServer, source, vite, browser, orgs = [], sourceMessages = [], rejectRecovery = false
const errors = []
const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
const close = server => server && new Promise(resolve => server.close(() => resolve()))
async function waitFor(url) { for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) return } catch {} await new Promise(r => setTimeout(r, 500)) } throw new Error('frontend did not start') }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ animations: 'disabled', path: path.join(out, name + '.png'), fullPage: true }); const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (overflow) errors.push('overflow: ' + name) }
async function main() {
  const sourcePort = await listen(source = createServer((req, res) => {
    if (req.headers.authorization !== 'Bearer local-source-api-key') { res.writeHead(401).end(); return }
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.endsWith('/connection')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: { status: 'CONNECTED', phone: '5511999999999', qr: null, pairingCode: null } })); return }
    if (url.pathname.endsWith('/chats')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: [{ jid, name: 'Fornecedor de teste', isGroup: false }, { jid: groupJid, name: 'Equipe Obra Jardim', isGroup: true }, { jid: '5511888888888@s.whatsapp.net', name: null, isGroup: false }] })); return }
    if (url.pathname.includes('/media/')) { res.setHeader('Content-Type', 'application/octet-stream'); res.end('%PDF-1.4\n% fixture\n'); return }
    if (rejectRecovery) { res.writeHead(503).end(); return }
    res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: sourceMessages.filter(m => decodeURIComponent(req.url).includes(m.chatJid)), nextCursor: null, until: url.searchParams.get('until') }))
  }))
  const org = await prisma.organization.create({ data: { name: 'Construtora Demonstração', subscriptionStatus: 'active' } }); orgs.push(org)
  const bare = await prisma.organization.create({ data: { name: 'Empresa sem conexão', subscriptionStatus: 'active' } }); orgs.push(bare)
  const work = await prisma.work.create({ data: { name: 'Obra Jardim · demonstração', organizationId: org.id } })
  await prisma.work.create({ data: { name: 'Residencial Vila Nova', organizationId: org.id } })
  const cost = await prisma.workCost.create({ data: { workId: work.id, description: 'Materiais da fundação', category: 'MATERIAL', amount: 125000, requestKey: 'wa-vis' } })
  await prisma.workCost.create({ data: { workId: work.id, description: 'Locação de betoneira', category: 'EQUIPMENT', amount: 48000, requestKey: 'wa-vis-2' } })
  env.WHATSAPP_DASH_CONNECTIONS = JSON.stringify({ [org.id]: { baseUrl: 'http://127.0.0.1:' + sourcePort, sessionId: 'local-line', apiKey: 'local-source-api-key', webhookSecret: secret } })
  const apiPort = await listen(apiServer = createServer(app))
  const front = 'http://127.0.0.1:' + FRONT_PORT
  const log = fs.openSync(path.join(out, 'frontend.log'), 'w')
  vite = spawn(process.execPath, [path.join(root, 'client/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(FRONT_PORT), '--strictPort'], { cwd: path.join(root, 'client'), env: { ...process.env, VITE_API_BASE_URL: 'http://127.0.0.1:' + apiPort, VITE_ROLLBAR_ACCESS_TOKEN: '' }, windowsHide: true, stdio: ['ignore', log, log] })
  await waitFor(front)
  browser = await chromium.launch({ headless: true })
  const ctx = async (o, role, mobile = false) => {
    const user = await prisma.user.create({ data: { organizationId: o.id, email: 'wa-vis-' + role + Math.random() + '@test.local', passwordHash: 'unused', role } })
    const identity = { userId: user.id, organizationId: o.id, role, subscriptionStatus: 'active' }
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } })
    await context.addInitScript(value => localStorage.setItem('constru-auth', JSON.stringify({ state: value, version: 0 })), { accessToken: signAccessToken(identity), user: identity })
    const page = await context.newPage()
    page.on('pageerror', e => errors.push('pageerror: ' + e.message))
    return page
  }
  const deliver = async data => {
    const body = JSON.stringify({ event: 'message.received', sessionId: 'local-line', data })
    const ts = Math.floor(Date.now() / 1000)
    const r = await fetch('http://127.0.0.1:' + apiPort + '/integrations/whatsapp/webhook/' + org.id, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-wa-signature': 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex') }, body })
    if (r.status !== 202) throw new Error('webhook ' + r.status)
  }
  const msg = (keyId, extra = {}) => ({ id: 'remote-' + keyId, sessionId: 'local-line', keyId, chatJid: jid, timestamp: new Date().toISOString(), updatedAt: new Date().toISOString(), fromMe: false, type: 'DOCUMENT', text: 'Segue boleto dos materiais da fundação.', mediaName: 'boleto-materiais.pdf', hasMedia: true, status: 'DELIVERED', ...extra })

  // Unconfigured company
  const bareAdmin = await ctx(bare, 'ADMIN')
  await bareAdmin.goto(front + '/pending/whatsapp'); await expect(bareAdmin.getByRole('heading', { name: 'WhatsApp nas obras' })).toBeVisible()
  await shot(bareAdmin, 'settings-unconfigured-desktop')
  // Loading state
  const loading = await ctx(org, 'ADMIN')
  await loading.route('**/integrations/whatsapp', r => setTimeout(() => r.continue().catch(() => {}), 5000))
  await loading.route('**/integrations/whatsapp/bindings', r => setTimeout(() => r.continue().catch(() => {}), 5000))
  await loading.goto(front + '/pending/whatsapp'); await loading.waitForTimeout(800)
  await shot(loading, 'settings-loading-desktop')
  await loading.context().close()

  const page = await ctx(org, 'ADMIN')
  await page.goto(front + '/pending/whatsapp'); await expect(page.getByRole('heading', { name: 'WhatsApp nas obras' })).toBeVisible()
  await shot(page, 'settings-disabled-desktop')
  await page.getByRole('button', { name: 'Habilitar acompanhamento' }).click()
  await expect(page.getByRole('button', { name: 'Pausar acompanhamento' })).toBeVisible()
  await shot(page, 'settings-enabled-empty-desktop')
  await page.getByRole('button', { name: 'Buscar conversas' }).click()
  await page.getByLabel('Conversa', { exact: true }).selectOption(jid)
  await page.getByLabel('Obra', { exact: true }).selectOption(work.id)
  await page.getByLabel('Prazo para conferir retorno (horas)').fill('24')
  await shot(page, 'settings-form-desktop')
  await page.getByRole('button', { name: 'Acompanhar conversa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Fornecedor de teste' })).toBeVisible()
  await page.getByLabel('Conversa', { exact: true }).selectOption(groupJid)
  await page.getByLabel('Obra', { exact: true }).selectOption(work.id)
  await page.getByRole('button', { name: 'Acompanhar conversa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Equipe Obra Jardim' })).toBeVisible()
  await prisma.whatsappChat.updateMany({ where: { integration: { organizationId: org.id } }, data: { startedAt: new Date(Date.now() - 2 * 86400000) } })
  await shot(page, 'settings-bound-desktop')
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'settings-bound-mobile'); await page.setViewportSize({ width: 1440, height: 1000 })

  await deliver(msg('bill'))
  await deliver(msg('request', { type: 'TEXT', text: 'Pode confirmar a entrega do cimento amanhã cedo?', mediaName: null, hasMedia: false, timestamp: new Date(Date.now() - 30 * 3600000).toISOString() }))
  const bill = await prisma.whatsappMessage.findFirstOrThrow({ where: { integration: { organizationId: org.id }, keyId: 'bill' } })
  const request = await prisma.whatsappMessage.findFirstOrThrow({ where: { integration: { organizationId: org.id }, keyId: 'request' } })
  await page.goto(front + '/pending'); await page.waitForLoadState('networkidle'); await shot(page, 'radar-desktop')
  await page.goto(front + '/works'); await page.waitForLoadState('networkidle'); await shot(page, 'works-desktop')
  await page.goto(front + '/cash-book'); await page.waitForLoadState('networkidle'); await shot(page, 'cashbook-desktop')
  await page.goto(front + '/pending/whatsapp/' + bill.id); await expect(page.getByRole('heading', { name: 'Conferir mensagem' })).toBeVisible()
  await page.waitForLoadState('networkidle'); await shot(page, 'evidence-bill-desktop')
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'evidence-bill-mobile'); await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByLabel('Vincular a custo existente').selectOption(cost.id)
  await page.getByRole('button', { name: 'Vincular e registrar conferência' }).click()
  await expect(page.getByText('Documento vinculado ao custo. Nenhum pagamento foi registrado.')).toBeVisible()
  await shot(page, 'evidence-bill-linked-desktop')
  const sales = await ctx(org, 'SALES', true)
  await sales.goto(front + '/pending/whatsapp/' + request.id); await expect(sales.getByText('Pode confirmar a entrega do cimento amanhã cedo?', { exact: true })).toBeVisible()
  await shot(sales, 'evidence-request-mobile')
  await sales.goto(front + '/pending/whatsapp/' + bill.id); await sales.waitForLoadState('networkidle'); await sales.waitForTimeout(600)
  await shot(sales, 'evidence-forbidden-mobile')
  await sales.goto(front + '/pending'); await sales.waitForLoadState('networkidle'); await shot(sales, 'radar-mobile')

  sourceMessages = [msg('recovered', { text: 'Segue comprovante.', mediaName: 'comprovante.pdf', timestamp: new Date(Date.now() - 3600000).toISOString() })]
  await page.goto(front + '/pending/whatsapp')
  await page.getByRole('button', { name: 'Recuperar mensagens agora' }).click()
  await expect(page.getByText('Recuperação concluída. Confira o Radar.')).toBeVisible()
  await shot(page, 'settings-recovered-desktop')
  rejectRecovery = true
  await page.getByRole('button', { name: 'Recuperar mensagens agora' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível consultar a conexão' }).first()).toBeVisible()
  await shot(page, 'settings-error-desktop')
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'settings-error-mobile')
  console.log(JSON.stringify({ result: errors.length ? 'ISSUES' : 'PASS', errors }))
}
main().catch(e => { console.error(e); process.exitCode = 1 }).finally(async () => {
  await browser?.close(); vite?.kill(); await close(apiServer); await close(source)
  for (const o of orgs) {
    await prisma.auditEvent.deleteMany({ where: { organizationId: o.id } })
    await prisma.whatsappIntegration.deleteMany({ where: { organizationId: o.id } })
    await prisma.work.deleteMany({ where: { organizationId: o.id } })
    await prisma.user.deleteMany({ where: { organizationId: o.id } })
    await prisma.organization.delete({ where: { id: o.id } })
  }
  await prisma.$disconnect()
})
