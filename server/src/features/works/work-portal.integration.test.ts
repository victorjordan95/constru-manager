import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)
let org: string, other: string, admin: string, sales: string, finance: string, foreign: string
let workId: string, visibleEntry: string, hiddenEntry: string, visibleDoc: string, hiddenPhotoFile: string
const SECRET = { cost: 'Cimento secreto', supplier: 'Fornecedor Oculto', note: 'Nota interna confidencial', hidden: 'Registro interno nao publicado', budget: 'Linha de orcamento privada' }

beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Portal Org', phone: '1199999', pixKeyType: 'EMAIL', pixKey: 'pix@portal.com', pixMerchantName: 'Portal Org', pixMerchantCity: 'Santos' } })).id
  other = (await prisma.organization.create({ data: { name: 'Portal Other' } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'SALES' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@portal.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); sales = await token(org, 'SALES'); finance = await token(org, 'FINANCE'); foreign = await token(other, 'ADMIN')
  const client = await prisma.client.create({ data: { organizationId: org, name: 'Cliente Portal', taxId: '52998224725' } })
  const quote = await prisma.quote.create({ data: { organizationId: org, clientId: client.id, quoteNumber: 9100, status: 'ACCEPTED' } })
  const sale = await prisma.sale.create({ data: { quoteId: quote.id, total: 200000, downPayment: 0, paymentType: 'INSTALLMENTS', installments: { create: [{ dueDate: new Date('2030-03-10'), amount: 200000, paidAmount: 50000 }] } } })
  const work = await prisma.work.create({ data: { organizationId: org, name: 'Casa Portal', address: 'Rua A, 1', clientId: client.id, saleId: sale.id, status: 'IN_PROGRESS', stages: { create: [
    { name: 'Demolição', order: 0, status: 'COMPLETED', completedAt: new Date('2030-01-05') },
    { name: 'Elétrica', order: 1, status: 'IN_PROGRESS' },
    { name: 'Cancelada', order: 2, status: 'CANCELLED' },
  ] } } })
  workId = work.id
  visibleEntry = (await prisma.workDiaryEntry.create({ data: { organizationId: org, workId, body: 'Paredes demolidas', happenedAt: new Date('2030-01-05'), clientVisible: true } })).id
  hiddenEntry = (await prisma.workDiaryEntry.create({ data: { organizationId: org, workId, body: SECRET.hidden, happenedAt: new Date('2030-01-06') } })).id
  const fileBase = { organizationId: org, workId, storagePublicId: 'x', storageResourceType: 'image', mimeType: 'image/png', sizeBytes: 10 }
  await prisma.workFile.create({ data: { ...fileBase, originalName: 'foto-visivel.png', category: 'PHOTO', diaryEntryId: visibleEntry } })
  hiddenPhotoFile = (await prisma.workFile.create({ data: { ...fileBase, originalName: 'foto-oculta.png', category: 'PHOTO', diaryEntryId: hiddenEntry, clientVisible: true } })).id
  visibleDoc = (await prisma.workFile.create({ data: { ...fileBase, originalName: 'projeto.pdf', mimeType: 'application/pdf', category: 'PROJECT', clientVisible: true } })).id
  await prisma.workFile.create({ data: { ...fileBase, originalName: 'contrato-interno.pdf', mimeType: 'application/pdf', category: 'CONTRACT' } })
  await prisma.workNote.create({ data: { workId, body: SECRET.note } })
  await prisma.workBudgetLine.create({ data: { workId, description: SECRET.budget, amount: 1000, requestKey: 'portal-budget' } })
  await prisma.workCost.create({ data: { workId, description: SECRET.cost, supplierName: SECRET.supplier, category: 'Material', amount: 987654, requestKey: 'portal-cost' } })
  await prisma.workChangeOrder.create({ data: { workId, title: 'Rascunho interno', scope: 'x', amount: 1, dueDate: new Date('2030-01-01'), validUntil: new Date('2030-01-01') } })
  await prisma.workChangeOrder.create({ data: { workId, title: 'Pintura extra', scope: 'x', amount: 30000, additionalDays: 3, status: 'ACCEPTED', decidedAt: new Date('2030-01-07'), dueDate: new Date('2030-01-01'), validUntil: new Date('2030-01-01') } })
})
afterAll(async () => {
  await prisma.work.deleteMany({ where: { organizationId: org } })
  await prisma.installment.deleteMany({ where: { sale: { quote: { organizationId: org } } } })
  await prisma.sale.deleteMany({ where: { quote: { organizationId: org } } })
  await prisma.quote.deleteMany({ where: { organizationId: org } })
  await prisma.client.deleteMany({ where: { organizationId: org } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})
const as = (token: string) => ({ Authorization: `Bearer ${token}` })
const generate = async (token = sales) => request(app).post(`/works/${workId}/portal`).set(as(token))
const readPublic = (token: string) => request(app).get(`/public/work-portal/${token}`)

it('generates a link that exposes only published data', async () => {
  const created = await generate()
  expect(created.status).toBe(201)
  const res = await readPublic(created.body.token)
  expect(res.status).toBe(200)
  expect(res.headers['cache-control']).toContain('no-store')
  expect(res.body.organization).toEqual({ name: 'Portal Org', logoUrl: null, phone: '1199999', email: null })
  expect(res.body.progress).toEqual({ completedStages: 1, totalStages: 2, percent: 50 })
  expect(res.body.stages.map((s: { name: string }) => s.name)).toEqual(['Demolição', 'Elétrica'])
  expect(res.body.diary).toHaveLength(1)
  expect(res.body.diary[0]).toMatchObject({ id: visibleEntry, body: 'Paredes demolidas', photos: [{ name: 'foto-visivel.png' }] })
  expect(res.body.diary[0].photos[0].url).toMatch(/^\/public\/work-files\//)
  expect(res.body.documents.map((d: { name: string }) => d.name)).toEqual(['projeto.pdf'])
  expect(res.body.changeOrders).toEqual([{ title: 'Pintura extra', amount: 30000, additionalDays: 3, status: 'ACCEPTED', decidedAt: expect.any(String) }])
  expect(res.body.payments).toHaveLength(1)
  expect(res.body.payments[0]).toMatchObject({ kind: 'INSTALLMENT', label: 'Parcela 1 de 1', amount: 200000, remainingAmount: 150000 })
  expect(res.body.payments[0].pix.payload).toContain('pix@portal.com')
  const serialized = JSON.stringify(res.body)
  for (const secret of Object.values(SECRET)) expect(serialized).not.toContain(secret)
  for (const forbidden of ['foto-oculta.png', 'contrato-interno.pdf', 'Rascunho interno', '52998224725', '@portal.test', '987654', hiddenPhotoFile]) expect(serialized).not.toContain(forbidden)
  const status = await request(app).get(`/works/${workId}/portal`).set(as(finance))
  expect(status.body).toMatchObject({ active: true, showFinancial: true, lastViewedAt: expect.any(String) })
})

it('regenerating revokes the previous link and leaves one active link under concurrency', async () => {
  const first = await generate()
  const [a, b] = await Promise.all([generate(), generate()])
  expect((await readPublic(first.body.token)).status).toBe(404)
  const okCount = [(await readPublic(a.body.token)).status, (await readPublic(b.body.token)).status].filter((s) => s === 200).length
  expect(okCount).toBe(1)
  expect(await prisma.workPortalLink.count({ where: { workId, revokedAt: null } })).toBe(1)
})

it('hides payments when showFinancial is off and returns 404 after revoke', async () => {
  const created = await generate()
  expect((await request(app).patch(`/works/${workId}/portal`).set(as(sales)).send({ showFinancial: false })).status).toBe(200)
  expect((await readPublic(created.body.token)).body.payments).toBeNull()
  expect((await request(app).delete(`/works/${workId}/portal`).set(as(sales))).status).toBe(204)
  expect((await request(app).delete(`/works/${workId}/portal`).set(as(sales))).status).toBe(204)
  const gone = await readPublic(created.body.token)
  expect(gone.status).toBe(404)
  expect(gone.body).toEqual({ error: 'Portal not found', code: 'PORTAL_NOT_FOUND' })
})

it('returns 404 for cancelled works and unknown tokens', async () => {
  const created = await generate()
  await prisma.work.update({ where: { id: workId }, data: { status: 'CANCELLED' } })
  expect((await readPublic(created.body.token)).status).toBe(404)
  await prisma.work.update({ where: { id: workId }, data: { status: 'IN_PROGRESS' } })
  expect((await readPublic('nao-existe')).status).toBe(404)
})

it('enforces roles and organization isolation', async () => {
  expect((await generate(finance)).status).toBe(403)
  expect((await request(app).post(`/works/${workId}/portal`).set(as(foreign))).status).toBe(404)
  expect((await request(app).get(`/works/${workId}/portal`).set(as(foreign))).status).toBe(404)
  expect((await request(app).patch(`/works/${workId}/diary/${hiddenEntry}`).set(as(foreign)).send({ clientVisible: true })).status).toBe(404)
})

it('toggles visibility of diary entries and files', async () => {
  const entry = await request(app).patch(`/works/${workId}/diary/${hiddenEntry}`).set(as(admin)).send({ clientVisible: true })
  expect(entry.status).toBe(200)
  expect(entry.body.clientVisible).toBe(true)
  const file = await request(app).patch(`/works/${workId}/files/${visibleDoc}`).set(as(admin)).send({ clientVisible: false })
  expect(file.body.clientVisible).toBe(false)
  expect((await request(app).patch(`/works/${workId}/files/${visibleDoc}`).set(as(admin)).send({ clientVisible: 'yes' })).status).toBe(400)
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: { startsWith: 'WORK_PORTAL' } } })).toBeGreaterThan(0)
})
