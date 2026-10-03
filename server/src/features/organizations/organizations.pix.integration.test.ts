import request from 'supertest'
import app from '../../app'
import { prisma } from '../../lib/prisma'
import { signAccessToken } from '../auth/auth.service'

jest.setTimeout(30000)
let org: string, admin: string, finance: string
beforeAll(async () => {
  org = (await prisma.organization.create({ data: { name: 'Pix settings test' } })).id
  async function token(role: 'ADMIN' | 'FINANCE') {
    const user = await prisma.user.create({ data: { email: `${org}-${role}@pix.test`, passwordHash: 'unused', organizationId: org, role } })
    return signAccessToken({ userId: user.id, role, organizationId: org, subscriptionStatus: null })
  }
  admin = await token('ADMIN'); finance = await token('FINANCE')
})
afterAll(async () => {
  await prisma.auditEvent.deleteMany({ where: { organizationId: org } })
  await prisma.user.deleteMany({ where: { organizationId: org } })
  await prisma.organization.deleteMany({ where: { id: org } })
  await prisma.$disconnect()
})
const patch = (body: object, token = admin) => request(app).patch('/organizations/current/settings').set('Authorization', `Bearer ${token}`).send(body)

it('saves a normalized Pix configuration and returns it', async () => {
  const res = await patch({ pix: { pixKeyType: 'CNPJ', pixKey: '11.222.333/0001-81', pixMerchantName: 'Reformas Ltda', pixMerchantCity: 'Campinas' } })
  expect(res.status).toBe(200)
  const current = await request(app).get('/organizations/current').set('Authorization', `Bearer ${admin}`)
  expect(current.body).toMatchObject({ pixKeyType: 'CNPJ', pixKey: '11222333000181', pixMerchantName: 'Reformas Ltda', pixMerchantCity: 'Campinas' })
  const audit = await prisma.auditEvent.findFirstOrThrow({ where: { organizationId: org, action: 'ORG_PIX_UPDATED' } })
  expect(audit.metadata).toEqual({ pixKeyType: 'CNPJ', pixKeyMasked: '***0181' })
})

it('rejects invalid keys and partial configuration without saving', async () => {
  expect((await patch({ pix: { pixKeyType: 'CPF', pixKey: '111.111.111-11', pixMerchantName: 'X', pixMerchantCity: 'Y' } })).body.code).toBe('INVALID_PIX_KEY')
  expect((await patch({ pix: { pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: '', pixMerchantCity: 'Y' } })).status).toBe(400)
  expect((await patch({ pix: { pixKeyType: 'EMAIL', pixKey: '' } })).status).toBe(400)
  const empty = await patch({ pix: { pixKeyType: 'EMAIL', pixKey: 'a@b.co', pixMerchantName: '!!!', pixMerchantCity: 'Campinas' } })
  expect(empty.status).toBe(400)
  expect(empty.body.code).toBe('INVALID_PIX_MERCHANT')
  const stored = await prisma.organization.findUniqueOrThrow({ where: { id: org } })
  expect(stored.pixKey).toBe('11222333000181')
})

it('removes the configuration with null and blocks non-admins', async () => {
  expect((await patch({ pix: null }, finance)).status).toBe(403)
  expect((await patch({ pix: null })).status).toBe(200)
  const stored = await prisma.organization.findUniqueOrThrow({ where: { id: org } })
  expect([stored.pixKeyType, stored.pixKey, stored.pixMerchantName, stored.pixMerchantCity]).toEqual([null, null, null, null])
  expect(await prisma.auditEvent.count({ where: { organizationId: org, action: 'ORG_PIX_REMOVED' } })).toBe(1)
})
