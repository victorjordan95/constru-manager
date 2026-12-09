import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'
import { createWorkFileToken } from './work-file-links'

jest.setTimeout(30000)
const UNIQUE = `file-revoke-${Date.now()}`
let org: string, other: string, admin: string, sales: string, finance: string, foreign: string
let workId: string, otherWorkId: string, fileId: string, siblingFileId: string, foreignFileId: string

beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: `Org ${UNIQUE}` } })).id
  other = (await prisma.organization.create({ data: { name: `Other ${UNIQUE}` } })).id
  async function token(organizationId: string, role: 'ADMIN' | 'SALES' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${organizationId}-${role}@${UNIQUE}.test`, passwordHash: 'unused', organizationId, role } })
    return signAccessToken({ userId: user.id, role, organizationId, subscriptionStatus: null })
  }
  admin = await token(org, 'ADMIN'); sales = await token(org, 'SALES'); finance = await token(org, 'FINANCE'); foreign = await token(other, 'ADMIN')
  workId = (await prisma.work.create({ data: { organizationId: org, name: 'Obra A' } })).id
  otherWorkId = (await prisma.work.create({ data: { organizationId: org, name: 'Obra B' } })).id
  const foreignWork = (await prisma.work.create({ data: { organizationId: other, name: 'Obra Externa' } })).id
  const fileBase = { storagePublicId: 'cantrus/test/file', storageResourceType: 'raw', mimeType: 'application/pdf', sizeBytes: 10, category: 'PROJECT' as const }
  fileId = (await prisma.workFile.create({ data: { ...fileBase, organizationId: org, workId, originalName: 'projeto.pdf', clientVisible: true } })).id
  siblingFileId = (await prisma.workFile.create({ data: { ...fileBase, organizationId: org, workId, originalName: 'outro.pdf' } })).id
  foreignFileId = (await prisma.workFile.create({ data: { ...fileBase, organizationId: other, workId: foreignWork, originalName: 'externo.pdf' } })).id
})

afterAll(async () => {
  await prisma.workPortalLink.deleteMany({ where: { work: { organizationId: { in: [org, other] } } } })
  await prisma.workFile.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.work.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.auditEvent.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.user.deleteMany({ where: { organizationId: { in: [org, other] } } })
  await prisma.organization.deleteMany({ where: { id: { in: [org, other] } } })
  await prisma.$disconnect()
})

const as = (token: string) => ({ Authorization: `Bearer ${token}` })
const openPublic = (token: string) => request(app).get(`/public/work-files/${encodeURIComponent(token)}`)
const revoke = (file: string, token = sales, work = workId) => request(app).post(`/works/${work}/files/${file}/revoke-link`).set(as(token))

it('keeps the legacy token format for files never revoked (links in old PDFs)', async () => {
  const legacy = createWorkFileToken(fileId)
  expect(legacy.split('.')).toHaveLength(2)
  const listed = await request(app).get(`/works/${workId}/files`).set(as(admin))
  expect(listed.status).toBe(200)
  expect(listed.body.find((f: { id: string }) => f.id === fileId).shareToken).toBe(legacy)
  const res = await openPublic(legacy)
  expect(res.status).toBe(302)
})

it('revokes the link: old token 404, new token works, list and portal use the new token', async () => {
  const legacy = createWorkFileToken(fileId)
  const res = await revoke(fileId)
  expect(res.status).toBe(200)
  expect(res.body).toEqual({ id: fileId, shareToken: createWorkFileToken(fileId, 1) })
  expect(res.body.shareToken).not.toBe(legacy)

  expect((await openPublic(legacy)).status).toBe(404)
  expect((await openPublic(res.body.shareToken)).status).toBe(302)

  const listed = await request(app).get(`/works/${workId}/files`).set(as(finance))
  expect(listed.body.find((f: { id: string }) => f.id === fileId).shareToken).toBe(res.body.shareToken)

  const portal = await request(app).post(`/works/${workId}/portal`).set(as(sales))
  expect(portal.status).toBe(201)
  const publicPortal = await request(app).get(`/public/work-portal/${portal.body.token}`)
  expect(publicPortal.status).toBe(200)
  const doc = publicPortal.body.documents.find((d: { name: string }) => d.name === 'projeto.pdf')
  expect(doc.url).toBe(`/public/work-files/${res.body.shareToken}`)

  const audit = await prisma.auditEvent.findFirst({ where: { organizationId: org, action: 'WORK_FILE_LINK_REVOKED', entityId: fileId } })
  expect(audit).toMatchObject({ entityType: 'WorkFile', metadata: { workId, linkVersion: 1 } })

  // O arquivo vizinho não é afetado.
  expect((await openPublic(createWorkFileToken(siblingFileId))).status).toBe(302)
})

it('a second revoke invalidates the first new token as well', async () => {
  const current = (await prisma.workFile.findUniqueOrThrow({ where: { id: fileId } })).linkVersion
  const before = createWorkFileToken(fileId, current)
  const res = await revoke(fileId, admin)
  expect(res.status).toBe(200)
  expect(res.body.shareToken).toBe(createWorkFileToken(fileId, current + 1))
  expect((await openPublic(before)).status).toBe(404)
  expect((await openPublic(createWorkFileToken(fileId))).status).toBe(404)
  expect((await openPublic(res.body.shareToken)).status).toBe(302)
})

it('increments atomically under concurrent revokes', async () => {
  const start = (await prisma.workFile.findUniqueOrThrow({ where: { id: siblingFileId } })).linkVersion
  const results = await Promise.all(Array.from({ length: 5 }, () => revoke(siblingFileId)))
  expect(results.every((r) => r.status === 200)).toBe(true)
  const tokens = new Set(results.map((r) => r.body.shareToken))
  expect(tokens.size).toBe(5)
  const after = (await prisma.workFile.findUniqueOrThrow({ where: { id: siblingFileId } })).linkVersion
  expect(after).toBe(start + 5)
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: 'WORK_FILE_LINK_REVOKED', entityId: siblingFileId } })).toBe(5)
})

it('returns 404 for unknown files, files of another work and files of another organization', async () => {
  expect((await revoke('nao-existe')).status).toBe(404)
  expect((await revoke(fileId, sales, otherWorkId)).status).toBe(404)
  expect((await revoke(foreignFileId)).status).toBe(404)
  expect((await revoke(fileId, foreign)).status).toBe(404)
  expect((await prisma.workFile.findUniqueOrThrow({ where: { id: foreignFileId } })).linkVersion).toBe(0)
})

it('uses the same roles as the file visibility route', async () => {
  expect((await revoke(fileId, finance)).status).toBe(403)
  expect((await request(app).post(`/works/${workId}/files/${fileId}/revoke-link`)).status).toBe(401)
})

it('rejects forged and malformed tokens', async () => {
  const valid = createWorkFileToken(fileId, 2)
  const signature = valid.split('.')[2]
  for (const token of [`${fileId}.0.${signature}`, `${fileId}.02.${signature}`, `${fileId}.3.${signature}`, `${fileId}.x.${signature}`, `${fileId}..${signature}`, `${fileId}.2.${signature}.extra`]) {
    expect((await openPublic(token)).status).toBe(404)
  }
})
